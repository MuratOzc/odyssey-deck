use std::ffi::c_void;
use std::ptr;
use std::sync::Arc;
use std::time::{Duration, Instant};

use windows_sys::Win32::Devices::Display::{
    DestroyPhysicalMonitor, GetNumberOfPhysicalMonitorsFromHMONITOR,
    GetPhysicalMonitorsFromHMONITOR, GetVCPFeatureAndVCPFeatureReply, SetVCPFeature,
    PHYSICAL_MONITOR,
};
use windows_sys::Win32::Foundation::{BOOL, HANDLE, LPARAM, RECT};
use windows_sys::Win32::Graphics::Gdi::{
    EnumDisplayDevicesW, EnumDisplayMonitors, GetMonitorInfoW, DISPLAY_DEVICEW, HDC, HMONITOR,
    MONITORINFOEXW,
};
use windows_sys::Win32::UI::WindowsAndMessaging::EDD_GET_DEVICE_INTERFACE_NAME;

use crate::backends::windows_nvapi::{NvApi, NvApiChannel};
use crate::backends::MonitorTransport;
use crate::protocol::models::*;
use crate::protocol::status::{decode_e2, PollingConfig};
use crate::protocol::writers::LayoutTiming;

const E2_PROBE_READS: usize = 3;
const REDISCOVER_MIN_INTERVAL_MS: u64 = 1_500;

struct CachedDxva2 {
    handle: HANDLE,
    hardware_id: Option<String>,
}

// SAFETY: Physical monitor HANDLEs are OS handles used strictly sequentially behind a Mutex.
unsafe impl Send for CachedDxva2 {}

impl Drop for CachedDxva2 {
    fn drop(&mut self) {
        if !self.handle.is_null() {
            unsafe {
                DestroyPhysicalMonitor(self.handle);
            }
        }
    }
}

pub struct WindowsTransport {
    dxva2: Option<CachedDxva2>,
    nvapi_channel: Option<NvApiChannel>,
    nvapi_loaded: bool,
    nvapi: Option<Arc<NvApi>>,
    last_discovery: Option<Instant>,
    ever_found: bool,
    last_error: Option<String>,
}

impl WindowsTransport {
    pub fn new() -> Self {
        Self {
            dxva2: None,
            nvapi_channel: None,
            nvapi_loaded: false,
            nvapi: None,
            last_discovery: None,
            ever_found: false,
            last_error: None,
        }
    }

    fn has_connection(&self) -> bool {
        self.dxva2.is_some() || self.nvapi_channel.is_some()
    }

    fn get_nvapi(&mut self) -> Option<Arc<NvApi>> {
        if !self.nvapi_loaded {
            self.nvapi_loaded = true;
            self.nvapi = NvApi::load();
        }
        self.nvapi.clone()
    }

    fn find_g95nc(&mut self, force_refresh: bool) {
        if !force_refresh && self.has_connection() {
            return;
        }
        if let Some(last) = self.last_discovery {
            if last.elapsed() < Duration::from_millis(REDISCOVER_MIN_INTERVAL_MS) {
                return;
            }
        }
        self.last_discovery = Some(Instant::now());
        self.dxva2 = None;
        self.nvapi_channel = None;

        // 1. Try DXVA2 first (handles all desktop displays on any GPU vendor).
        let mut discovered: Vec<(HANDLE, Option<String>)> = Vec::new();
        unsafe {
            EnumDisplayMonitors(
                ptr::null_mut(),
                ptr::null(),
                Some(enum_monitors_proc),
                &mut discovered as *mut Vec<(HANDLE, Option<String>)> as LPARAM,
            );
        }

        let candidates: Vec<(Option<&str>, usize)> = discovered
            .iter()
            .map(|(handle, hw_id)| {
                let id_ref = hw_id.as_deref();
                let score = if could_be_g95nc(id_ref) {
                    e2_probe_score(*handle)
                } else {
                    0
                };
                (id_ref, score)
            })
            .collect();

        let selected_idx = choose_connection(&candidates);
        for (idx, (handle, hw_id)) in discovered.into_iter().enumerate() {
            if Some(idx) == selected_idx {
                self.dxva2 = Some(CachedDxva2 {
                    handle,
                    hardware_id: hw_id,
                });
            } else if !handle.is_null() {
                unsafe {
                    DestroyPhysicalMonitor(handle);
                }
            }
        }

        // 2. If DXVA2 found no answering G95NC (e.g. DP 2.1 @ 240Hz sole desktop display),
        // fall back to raw NVIDIA NVAPI I2C to reach an off-desktop HDMI cable.
        if self.dxva2.is_none() {
            self.nvapi_channel = self.find_nvapi_channel();
        }

        if self.has_connection() {
            self.ever_found = true;
            self.last_error = None;
        } else if self.ever_found {
            self.last_error = Some(
                "The monitor isn't answering right now (it may still be switching). Try again in a moment."
                    .into(),
            );
        } else {
            self.last_error = Some(
                "G95NC not found: no Samsung monitor answered with a PBP status (0x39xx). If using DP 2.1 at 240 Hz, keep a secondary HDMI cable connected for NVAPI fallback."
                    .into(),
            );
        }
    }

    fn find_nvapi_channel(&mut self) -> Option<NvApiChannel> {
        let api = self.get_nvapi()?;
        let mut best: Option<(NvApiChannel, usize)> = None;
        for display_id in api.connected_display_ids() {
            let Some(output) = api.output(display_id) else {
                continue;
            };
            let mut ch = NvApiChannel::new(api.clone(), output);
            let mut score = 0usize;
            for _ in 0..E2_PROBE_READS {
                if ch.get(VCP_LAYOUT).and_then(decode_e2).is_some() {
                    score += 1;
                }
            }
            if score > 0 && best.as_ref().map_or(true, |(_, bs)| score > *bs) {
                best = Some((ch, score));
            }
        }
        best.map(|(ch, _)| ch)
    }

    fn read_once(&mut self, code: u8) -> Option<u16> {
        self.read_once_with_max(code).map(|(current, _)| current)
    }

    fn read_once_with_max(&mut self, code: u8) -> Option<(u16, u16)> {
        if let Some(dx) = &self.dxva2 {
            let mut current: u32 = 0;
            let mut maximum: u32 = 0;
            let ok = unsafe {
                GetVCPFeatureAndVCPFeatureReply(
                    dx.handle,
                    code,
                    ptr::null_mut(),
                    &mut current,
                    &mut maximum,
                )
            };
            return if ok != 0 {
                Some(((current & 0xFFFF) as u16, (maximum & 0xFFFF) as u16))
            } else {
                None
            };
        }
        if let Some(ch) = &mut self.nvapi_channel {
            return ch.get_with_max(code);
        }
        None
    }

    fn write_once(&mut self, code: u8, value: u16) -> bool {
        if let Some(dx) = &self.dxva2 {
            let ok = unsafe { SetVCPFeature(dx.handle, code, value as u32) };
            return ok != 0;
        }
        if let Some(ch) = &mut self.nvapi_channel {
            return ch.set(code, value);
        }
        false
    }
}

impl MonitorTransport for WindowsTransport {
    fn transport_info(&self) -> TransportInfo {
        if let Some(dx) = &self.dxva2 {
            return TransportInfo {
                kind: TransportKind::Dxva2,
                detail: "Windows DXVA2 (Native)".into(),
                hardware_id: dx.hardware_id.clone(),
                confirms_writes: true,
            };
        }
        if let Some(ch) = &self.nvapi_channel {
            return TransportInfo {
                kind: TransportKind::NvApi,
                detail: format!("NVIDIA NVAPI I2C (Display 0x{:08X})", ch.display_id()),
                hardware_id: None,
                confirms_writes: true,
            };
        }
        TransportInfo {
            kind: TransportKind::Disconnected,
            detail: "No G95NC responding".into(),
            hardware_id: None,
            confirms_writes: true,
        }
    }

    fn confirms_writes(&self) -> bool {
        true
    }

    fn polling_config(&self) -> PollingConfig {
        PollingConfig {
            max_attempts: 6,
            poll_delay_ms: 300,
            zero_confirmations: 2,
        }
    }

    fn layout_timing(&self) -> LayoutTiming {
        LayoutTiming::windows_confirm()
    }

    fn read_vcp(&mut self, code: u8) -> Option<u16> {
        self.find_g95nc(false);
        if !self.has_connection() {
            return None;
        }
        if let Some(val) = self.read_once(code) {
            return Some(val);
        }
        self.find_g95nc(true);
        self.read_once(code)
    }

    fn read_vcp_with_max(&mut self, code: u8) -> Option<(u16, Option<u16>)> {
        self.find_g95nc(false);
        if !self.has_connection() {
            return None;
        }
        self.read_once_with_max(code)
            .map(|(current, maximum)| (current, Some(maximum)))
    }

    fn write_vcp(&mut self, code: u8, value: u16) -> bool {
        self.find_g95nc(false);
        if !self.has_connection() {
            return false;
        }
        if self.write_once(code, value) {
            return true;
        }
        self.find_g95nc(true);
        self.write_once(code, value)
    }

    fn rediscover(&mut self) {
        self.last_discovery = None;
        self.find_g95nc(true);
    }

    fn last_error(&self) -> Option<String> {
        self.last_error.clone()
    }

    fn clear_error(&mut self) {
        self.last_error = None;
    }
}

unsafe extern "system" fn enum_monitors_proc(
    h_monitor: HMONITOR,
    _hdc: HDC,
    _rect: *mut RECT,
    lparam: LPARAM,
) -> BOOL {
    let out = &mut *(lparam as *mut Vec<(HANDLE, Option<String>)>);
    let mut count: u32 = 0;
    if GetNumberOfPhysicalMonitorsFromHMONITOR(h_monitor, &mut count) != 0 && count > 0 {
        let mut monitors: Vec<PHYSICAL_MONITOR> = vec![std::mem::zeroed(); count as usize];
        if GetPhysicalMonitorsFromHMONITOR(h_monitor, count, monitors.as_mut_ptr()) != 0 {
            for (idx, pm) in monitors.into_iter().enumerate() {
                if !pm.hPhysicalMonitor.is_null() {
                    let hw_id = hardware_id_of(h_monitor, idx as u32);
                    out.push((pm.hPhysicalMonitor, hw_id));
                }
            }
        }
    }
    1
}

fn hardware_id_of(h_monitor: HMONITOR, index: u32) -> Option<String> {
    unsafe {
        let mut info: MONITORINFOEXW = std::mem::zeroed();
        info.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
        if GetMonitorInfoW(h_monitor, &mut info.monitorInfo as *mut _ as *mut c_void as *mut _) == 0
        {
            return None;
        }

        let mut device: DISPLAY_DEVICEW = std::mem::zeroed();
        device.cb = std::mem::size_of::<DISPLAY_DEVICEW>() as u32;
        if EnumDisplayDevicesW(
            info.szDevice.as_ptr(),
            index,
            &mut device,
            EDD_GET_DEVICE_INTERFACE_NAME,
        ) == 0
        {
            return None;
        }

        let len = device
            .DeviceID
            .iter()
            .position(|&c| c == 0)
            .unwrap_or(device.DeviceID.len());
        let dev_id = String::from_utf16_lossy(&device.DeviceID[..len]);
        // e.g. \\?\DISPLAY#SAM747C#5&1234abcd&0&UID4352#{e6f07b5f-...}
        dev_id
            .split('#')
            .nth(1)
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string())
    }
}

fn e2_probe_score(handle: HANDLE) -> usize {
    let mut score = 0usize;
    for _ in 0..E2_PROBE_READS {
        let mut current: u32 = 0;
        let ok = unsafe {
            GetVCPFeatureAndVCPFeatureReply(
                handle,
                VCP_LAYOUT,
                ptr::null_mut(),
                &mut current,
                ptr::null_mut(),
            )
        };
        if ok != 0 && decode_e2((current & 0xFFFF) as u16).is_some() {
            score += 1;
        }
    }
    score
}

pub fn could_be_g95nc(hardware_id: Option<&str>) -> bool {
    match hardware_id {
        None => true,
        Some(id) => id.len() >= 3 && id[..3].eq_ignore_ascii_case("SAM"),
    }
}

pub fn choose_connection(candidates: &[(Option<&str>, usize)]) -> Option<usize> {
    let mut best: Option<usize> = None;
    let mut best_score: usize = 0;
    for (idx, &(hw_id, score)) in candidates.iter().enumerate() {
        if could_be_g95nc(hw_id) && score > best_score {
            best = Some(idx);
            best_score = score;
        }
    }
    best
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn picks_highest_scoring_samsung_and_ignores_other_brands() {
        let candidates = vec![
            (Some("DEL418F"), 3),
            (Some("SAM747C"), 2),
            (Some("SAM73D4"), 3),
        ];
        assert_eq!(choose_connection(&candidates), Some(2));
        assert_eq!(choose_connection(&[(Some("GSM5B09"), 3)]), None);
    }
}
