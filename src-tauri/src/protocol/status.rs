use std::collections::BTreeMap;
use std::future::Future;
use std::time::Duration;

use crate::protocol::models::*;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PollingConfig {
    pub max_attempts: usize,
    pub poll_delay_ms: u64,
    pub zero_confirmations: usize,
}

impl Default for PollingConfig {
    fn default() -> Self {
        Self {
            max_attempts: 6,
            poll_delay_ms: 300,
            zero_confirmations: 2,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct E2Status {
    pub on: bool,
    pub layout_index: u8,
    pub pip_bits: u8,
}

pub fn decode_e2(e2: u16) -> Option<E2Status> {
    if (e2 & 0xFF00) != 0x3900 {
        return None;
    }
    Some(E2Status {
        on: (e2 & 0x01) != 0,
        layout_index: ((e2 >> 1) & 0x07) as u8,
        pip_bits: (e2 & 0xF0) as u8,
    })
}

pub fn is_single_source_e2(e2: u16) -> bool {
    e2 == 0 || matches!(decode_e2(e2), Some(s) if !s.on)
}

pub fn layout_from_e2(e2: u16) -> Layout {
    decode_e2(e2)
        .filter(|s| s.on)
        .and_then(|s| Layout::from_status_index(s.layout_index))
        .unwrap_or(Layout::Off)
}

pub fn remembered_layout_from_e2(e2: u16) -> Option<Layout> {
    decode_e2(e2).and_then(|s| Layout::from_status_index(s.layout_index))
}

#[derive(Debug, Clone, Copy)]
pub struct E3Field {
    pub shift: u8,
    pub mask: u16,
}

/// 2-way and PiP read one byte per pane; 3-way packs three 5-bit fields under bit 15.
pub fn e3_positions(layout: Layout) -> &'static [(PaneChannel, E3Field)] {
    match layout.group() {
        LayoutGroup::TwoWay | LayoutGroup::Pip => &[
            (PaneChannel::Pane1, E3Field { shift: 8, mask: 0xFF }),
            (PaneChannel::Pane2, E3Field { shift: 0, mask: 0xFF }),
        ],
        LayoutGroup::ThreeWay => &[
            (PaneChannel::Pane1, E3Field { shift: 10, mask: 0x1F }),
            (PaneChannel::Pane2, E3Field { shift: 5, mask: 0x1F }),
            (PaneChannel::Pane3, E3Field { shift: 0, mask: 0x1F }),
        ],
        LayoutGroup::Off => &[],
    }
}

pub fn source_in_e3(e3: u16, field: E3Field) -> Option<SourceCode> {
    SourceCode::from_e3_code(((e3 >> field.shift) & field.mask) as u8)
}

pub fn panes_from_e3(layout: Layout, e3: u16) -> Option<BTreeMap<PaneChannel, SourceCode>> {
    let mut map = BTreeMap::new();
    for &(channel, field) in e3_positions(layout) {
        let src = source_in_e3(e3, field)?;
        map.insert(channel, src);
    }
    Some(map)
}

pub async fn read_status<F, Fut>(config: PollingConfig, mut read_vcp: F) -> Option<MonitorStatus>
where
    F: FnMut(u8) -> Fut,
    Fut: Future<Output = Option<u16>>,
{
    let mut consecutive_zeros = 0usize;

    for _ in 0..config.max_attempts {
        let Some(e2) = read_vcp(VCP_LAYOUT).await else {
            consecutive_zeros = 0;
            tokio::time::sleep(Duration::from_millis(config.poll_delay_ms)).await;
            continue;
        };

        if is_single_source_e2(e2) {
            consecutive_zeros += 1;
            if consecutive_zeros < config.zero_confirmations {
                tokio::time::sleep(Duration::from_millis(config.poll_delay_ms)).await;
                continue;
            }

            let v60 = read_vcp(VCP_MAIN_INPUT).await.unwrap_or(0);
            let mut pane_sources = BTreeMap::new();
            if let Some(main) = SourceCode::from_mccs_code(v60) {
                pane_sources.insert(PaneChannel::Pane1, main);
            }
            let audio_source = read_settled_audio_source(config.poll_delay_ms, &mut read_vcp).await;
            let pip_bits = decode_e2(e2).map(|s| s.pip_bits).unwrap_or(0);
            return Some(MonitorStatus {
                layout: Layout::Off,
                layout_status_raw: e2,
                pip_bits,
                pane_sources,
                audio_source,
                main_input_source: v60,
                remembered_layout: remembered_layout_from_e2(e2),
            });
        }

        consecutive_zeros = 0;

        if let Some(decoded) = decode_e2(e2) {
            let layout = layout_from_e2(e2);
            let e3 = read_vcp(VCP_PANE_SOURCES).await;
            let Some(pane_sources) = e3.and_then(|v| panes_from_e3(layout, v)) else {
                tokio::time::sleep(Duration::from_millis(config.poll_delay_ms)).await;
                continue;
            };
            let audio_source = read_settled_audio_source(config.poll_delay_ms, &mut read_vcp).await;
            return Some(MonitorStatus {
                layout,
                layout_status_raw: e2,
                pip_bits: decoded.pip_bits,
                pane_sources,
                audio_source,
                main_input_source: 0,
                remembered_layout: Some(layout),
            });
        }

        tokio::time::sleep(Duration::from_millis(config.poll_delay_ms)).await;
    }

    None
}

async fn read_settled_audio_source<F, Fut>(poll_delay_ms: u64, read_vcp: &mut F) -> u8
where
    F: FnMut(u8) -> Fut,
    Fut: Future<Output = Option<u16>>,
{
    let mut previous = (read_vcp(VCP_AUDIO_SOURCE).await.unwrap_or(0) & 0xFF) as u8;
    for _ in 0..2 {
        tokio::time::sleep(Duration::from_millis(poll_delay_ms)).await;
        let current = (read_vcp(VCP_AUDIO_SOURCE).await.unwrap_or(0) & 0xFF) as u8;
        if current == previous {
            return current;
        }
        previous = current;
    }
    previous
}

pub fn lighting_source_from(raw: Option<u16>) -> LightingSource {
    match raw.map(|v| (v & 0xFF) as u8) {
        Some(0x00) => LightingSource::Off,
        Some(0x01) => LightingSource::Manual,
        Some(0x03) => LightingSource::CoreSync,
        _ => LightingSource::Unknown,
    }
}

pub fn lighting_effect_from(raw: Option<u16>) -> Option<LightingEffect> {
    let byte = (raw? & 0xFF) as u8;
    if byte == 0xFD {
        return None;
    }
    LightingEffect::from_code(byte)
}

pub fn lighting_colour_from(raw: Option<u16>) -> Option<u8> {
    let byte = (raw? & 0xFF) as u8;
    if byte <= MAX_LIGHTING_COLOUR {
        Some(byte)
    } else {
        None
    }
}

pub async fn read_extras<F, Fut>(mut read_vcp: F) -> MonitorExtras
where
    F: FnMut(u8) -> Fut,
    Fut: Future<Output = Option<u16>>,
{
    let src_raw = read_vcp(VCP_LIGHTING_SOURCE).await;
    let lighting = match src_raw {
        Some(v) => {
            let eff_raw = read_vcp(VCP_LIGHTING_EFFECT).await;
            let col_raw = read_vcp(VCP_LIGHTING_COLOUR).await;
            Some(LightingStatus {
                source: lighting_source_from(Some(v)),
                effect: lighting_effect_from(eff_raw),
                colour: lighting_colour_from(col_raw),
            })
        }
        None => None,
    };
    let mut level = Vec::with_capacity(7);
    for (code, max) in [
        (VCP_BRIGHTNESS, MAX_BRIGHTNESS),
        (VCP_CONTRAST, MAX_CONTRAST),
        (VCP_VOLUME, MAX_VOLUME),
        (VCP_SHARPNESS, MAX_SHARPNESS),
        (VCP_RED_GAIN, MAX_COLOUR_GAIN),
        (VCP_GREEN_GAIN, MAX_COLOUR_GAIN),
        (VCP_BLUE_GAIN, MAX_COLOUR_GAIN),
    ] {
        level.push(
            read_vcp(code)
                .await
                .map(|v| (v & 0xFF) as u8)
                .filter(|&v| v <= max),
        );
    }
    let muted = read_vcp(VCP_MUTE).await.and_then(|v| match v {
        MUTE_ON => Some(true),
        MUTE_OFF => Some(false),
        _ => None,
    });
    let picture_mode = read_vcp(VCP_PICTURE_MODE)
        .await
        .map(|v| (v & 0xFF) as u8)
        .filter(|&v| (v as usize) < PICTURE_MODES.len());
    let black_equalizer = read_vcp(VCP_BLACK_EQUALIZER)
        .await
        .map(|v| (v & 0xFF) as u8)
        .filter(|&v| v <= MAX_BLACK_EQUALIZER);
    let eye_saver = read_vcp(VCP_EYE_SAVER)
        .await
        .map(|v| (v & 0xFF) as u8)
        .filter(|&v| v <= MAX_EYE_SAVER);
    let adaptive_sync = read_vcp(VCP_ADAPTIVE_SYNC).await.and_then(|v| match v {
        0 => Some(false),
        1 => Some(true),
        _ => None,
    });
    let colour_tone = read_vcp(VCP_COLOUR_TONE)
        .await
        .map(|v| (v & 0xFF) as u8)
        .filter(|&v| (v as usize) < COLOUR_TONES.len());
    let aim_point = read_vcp(VCP_AIM_POINT)
        .await
        .map(|v| (v & 0xFF) as u8)
        .filter(|&v| (v as usize) < AIM_POINTS.len());
    let screen_size = read_vcp(VCP_SCREEN_SIZE)
        .await
        .map(|v| (v & 0xFF) as u8)
        .filter(|&v| (v as usize) < SCREEN_SIZES.len());
    let mut aim_x = None;
    let mut aim_y = None;
    for _ in 0..2 {
        if let Some(v) = read_vcp(VCP_AIM_POSITION).await {
            if v & 0xFF == 0xFD {
                break;
            }
            if v & AIM_Y_FLAG != 0 {
                aim_y = Some(v & !AIM_Y_FLAG);
            } else {
                aim_x = Some(v);
            }
        }
    }
    let aim_position = match (aim_x, aim_y) {
        (Some(x), Some(y)) => Some(AimPosition { x, y }),
        _ => None,
    };
    MonitorExtras {
        picture_mode,
        aim_position,
        aim_point,
        screen_size,
        colour_tone,
        black_equalizer,
        eye_saver,
        adaptive_sync,
        brightness: level[0],
        contrast: level[1],
        volume: level[2],
        muted,
        sharpness: level[3],
        red_gain: level[4],
        green_gain: level[5],
        blue_gain: level[6],
        lighting,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_e2_bitfields_with_pip_bits_set() {
        // Large-1/Small-2 with PiP large (0x10) + top-right (0x40) => 0x3953
        let status = decode_e2(0x3953).unwrap();
        assert!(status.on);
        assert_eq!(status.layout_index, 1);
        assert_eq!(status.pip_bits, 0x50);
        assert_eq!(layout_from_e2(0x3953), Layout::Pbp2LargeLeft);

        // Off remembering PiP => 0x390E
        let off_pip = decode_e2(0x390E).unwrap();
        assert!(!off_pip.on);
        assert_eq!(off_pip.layout_index, 7);
        assert_eq!(layout_from_e2(0x390E), Layout::Off);
        assert_eq!(remembered_layout_from_e2(0x390E), Some(Layout::Pip));
    }

    #[test]
    fn decodes_e3_for_two_way_and_three_way() {
        let two_way = panes_from_e3(Layout::Pbp2_50_50, 0x0110).unwrap();
        assert_eq!(two_way.get(&PaneChannel::Pane1), Some(&SourceCode::Hdmi2));
        assert_eq!(two_way.get(&PaneChannel::Pane2), Some(&SourceCode::Dp));

        let three_way = panes_from_e3(Layout::Pbp3Equal, 0x8602).unwrap();
        assert_eq!(three_way.get(&PaneChannel::Pane1), Some(&SourceCode::Hdmi2));
        assert_eq!(three_way.get(&PaneChannel::Pane2), Some(&SourceCode::Dp));
        assert_eq!(three_way.get(&PaneChannel::Pane3), Some(&SourceCode::Hdmi3));

        let measured = [
            (0xC020, [SourceCode::Dp, SourceCode::Hdmi2, SourceCode::Hdmi1]),
            (0xC042, [SourceCode::Dp, SourceCode::Hdmi3, SourceCode::Hdmi3]),
            (0xC201, [SourceCode::Dp, SourceCode::Dp, SourceCode::Hdmi2]),
            (0x8810, [SourceCode::Hdmi3, SourceCode::Hdmi1, SourceCode::Dp]),
            (0x8201, [SourceCode::Hdmi1, SourceCode::Dp, SourceCode::Hdmi2]),
        ];
        for (raw, expected) in measured {
            let panes = panes_from_e3(Layout::Pbp3Equal, raw).unwrap();
            let got: Vec<SourceCode> = panes.values().copied().collect();
            assert_eq!(got, expected, "0x{:04X}", raw);
        }
    }

    #[tokio::test]
    async fn read_status_confirms_single_source_and_audio() {
        let cfg = PollingConfig {
            max_attempts: 4,
            poll_delay_ms: 1,
            zero_confirmations: 2,
        };
        let status = read_status(cfg, |vcp| async move {
            match vcp {
                VCP_LAYOUT => Some(0x3902), // Off remembering Large-1/Small-2
                VCP_MAIN_INPUT => Some(0x0F), // DP
                VCP_AUDIO_SOURCE => Some(0x1001), // High byte ignored => pane 1
                _ => None,
            }
        })
        .await
        .unwrap();

        assert_eq!(status.layout, Layout::Off);
        assert_eq!(status.remembered_layout, Some(Layout::Pbp2LargeLeft));
        assert_eq!(status.pane_sources.get(&PaneChannel::Pane1), Some(&SourceCode::Dp));
        assert_eq!(status.audio_source, 1);
    }
}
