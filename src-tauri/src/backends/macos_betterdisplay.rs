use std::process::Command;
use std::time::Duration;

use crate::backends::MonitorTransport;
use crate::protocol::models::*;
use crate::protocol::status::PollingConfig;
use crate::protocol::writers::LayoutTiming;

pub struct BetterDisplayTransport {
    exe_path: String,
    cached_tag_id: Option<String>,
    last_error: Option<String>,
}

/// Places the CLI is commonly found. An app started from Finder or the Dock gets a minimal PATH
/// (`/usr/bin:/bin:/usr/sbin:/sbin`), so a bare `betterdisplaycli` would not be found even when
/// BetterDisplay's installer has put it in `/usr/local/bin`. The app binary itself also accepts
/// the same CLI commands.
const CLI_FALLBACKS: &[&str] = &[
    "/usr/local/bin/betterdisplaycli",
    "/opt/homebrew/bin/betterdisplaycli",
    "/Applications/BetterDisplay.app/Contents/MacOS/BetterDisplay",
];

/// Turns a configured CLI name into a runnable path. A value containing `/` is used as given;
/// a bare name is looked up on PATH first, then in the usual install locations.
fn resolve_cli_path(configured: &str) -> String {
    resolve_cli_path_with(configured, std::env::var_os("PATH"), CLI_FALLBACKS, |p| {
        std::path::Path::new(p).is_file()
    })
}

fn resolve_cli_path_with(
    configured: &str,
    path_var: Option<std::ffi::OsString>,
    fallbacks: &[&str],
    exists: impl Fn(&std::path::Path) -> bool,
) -> String {
    if configured.is_empty() || configured.contains('/') {
        return configured.to_string();
    }
    if let Some(path_var) = path_var {
        for dir in std::env::split_paths(&path_var) {
            let candidate = dir.join(configured);
            if exists(&candidate) {
                return candidate.to_string_lossy().into_owned();
            }
        }
    }
    if configured == "betterdisplaycli" {
        for fallback in fallbacks {
            if exists(std::path::Path::new(fallback)) {
                return fallback.to_string();
            }
        }
    }
    configured.to_string()
}

impl BetterDisplayTransport {
    pub fn new(exe_path: String) -> Self {
        Self {
            exe_path: resolve_cli_path(&exe_path),
            cached_tag_id: None,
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

    fn detect_tag_id(&mut self, force: bool) -> Option<String> {
        if !force {
            if let Some(tag) = &self.cached_tag_id {
                return Some(tag.clone());
            }
        }
        let output = self.run_cmd(&["get", "--identifiers"])?;
        for block in output.split("},{") {
            if !block.to_ascii_lowercase().contains("g95nc") {
                continue;
            }
            if let Some(pos) = block.find("\"tagID\"") {
                let tail = &block[pos + 7..];
                let digits: String = tail
                    .chars()
                    .skip_while(|c| !c.is_ascii_digit() && *c != '-')
                    .take_while(|c| c.is_ascii_digit() || *c == '-')
                    .collect();
                if digits.is_empty() {
                    continue;
                }
                let tag_arg = format!("--tagID={}", digits);
                if let Some(probe) = self.run_cmd(&["get", &tag_arg, "--feature=ddcAlt", "--vcp=0xE2"]) {
                    if parse_bd_vcp(&probe).is_some() {
                        self.cached_tag_id = Some(digits.clone());
                        return Some(digits);
                    }
                }
            }
        }
        None
    }
}

impl MonitorTransport for BetterDisplayTransport {
    fn transport_info(&self) -> TransportInfo {
        match &self.cached_tag_id {
            Some(tag) => TransportInfo {
                kind: TransportKind::BetterDisplayCli,
                detail: format!("BetterDisplay CLI (tag {})", tag),
                hardware_id: None,
                confirms_writes: false,
            },
            None => TransportInfo {
                kind: TransportKind::Disconnected,
                detail: "BetterDisplay CLI (not connected)".into(),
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
            max_attempts: 20,
            poll_delay_ms: 1000,
            zero_confirmations: 5,
        }
    }

    fn layout_timing(&self) -> LayoutTiming {
        LayoutTiming::cli_fixed()
    }

    fn read_vcp(&mut self, code: u8) -> Option<u16> {
        let tag = self.detect_tag_id(false)?;
        let tag_arg = format!("--tagID={}", tag);
        let vcp_arg = format!("--vcp=0x{:02X}", code);
        let out = self.run_cmd(&["get", &tag_arg, "--feature=ddcAlt", &vcp_arg])?;
        parse_bd_vcp(&out)
    }

    fn write_vcp(&mut self, code: u8, value: u16) -> bool {
        let Some(tag) = self.detect_tag_id(false) else {
            return false;
        };
        let tag_arg = format!("--tagID={}", tag);
        let vcp_arg = format!("--vcp=0x{:02X}", code);
        let val_arg = format!("--value=0x{:04X}", value);
        let ok = self
            .run_cmd(&["set", &tag_arg, "--feature=ddcAlt", &vcp_arg, &val_arg])
            .is_some();
        if ok {
            std::thread::sleep(Duration::from_millis(1500));
        }
        ok
    }

    fn rediscover(&mut self) {
        self.cached_tag_id = None;
        self.detect_tag_id(true);
    }

    fn last_error(&self) -> Option<String> {
        self.last_error.clone()
    }

    fn clear_error(&mut self) {
        self.last_error = None;
    }

    fn update_cli_paths(&mut self, _ddcutil: &str, betterdisplay: &str) {
        self.exe_path = resolve_cli_path(betterdisplay);
        self.cached_tag_id = None;
    }
}

fn parse_bd_vcp(output: &str) -> Option<u16> {
    let last_line = output.lines().rev().find(|l| !l.trim().is_empty())?;
    if let Some(pos) = last_line.find("0x") {
        let hex: String = last_line[pos + 2..]
            .chars()
            .take_while(|c| c.is_ascii_hexdigit())
            .collect();
        if let Ok(v) = u16::from_str_radix(&hex, 16) {
            return Some(v);
        }
    }
    last_line
        .split_whitespace()
        .rev()
        .find_map(|tok| tok.parse::<u16>().ok())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    const FALLBACKS: &[&str] = &["/usr/local/bin/betterdisplaycli", "/Applications/BD"];

    #[test]
    fn explicit_path_is_used_as_given() {
        let got = resolve_cli_path_with("/custom/bd", None, FALLBACKS, |_| false);
        assert_eq!(got, "/custom/bd");
    }

    #[test]
    fn bare_name_found_on_path() {
        let path = Some(std::ffi::OsString::from("/a:/b"));
        let got = resolve_cli_path_with("betterdisplaycli", path, FALLBACKS, |p| {
            p == Path::new("/b/betterdisplaycli")
        });
        assert_eq!(got, "/b/betterdisplaycli");
    }

    #[test]
    fn bare_name_falls_back_when_not_on_path() {
        // Finder-launched apps get a PATH without /usr/local/bin.
        let path = Some(std::ffi::OsString::from("/usr/bin:/bin"));
        let got = resolve_cli_path_with("betterdisplaycli", path, FALLBACKS, |p| {
            p == Path::new("/usr/local/bin/betterdisplaycli")
        });
        assert_eq!(got, "/usr/local/bin/betterdisplaycli");
    }

    #[test]
    fn app_binary_is_last_resort() {
        let got = resolve_cli_path_with("betterdisplaycli", None, FALLBACKS, |p| {
            p == Path::new("/Applications/BD")
        });
        assert_eq!(got, "/Applications/BD");
    }

    #[test]
    fn unknown_name_is_left_alone() {
        let got = resolve_cli_path_with("other", None, FALLBACKS, |_| true);
        assert_eq!(got, "other");
    }

    #[test]
    fn parses_decimal_and_hex_output() {
        assert_eq!(parse_bd_vcp("14597\n"), Some(14597));
        assert_eq!(parse_bd_vcp("value: 0x3905"), Some(0x3905));
    }
}
