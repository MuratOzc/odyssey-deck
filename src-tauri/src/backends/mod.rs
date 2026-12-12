#[cfg(target_os = "windows")]
pub mod windows_dxva2;
#[cfg(target_os = "windows")]
pub mod windows_nvapi;

#[cfg(target_os = "linux")]
pub mod linux_ddcutil;

#[cfg(target_os = "macos")]
pub mod macos_betterdisplay;

use crate::protocol::models::*;
use crate::protocol::lab::{
    describe_known, describe_standard, describe_vendor, is_known, KNOWN_CODES, STANDARD_CODES,
};
use crate::protocol::status::{read_extras, read_status, PollingConfig};
use crate::protocol::writers::{
    set_audio_source, set_layout, set_pane_source, swap_panes, LayoutTiming, VcpBus,
};

/// Low-level synchronous/blocking transport abstraction implemented per OS.
pub trait MonitorTransport: Send {
    fn transport_info(&self) -> TransportInfo;
    fn confirms_writes(&self) -> bool;
    fn polling_config(&self) -> PollingConfig;
    fn layout_timing(&self) -> LayoutTiming;
    fn read_vcp(&mut self, code: u8) -> Option<u16>;
    fn read_vcp_with_max(&mut self, code: u8) -> Option<(u16, Option<u16>)> {
        self.read_vcp(code).map(|current| (current, None))
    }
    fn write_vcp(&mut self, code: u8, value: u16) -> bool;
    fn rediscover(&mut self);
    fn last_error(&self) -> Option<String>;
    fn clear_error(&mut self);
    fn update_cli_paths(&mut self, _ddcutil: &str, _betterdisplay: &str) {}
}

impl VcpBus for Box<dyn MonitorTransport> {
    fn read_vcp(&mut self, code: u8) -> Option<u16> {
        (**self).read_vcp(code)
    }

    fn write_vcp(&mut self, code: u8, value: u16) -> bool {
        (**self).write_vcp(code, value)
    }
}

pub fn create_platform_transport(
    ddcutil_path: &str,
    betterdisplay_path: &str,
) -> Box<dyn MonitorTransport> {
    #[cfg(target_os = "windows")]
    {
        let _ = (ddcutil_path, betterdisplay_path);
        Box::new(windows_dxva2::WindowsTransport::new())
    }
    #[cfg(target_os = "linux")]
    {
        let _ = betterdisplay_path;
        Box::new(linux_ddcutil::DdcutilTransport::new(ddcutil_path.to_string()))
    }
    #[cfg(target_os = "macos")]
    {
        let _ = ddcutil_path;
        Box::new(macos_betterdisplay::BetterDisplayTransport::new(
            betterdisplay_path.to_string(),
        ))
    }
}

/// High-level serialized monitor controller built on top of the OS transport.
/// All calls acquire the transport exclusively so concurrent UI actions never collide on DDC/CI.
pub struct MonitorController {
    transport: Box<dyn MonitorTransport>,
}

impl MonitorController {
    pub fn new(ddcutil_path: &str, betterdisplay_path: &str) -> Self {
        Self {
            transport: create_platform_transport(ddcutil_path, betterdisplay_path),
        }
    }

    pub fn transport_info(&self) -> TransportInfo {
        self.transport.transport_info()
    }

    pub fn last_error(&self) -> Option<String> {
        self.transport.last_error()
    }

    pub fn update_cli_paths(&mut self, ddcutil: &str, betterdisplay: &str) {
        self.transport.update_cli_paths(ddcutil, betterdisplay);
    }

    pub fn rediscover(&mut self) {
        self.transport.rediscover();
    }

    pub async fn get_status(&mut self) -> Option<MonitorStatus> {
        self.transport.clear_error();
        let cfg = self.transport.polling_config();
        let transport = &mut self.transport;
        read_status(cfg, |code| {
            let val = transport.read_vcp(code);
            async move { val }
        })
        .await
    }

    pub async fn get_extras(&mut self) -> MonitorExtras {
        let transport = &mut self.transport;
        read_extras(|code| {
            let val = transport.read_vcp(code);
            async move { val }
        })
        .await
    }

    pub async fn set_layout<P: FnMut(&str)>(
        &mut self,
        layout: Layout,
        on_progress: P,
    ) -> Result<(), String> {
        self.transport.clear_error();
        let timing = self.transport.layout_timing();
        set_layout(&mut self.transport, layout, timing, on_progress).await
    }

    pub async fn set_main_source(&mut self, source: SourceCode) -> Result<(), String> {
        self.transport.clear_error();
        if self.transport.write_vcp(VCP_MAIN_INPUT, source.mccs_code()) {
            Ok(())
        } else {
            Err(self
                .transport
                .last_error()
                .unwrap_or_else(|| format!("Failed to switch main input to {}.", source.label())))
        }
    }

    pub async fn set_pane_source(
        &mut self,
        channel: PaneChannel,
        source: SourceCode,
    ) -> Result<(), String> {
        self.transport.clear_error();
        let confirms = self.transport.confirms_writes();
        set_pane_source(&mut self.transport, channel, source, confirms).await
    }

    pub async fn swap_panes(&mut self) -> Result<(), String> {
        self.transport.clear_error();
        swap_panes(&mut self.transport).await
    }

    pub async fn set_audio_source(&mut self, audio_pane: u8) -> Result<(), String> {
        self.transport.clear_error();
        set_audio_source(&mut self.transport, audio_pane).await
    }

    pub fn set_brightness(&mut self, value: u8) -> bool {
        let clamped = value.min(MAX_BRIGHTNESS) as u16;
        self.transport.write_vcp(VCP_BRIGHTNESS, clamped)
    }

    pub fn set_level(&mut self, code: u8, value: u8) -> bool {
        self.transport.write_vcp(code, value as u16)
    }

    /// The levels the monitor keeps per picture mode; everything else is left as None.
    pub fn get_picture_levels(&mut self) -> MonitorExtras {
        let mut read = |code: u8, max: u8| {
            self.transport
                .read_vcp(code)
                .map(|v| (v & 0xFF) as u8)
                .filter(|&v| v <= max)
        };
        MonitorExtras {
            brightness: read(VCP_BRIGHTNESS, MAX_BRIGHTNESS),
            contrast: read(VCP_CONTRAST, MAX_CONTRAST),
            sharpness: read(VCP_SHARPNESS, MAX_SHARPNESS),
            red_gain: read(VCP_RED_GAIN, MAX_COLOUR_GAIN),
            green_gain: read(VCP_GREEN_GAIN, MAX_COLOUR_GAIN),
            blue_gain: read(VCP_BLUE_GAIN, MAX_COLOUR_GAIN),
            volume: None,
            muted: None,
            picture_mode: None,
            colour_tone: read(VCP_COLOUR_TONE, COLOUR_TONES.len() as u8 - 1),
            black_equalizer: read(VCP_BLACK_EQUALIZER, MAX_BLACK_EQUALIZER),
            eye_saver: None,
            adaptive_sync: None,
            aim_point: None,
            aim_position: None,
            screen_size: None,
            lighting: None,
        }
    }

    pub fn set_picture_mode(&mut self, mode: u8) -> bool {
        (mode as usize) < PICTURE_MODES.len()
            && self.transport.write_vcp(VCP_PICTURE_MODE, mode as u16)
    }

    /// Colour tone and Black Equalizer, which read 0xFD while Eye Saver is on.
    pub fn read_eye_saver_dependents(&mut self) -> (Option<u8>, Option<u8>) {
        let mut read = |code: u8, max: u8| {
            self.transport
                .read_vcp(code)
                .map(|v| (v & 0xFF) as u8)
                .filter(|&v| v <= max)
        };
        (
            read(VCP_COLOUR_TONE, COLOUR_TONES.len() as u8 - 1),
            read(VCP_BLACK_EQUALIZER, MAX_BLACK_EQUALIZER),
        )
    }

    pub fn set_pip_size(&mut self, size: u8) -> bool {
        size <= MAX_PIP_SIZE && self.transport.write_vcp(VCP_LAYOUT, E2_PIP_SIZE_BASE + size as u16)
    }

    pub fn set_pip_position(&mut self, position: u8) -> bool {
        position <= MAX_PIP_POSITION
            && self
                .transport
                .write_vcp(VCP_LAYOUT, E2_PIP_POSITION_BASE + position as u16)
    }

    pub fn set_aim_position(&mut self, position: AimPosition) -> bool {
        let x = position.x.clamp(AIM_X_RANGE.0, AIM_X_RANGE.1);
        let y = position.y.clamp(AIM_Y_RANGE.0, AIM_Y_RANGE.1);
        self.transport.write_vcp(VCP_AIM_POSITION, x)
            && self.transport.write_vcp(VCP_AIM_POSITION, AIM_Y_FLAG | y)
    }

    pub fn set_response_time(&mut self, value: u8) -> bool {
        value <= MAX_RESPONSE_TIME && self.transport.write_vcp(VCP_RESPONSE_TIME, value as u16)
    }

    pub fn set_muted(&mut self, muted: bool) -> bool {
        self.transport
            .write_vcp(VCP_MUTE, if muted { MUTE_ON } else { MUTE_OFF_WRITE })
    }

    pub fn set_lighting_on(&mut self, on: bool) -> bool {
        self.transport
            .write_vcp(VCP_LIGHTING_SOURCE, if on { 0x01 } else { 0x00 })
    }

    pub fn set_lighting_effect(&mut self, effect: LightingEffect) -> bool {
        self.transport.write_vcp(VCP_LIGHTING_EFFECT, effect.code())
    }

    pub fn set_lighting_colour(&mut self, colour: u8) -> bool {
        if colour > MAX_LIGHTING_COLOUR {
            return false;
        }
        self.transport
            .write_vcp(VCP_LIGHTING_COLOUR, colour as u16)
    }

    pub fn probe_debug_vcps(&mut self) -> Vec<VcpDebugEntry> {
        let mut codes: Vec<(u8, &str, bool)> = KNOWN_CODES
            .iter()
            .map(|&(code, label)| (code, label, true))
            .collect();
        codes.extend(STANDARD_CODES.iter().map(|&(code, label)| (code, label, false)));
        codes.extend(
            (0xE0..=0xFFu8)
                .filter(|&c| !is_known(c))
                .map(|c| (c, "Vendor (undecoded)", false)),
        );

        let reads: Vec<(u8, &str, bool, Option<(u16, Option<u16>)>)> = codes
            .into_iter()
            .map(|(code, label, known)| (code, label, known, self.transport.read_vcp_with_max(code)))
            .collect();
        let mut results: Vec<VcpDebugEntry> = reads
            .into_iter()
            .map(|(code, label, known, read)| {
                let raw = read.map(|(raw, _)| raw);
                VcpDebugEntry {
                    code: format!("0x{:02X}", code),
                    label: label.to_string(),
                    raw,
                    max: read.and_then(|(_, max)| max),
                    hex: raw.map(|v| format!("0x{:04X}", v)),
                    note: raw.and_then(|v| {
                        if known {
                            describe_known(code, v)
                        } else if code >= 0xE0 {
                            describe_vendor(code, v)
                        } else {
                            describe_standard(code, v)
                        }
                    }),
                }
            })
            .collect();
        results.sort_by(|a, b| a.code.cmp(&b.code));
        results
    }
}

#[cfg(test)]
mod live_tests {
    use super::*;

    #[tokio::test]
    #[ignore = "Reads from a real physically connected G95NC monitor"]
    async fn live_hardware_probe() {
        let mut ctrl = MonitorController::new("ddcutil", "betterdisplaycli");
        let status = ctrl.get_status().await;
        let transport = ctrl.transport_info();
        let extras = ctrl.get_extras().await;
        println!("Transport: {:?}", transport);
        println!("Status:    {:?}", status);
        println!("Extras:    {:?}", extras);
        println!("LastErr:   {:?}", ctrl.last_error());
        assert!(status.is_some(), "Expected a connected G95NC to respond");
    }

    /// PROBE="dump; layout 4; s 3000; w E3 0010; r E3" — layout N indexes Layout::ALL.
    #[tokio::test]
    #[ignore = "Reads from and writes to a real physically connected G95NC monitor"]
    async fn live_script() {
        let script = std::env::var("PROBE").expect("set PROBE");
        let mut ctrl = MonitorController::new("ddcutil", "betterdisplaycli");
        let hex8 = |t: &str| u8::from_str_radix(t, 16).expect("hex code");
        for step in script.split(';').map(str::trim).filter(|s| !s.is_empty()) {
            let parts: Vec<&str> = step.split_whitespace().collect();
            match parts[0] {
                "r" => {
                    let code = hex8(parts[1]);
                    match ctrl.transport.read_vcp_with_max(code) {
                        Some((v, max)) => println!("P r {:02X} = 0x{:04X} max {:?}", code, v, max),
                        None => println!("P r {:02X} = none", code),
                    }
                }
                "w" => {
                    let code = hex8(parts[1]);
                    let value = u16::from_str_radix(parts[2], 16).expect("hex value");
                    let ok = ctrl.transport.write_vcp(code, value);
                    println!("P w {:02X} 0x{:04X} -> {}", code, value, ok);
                }
                "s" => {
                    let ms: u64 = parts[1].parse().expect("ms");
                    tokio::time::sleep(std::time::Duration::from_millis(ms)).await;
                }
                "layout" => {
                    let layout = Layout::ALL[parts[1].parse::<usize>().expect("index")];
                    let result = ctrl.set_layout(layout, |_| {}).await;
                    println!("P layout {:?} -> {:?}", layout, result);
                }
                "dump" => {
                    let line: Vec<String> = [0xE2u8, 0xE3, 0xE8, 0x60, 0xED, 0xEE, 0xEF, 0xF1, 0xF2, 0xFE]
                        .iter()
                        .map(|&c| match ctrl.transport.read_vcp(c) {
                            Some(v) => format!("{:02X}={:04X}", c, v),
                            None => format!("{:02X}=none", c),
                        })
                        .collect();
                    println!("P dump {}", line.join(" "));
                }
                "watch" => {
                    let secs: u64 = parts[1].parse().expect("seconds");
                    let codes: Vec<u8> = match parts.get(2) {
                        Some(list) => list.split(',').map(hex8).collect(),
                        None => KNOWN_CODES
                            .iter()
                            .chain(STANDARD_CODES.iter())
                            .map(|&(c, _)| c)
                            .chain((0xE0..=0xFFu8).filter(|&c| !is_known(c)))
                            .collect(),
                    };
                    let mut last: std::collections::BTreeMap<u8, u16> = Default::default();
                    let start = std::time::Instant::now();
                    let mut first = true;
                    while start.elapsed().as_secs() < secs {
                        for &code in &codes {
                            tokio::time::sleep(std::time::Duration::from_millis(250)).await;
                            let Some(v) = ctrl.transport.read_vcp(code) else { continue };
                            let old = last.insert(code, v);
                            if !first && old != Some(v) {
                                println!(
                                    "P t+{:>4}s {:02X}: {} -> 0x{:04X}",
                                    start.elapsed().as_secs(),
                                    code,
                                    old.map_or("none".to_string(), |o| format!("0x{:04X}", o)),
                                    v
                                );
                            }
                        }
                        if first {
                            println!("P watch baseline of {} codes taken", last.len());
                            first = false;
                        }
                    }
                }
                "sweep" => {
                    let code = hex8(parts[1]);
                    let from = u16::from_str_radix(parts[2], 16).expect("from");
                    let to = u16::from_str_radix(parts[3], 16).expect("to");
                    let wait: u64 = parts[4].parse().expect("ms");
                    'outer: for value in from..=to {
                        let ok = ctrl.transport.write_vcp(code, value);
                        tokio::time::sleep(std::time::Duration::from_millis(wait)).await;
                        let mut read = None;
                        for _ in 0..4 {
                            read = ctrl.transport.read_vcp(code);
                            if read.is_some() {
                                break;
                            }
                            tokio::time::sleep(std::time::Duration::from_millis(2_000)).await;
                        }
                        match read {
                            Some(v) => println!("P sweep {:02X} <- 0x{:04X} ({}) reads 0x{:04X}", code, value, ok, v),
                            None => {
                                println!("P sweep {:02X} <- 0x{:04X} ({}) NO ANSWER, stopping", code, value, ok);
                                break 'outer;
                            }
                        }
                    }
                }
                other => panic!("unknown step {}", other),
            }
        }
    }
}
