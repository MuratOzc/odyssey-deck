#[cfg(target_os = "windows")]
pub mod windows_dxva2;
#[cfg(target_os = "windows")]
pub mod windows_nvapi;

#[cfg(target_os = "linux")]
pub mod linux_ddcutil;

#[cfg(target_os = "macos")]
pub mod macos_betterdisplay;

use crate::protocol::models::*;
use crate::protocol::lab::{describe_known, describe_vendor, is_known, KNOWN_CODES};
use crate::protocol::status::{read_extras, read_status, PollingConfig};
use crate::protocol::writers::{set_audio_source, set_layout, set_pane_source, LayoutTiming, VcpBus};

/// Low-level synchronous/blocking transport abstraction implemented per OS.
pub trait MonitorTransport: Send {
    fn transport_info(&self) -> TransportInfo;
    fn confirms_writes(&self) -> bool;
    fn polling_config(&self) -> PollingConfig;
    fn layout_timing(&self) -> LayoutTiming;
    fn read_vcp(&mut self, code: u8) -> Option<u16>;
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
        let known: Vec<(u8, &str, Option<u16>)> = KNOWN_CODES
            .iter()
            .map(|&(code, label)| (code, label, self.transport.read_vcp(code)))
            .collect();
        let e2 = known
            .iter()
            .find(|(code, _, _)| *code == VCP_LAYOUT)
            .and_then(|(_, _, raw)| *raw);

        let mut results: Vec<VcpDebugEntry> = known
            .into_iter()
            .map(|(code, label, raw)| VcpDebugEntry {
                code: format!("0x{:02X}", code),
                label: label.to_string(),
                raw,
                hex: raw.map(|v| format!("0x{:04X}", v)),
                note: raw.and_then(|v| describe_known(code, v, e2)),
            })
            .collect();

        for code in (0xE0..=0xFFu8).filter(|&c| !is_known(c)) {
            let raw = self.transport.read_vcp(code);
            results.push(VcpDebugEntry {
                code: format!("0x{:02X}", code),
                label: "Vendor (undecoded)".to_string(),
                raw,
                hex: raw.map(|v| format!("0x{:04X}", v)),
                note: raw.and_then(|v| describe_vendor(code, v)),
            });
        }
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
}
