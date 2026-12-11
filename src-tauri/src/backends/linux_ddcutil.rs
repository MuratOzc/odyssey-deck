use std::process::Command;

use crate::backends::MonitorTransport;
use crate::protocol::models::*;
use crate::protocol::status::PollingConfig;
use crate::protocol::writers::LayoutTiming;

pub struct DdcutilTransport {
    exe_path: String,
    cached_bus: Option<String>,
    last_error: Option<String>,
}

impl DdcutilTransport {
    pub fn new(exe_path: String) -> Self {
        Self {
            exe_path,
            cached_bus: None,
            last_error: None,
        }
    }

    fn run_cmd(&mut self, args: &[&str]) -> Option<String> {
        match Command::new(&self.exe_path).args(args).output() {
            Ok(out) if out.status.success() => Some(String::from_utf8_lossy(&out.stdout).to_string()),
            Ok(out) => {
                let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
                if !err.is_empty() {
                    self.last_error = Some(err);
                }
                None
            }
            Err(e) => {
                self.last_error = Some(format!("Failed to run {}: {}", self.exe_path, e));
                None
            }
        }
    }

    fn detect_bus(&mut self, force: bool) -> Option<String> {
        if !force {
            if let Some(bus) = &self.cached_bus {
                return Some(bus.clone());
            }
        }
        let output = self.run_cmd(&["detect"])?;
        let mut current_bus: Option<String> = None;
        for line in output.lines() {
            if line.to_ascii_lowercase().contains("i2c bus:") {
                if let Some(idx) = line.find("/dev/i2c-") {
                    let digits: String = line[idx + 9..]
                        .chars()
                        .take_while(|c| c.is_ascii_digit())
                        .collect();
                    if !digits.is_empty() {
                        current_bus = Some(digits);
                    }
                }
            }
            let lower = line.to_ascii_lowercase();
            if lower.contains("model:")
                && (lower.contains("g95nc") || lower.contains("odyssey") || lower.contains("g9"))
            {
                self.cached_bus = current_bus.clone();
                return current_bus;
            }
        }
        self.cached_bus = current_bus.clone();
        current_bus
    }
}

impl MonitorTransport for DdcutilTransport {
    fn transport_info(&self) -> TransportInfo {
        match &self.cached_bus {
            Some(bus) => TransportInfo {
                kind: TransportKind::Ddcutil,
                detail: format!("ddcutil (/dev/i2c-{})", bus),
                hardware_id: None,
                confirms_writes: false,
            },
            None => TransportInfo {
                kind: TransportKind::Disconnected,
                detail: "ddcutil (not connected)".into(),
                hardware_id: None,
                confirms_writes: false,
            },
        }
    }

    fn confirms_writes(&self) -> bool {
        false
    }

    fn polling_config(&self) -> PollingConfig {
        PollingConfig {
            max_attempts: 10,
            poll_delay_ms: 500,
            zero_confirmations: 2,
        }
    }

    fn layout_timing(&self) -> LayoutTiming {
        LayoutTiming::cli_fixed()
    }

    fn read_vcp(&mut self, code: u8) -> Option<u16> {
        let bus = self.detect_bus(false);
        let hex = format!("0x{:02X}", code);
        let mut args = vec!["getvcp", &hex, "--terse"];
        let bus_owned;
        if let Some(b) = &bus {
            bus_owned = b.clone();
            args.push("--bus");
            args.push(&bus_owned);
        }
        let out = self.run_cmd(&args)?;
        parse_ddcutil_vcp(&out)
    }

    fn write_vcp(&mut self, code: u8, value: u16) -> bool {
        let bus = self.detect_bus(false);
        let hex_code = format!("0x{:02X}", code);
        let hex_val = format!("0x{:04X}", value);
        let mut args = vec!["setvcp", &hex_code, &hex_val];
        let bus_owned;
        if let Some(b) = &bus {
            bus_owned = b.clone();
            args.push("--bus");
            args.push(&bus_owned);
        }
        self.run_cmd(&args).is_some()
    }

    fn rediscover(&mut self) {
        self.cached_bus = None;
        self.detect_bus(true);
    }

    fn last_error(&self) -> Option<String> {
        self.last_error.clone()
    }

    fn clear_error(&mut self) {
        self.last_error = None;
    }

    fn update_cli_paths(&mut self, ddcutil: &str, _betterdisplay: &str) {
        self.exe_path = ddcutil.to_string();
        self.cached_bus = None;
    }
}

pub fn parse_ddcutil_vcp(output: &str) -> Option<u16> {
    let tokens: Vec<&str> = output.split_whitespace().collect();
    if let Some(idx) = tokens.iter().position(|t| t.eq_ignore_ascii_case("CNC")) {
        if tokens.len() > idx + 4 {
            let sh = parse_hex_byte(tokens[idx + 3]).unwrap_or(0) as u16;
            let sl = parse_hex_byte(tokens[idx + 4]).unwrap_or(0) as u16;
            return Some((sh << 8) | sl);
        }
    }
    if let Some(idx) = tokens.iter().position(|t| t.eq_ignore_ascii_case("SNC")) {
        if tokens.len() > idx + 1 {
            let sl = parse_hex_byte(tokens[tokens.len() - 1])? as u16;
            let sh = if tokens.len() > idx + 2 {
                parse_hex_byte(tokens[idx + 1]).unwrap_or(0) as u16
            } else {
                0
            };
            return Some((sh << 8) | sl);
        }
    }
    if let Some(idx) = tokens.iter().position(|t| t.eq_ignore_ascii_case("C")) {
        if tokens.len() > idx + 1 {
            return tokens[idx + 1].parse::<u16>().ok();
        }
    }
    tokens.last().and_then(|t| t.parse::<u16>().ok())
}

fn parse_hex_byte(s: &str) -> Option<u8> {
    let clean = s
        .trim_start_matches("0x")
        .trim_start_matches("0X")
        .trim_start_matches('x');
    u8::from_str_radix(clean, 16).ok()
}
