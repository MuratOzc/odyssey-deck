use crate::protocol::models::*;
use crate::protocol::status::{decode_e2, lighting_source_from};

const NOT_APPLICABLE: u8 = 0xFD;

pub const KNOWN_CODES: &[(u8, &str)] = &[
    (VCP_BRIGHTNESS, "Brightness"),
    (VCP_CONTRAST, "Contrast"),
    (VCP_RED_GAIN, "Red gain"),
    (VCP_GREEN_GAIN, "Green gain"),
    (VCP_BLUE_GAIN, "Blue gain"),
    (VCP_EYE_SAVER, "Eye Saver"),
    (VCP_COLOUR_TONE, "Colour tone"),
    (VCP_PICTURE_MODE, "Picture mode"),
    (VCP_BLACK_EQUALIZER, "Black Equalizer"),
    (VCP_SCREEN_SIZE, "Screen size"),
    (VCP_AIM_POINT, "Virtual Aim Point"),
    (VCP_ADAPTIVE_SYNC, "Adaptive-Sync"),
    (VCP_MAIN_INPUT, "Main input (MCCS)"),
    (VCP_VOLUME, "Volume"),
    (VCP_SHARPNESS, "Sharpness"),
    (VCP_MUTE, "Mute"),
    (VCP_LAYOUT, "PBP / PiP mode and layout"),
    (VCP_PANE_SOURCES, "Pane inputs"),
    (VCP_AUDIO_SOURCE, "Audio pane"),
    (VCP_LIGHTING_SOURCE, "Core Lighting source"),
    (VCP_LIGHTING_EFFECT, "Core Lighting effect"),
    (VCP_LIGHTING_COLOUR, "Core Lighting colour"),
];

pub const STANDARD_CODES: &[(u8, &str)] = &[
    (0x02, "New control value"),
    (0x08, "Restore colour defaults"),
    (0x09, "Undecoded"),
    (0x0C, "Colour temperature request"),
    (0x0D, "Undecoded"),
    (0x0F, "Undecoded"),
    (0x23, "Undecoded"),
    (0x25, "Off Timer hours"),
    (0x2B, "Undecoded"),
    (0x2C, "Undecoded"),
    (0x2E, "Undecoded"),
    (0xB0, "Settings store"),
    (0xB6, "Display technology"),
    (0xC6, "Application enable key"),
    (0xC8, "Display controller"),
    (0xC9, "Firmware level"),
    (0xCA, "OSD"),
    (0xCC, "OSD language"),
    (0xD6, "Power mode"),
    (0xDC, "Picture mode (read-only mirror)"),
    (0xDF, "VCP version"),
];

pub fn describe_standard(code: u8, raw: u16) -> Option<String> {
    let text = match code {
        0xDC => match PICTURE_MODES.get(raw as usize) {
            Some(name) => format!("{} · mirrors 2D, ignores writes", name),
            None => "mirrors picture mode (2D)".to_string(),
        },
        0xDF => format!("MCCS {}.{}", raw >> 8, raw & 0xFF),
        _ => return None,
    };
    Some(text)
}

pub fn is_known(code: u8) -> bool {
    KNOWN_CODES.iter().any(|&(c, _)| c == code)
}

fn level(raw: u16, max: u8) -> String {
    let value = raw & 0xFF;
    if value > max as u16 {
        return format!("out of range (max {})", max);
    }
    let pct = (value as f32 / max as f32 * 100.0).round() as u16;
    format!("{}% ({} of {})", pct, value, max)
}

fn pane_input(byte: u8) -> &'static str {
    SourceCode::from_e3_code(byte)
        .map(|s| s.label())
        .unwrap_or("unknown")
}

fn effect_label(effect: LightingEffect) -> &'static str {
    match effect {
        LightingEffect::Aurora => "Aurora",
        LightingEffect::AuroraRotation => "Aurora Rotation",
        LightingEffect::Comet => "Comet",
        LightingEffect::Static => "Static",
        LightingEffect::Rainbow => "Rainbow",
        LightingEffect::Breathing => "Breathing",
    }
}

pub fn describe_known(code: u8, raw: u16) -> Option<String> {
    let low = (raw & 0xFF) as u8;
    let text = match code {
        VCP_BRIGHTNESS => level(raw, MAX_BRIGHTNESS),
        VCP_CONTRAST => level(raw, MAX_CONTRAST),
        VCP_VOLUME => level(raw, MAX_VOLUME),
        VCP_SHARPNESS => level(raw, MAX_SHARPNESS),
        VCP_COLOUR_TONE if low == NOT_APPLICABLE => "not available now".to_string(),
        VCP_COLOUR_TONE => COLOUR_TONES
            .get(raw as usize)
            .map(|name| name.to_string())
            .unwrap_or_else(|| "unknown tone".to_string()),
        VCP_AIM_POINT if low == NOT_APPLICABLE => "not available now".to_string(),
        VCP_AIM_POINT => AIM_POINTS
            .get(raw as usize)
            .map(|name| name.to_string())
            .unwrap_or_else(|| "unknown".to_string()),
        VCP_SCREEN_SIZE => SCREEN_SIZES
            .get(raw as usize)
            .map(|name| name.to_string())
            .unwrap_or_else(|| "unknown".to_string()),
        VCP_BLACK_EQUALIZER if low == NOT_APPLICABLE => "not available now".to_string(),
        VCP_BLACK_EQUALIZER => format!("{} of {}", low, MAX_BLACK_EQUALIZER),
        VCP_EYE_SAVER => match low {
            0 => "Off".to_string(),
            1 | 2 => format!("On, level {}", low),
            _ => "unknown".to_string(),
        },
        VCP_ADAPTIVE_SYNC => match raw {
            0 => "Off".to_string(),
            1 => "On".to_string(),
            _ => "unknown".to_string(),
        },
        VCP_PICTURE_MODE => PICTURE_MODES
            .get(raw as usize)
            .map(|name| name.to_string())
            .unwrap_or_else(|| "unknown mode".to_string()),
        VCP_RED_GAIN | VCP_GREEN_GAIN | VCP_BLUE_GAIN => level(raw, MAX_COLOUR_GAIN),
        VCP_MUTE => match raw {
            MUTE_ON => "Muted".to_string(),
            MUTE_OFF => "Not muted".to_string(),
            _ => "unknown".to_string(),
        },
        VCP_MAIN_INPUT => SourceCode::from_mccs_code(raw)
            .map(|s| s.label().to_string())
            .unwrap_or_else(|| "unknown input".to_string()),
        VCP_LAYOUT => match decode_e2(raw) {
            None => "not a G95NC status (stale read?)".to_string(),
            Some(status) => {
                let layout = Layout::from_status_index(status.layout_index)
                    .map(|l| l.label())
                    .unwrap_or("unknown layout");
                let mut text = if status.on {
                    format!("On · {}", layout)
                } else {
                    format!("Off · remembers {}", layout)
                };
                let size = ["small (1280x720)", "large (1920x1080)", "720x480 (not in the menu)", "unknown size"][((raw >> 4) & 0x03) as usize];
                let corner = ["top left", "top right", "bottom left", "bottom right"]
                    [((raw >> 6) & 0x03) as usize];
                text.push_str(&format!(" · PiP inset {}, {}", size, corner));
                text
            }
        },
        VCP_PANE_SOURCES => {
            if raw & 0x8000 != 0 {
                format!(
                    "Pane 1 {} · Pane 2 {} · Pane 3 {}",
                    pane_input(((raw >> 10) & 0x1F) as u8),
                    pane_input(((raw >> 5) & 0x1F) as u8),
                    pane_input((raw & 0x1F) as u8)
                )
            } else {
                format!(
                    "Pane 1 {} · Pane 2 {}",
                    pane_input((raw >> 8) as u8),
                    pane_input(low)
                )
            }
        }
        VCP_AUDIO_SOURCE => {
            if low <= 2 {
                format!("Pane {}", low + 1)
            } else {
                "unknown pane".to_string()
            }
        }
        VCP_LIGHTING_SOURCE => match lighting_source_from(Some(raw)) {
            LightingSource::Off => "Off".to_string(),
            LightingSource::Manual => "Manual".to_string(),
            LightingSource::CoreSync => "CoreSync (read-only)".to_string(),
            LightingSource::Unknown => "unknown source".to_string(),
        },
        VCP_LIGHTING_EFFECT => {
            if low == NOT_APPLICABLE {
                "not applicable now".to_string()
            } else {
                LightingEffect::from_code(low)
                    .map(|e| effect_label(e).to_string())
                    .unwrap_or_else(|| "unknown effect".to_string())
            }
        }
        VCP_LIGHTING_COLOUR => {
            if low == NOT_APPLICABLE {
                "not applicable now".to_string()
            } else if low <= MAX_LIGHTING_COLOUR {
                format!("row {}, column {}", low / 13 + 1, low % 13 + 1)
            } else {
                "unknown colour".to_string()
            }
        }
        _ => return None,
    };
    Some(text)
}

fn vendor_hint(code: u8) -> Option<&'static str> {
    match code {
        0xE4 => Some("PC/AV mode on other Odyssey models; unconfirmed here"),
        0xEE => Some("aim point nudge: write 4 to begin, 0-3 to move, 5 to end"),
        0xEF => Some("aim point position: one axis per read, bit 13 = y"),
        0xF1 => Some("sent by Samsung Display Manager"),
        0xFE => Some("has differed between layouts"),
        _ => None,
    }
}

pub fn describe_vendor(code: u8, raw: u16) -> Option<String> {
    let unavailable = (raw & 0xFF) as u8 == NOT_APPLICABLE;
    match (unavailable, vendor_hint(code)) {
        (true, Some(hint)) => Some(format!("not available now · {}", hint)),
        (true, None) => Some("not available now".to_string()),
        (false, Some(hint)) => Some(hint.to_string()),
        (false, None) => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn describes_layout_on_off_and_pip_bits() {
        assert_eq!(
            describe_known(VCP_LAYOUT, 0x3901).unwrap(),
            format!("On · {} · PiP inset small (1280x720), top left", Layout::Pbp2_50_50.label())
        );
        assert_eq!(
            describe_known(VCP_LAYOUT, 0x390E).unwrap(),
            format!("Off · remembers {} · PiP inset small (1280x720), top left", Layout::Pip.label())
        );
        assert!(describe_known(VCP_LAYOUT, 0x39D3)
            .unwrap()
            .ends_with("PiP inset large (1920x1080), bottom right"));
        assert!(describe_known(VCP_LAYOUT, 0x0000)
            .unwrap()
            .starts_with("not a G95NC status"));
    }

    #[test]
    fn describes_pane_inputs_by_layout() {
        assert_eq!(
            describe_known(VCP_PANE_SOURCES, 0x0110).unwrap(),
            format!(
                "Pane 1 {} · Pane 2 {}",
                SourceCode::Hdmi2.label(),
                SourceCode::Dp.label()
            )
        );
        assert_eq!(
            describe_known(VCP_PANE_SOURCES, 0x8602).unwrap(),
            format!(
                "Pane 1 {} · Pane 2 {} · Pane 3 {}",
                SourceCode::Hdmi2.label(),
                SourceCode::Dp.label(),
                SourceCode::Hdmi3.label()
            )
        );
    }

    #[test]
    fn describes_levels_audio_and_lighting() {
        assert_eq!(describe_known(VCP_BRIGHTNESS, 18).unwrap(), "36% (18 of 50)");
        assert_eq!(describe_known(VCP_VOLUME, 100).unwrap(), "100% (100 of 100)");
        assert_eq!(describe_known(VCP_AUDIO_SOURCE, 0x1002).unwrap(), "Pane 3");
        assert_eq!(
            describe_known(VCP_LIGHTING_COLOUR, 24).unwrap(),
            "row 2, column 12"
        );
        assert_eq!(
            describe_known(VCP_LIGHTING_EFFECT, 0x00FD).unwrap(),
            "not applicable now"
        );
    }

    #[test]
    fn vendor_codes_get_the_unavailable_marker_and_hints() {
        assert_eq!(describe_vendor(0xE9, 0x00FD).unwrap(), "not available now");
        assert!(describe_vendor(0xF1, 0x00FD).unwrap().contains("Samsung Display Manager"));
        assert_eq!(describe_known(VCP_ADAPTIVE_SYNC, 1).unwrap(), "On");
        assert_eq!(describe_known(VCP_BLACK_EQUALIZER, 0x00FD).unwrap(), "not available now");
        assert_eq!(describe_vendor(0xE0, 0x0000), None);
    }
}
