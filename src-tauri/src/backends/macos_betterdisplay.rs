use std::process::Command;
use std::time::{Duration, Instant};

use crate::backends::MonitorTransport;
use crate::protocol::models::*;
use crate::protocol::status::PollingConfig;
use crate::protocol::writers::LayoutTiming;

/// Runs the CLI. A trait so tests can stand in for BetterDisplay.
pub trait CliRunner: Send {
    /// Returns `(succeeded, stdout, stderr)`, or an error if the program couldn't be started.
    fn run(&mut self, exe: &str, args: &[&str]) -> std::io::Result<(bool, String, String)>;
}

pub struct SystemRunner;

impl CliRunner for SystemRunner {
    fn run(&mut self, exe: &str, args: &[&str]) -> std::io::Result<(bool, String, String)> {
        let out = Command::new(exe).args(args).output()?;
        Ok((
            out.status.success(),
            String::from_utf8_lossy(&out.stdout).to_string(),
            String::from_utf8_lossy(&out.stderr).to_string(),
        ))
    }
}

pub struct BetterDisplayTransport<R: CliRunner = SystemRunner> {
    runner: R,
    exe_path: String,
    cached_tag_id: Option<String>,
    last_error: Option<String>,
    write_settle: Duration,
    min_gap: Duration,
    last_cmd: Option<Instant>,
    /// The previous read's code and value, for spotting late replies.
    last_reply: Option<(u8, u16)>,
}

/// Commands sent closer together than this sometimes get the previous command's reply: an E3
/// read 10 ms after an E2 read returned E2's value, and a run of setting reads came back shifted
/// by one code. DDC/CI asks for 40-50 ms between commands.
const MIN_COMMAND_GAP: Duration = Duration::from_millis(50);

/// Wait after a settings write (brightness, colour, lighting…). Layout and input writes keep
/// the full `write_settle`, because the monitor needs time to switch.
const SETTING_SETTLE: Duration = Duration::from_millis(100);

/// Needed because apps started from Finder or the Dock get a PATH without these folders.
const CLI_FALLBACKS: &[&str] = &[
    "/usr/local/bin/betterdisplaycli",
    "/opt/homebrew/bin/betterdisplaycli",
    "/Applications/BetterDisplay.app/Contents/MacOS/BetterDisplay",
];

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
        let mut t =
            Self::with_runner(resolve_cli_path(&exe_path), SystemRunner, Duration::from_millis(1500));
        t.min_gap = MIN_COMMAND_GAP;
        t
    }
}

impl<R: CliRunner> BetterDisplayTransport<R> {
    fn with_runner(exe_path: String, runner: R, write_settle: Duration) -> Self {
        Self {
            runner,
            exe_path,
            cached_tag_id: None,
            last_error: None,
            write_settle,
            min_gap: Duration::ZERO,
            last_cmd: None,
            last_reply: None,
        }
    }

    fn run_cmd(&mut self, args: &[&str]) -> Option<String> {
        if let Some(last) = self.last_cmd {
            let since = last.elapsed();
            if since < self.min_gap {
                std::thread::sleep(self.min_gap - since);
            }
        }
        let result = self.runner.run(&self.exe_path, args);
        self.last_cmd = Some(Instant::now());
        match result {
            Ok((true, stdout, _)) => Some(stdout),
            Ok((false, _, stderr)) => {
                let err = stderr.trim().to_string();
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

    /// Runs `op --tagID=<monitor> rest…` against the G95NC.
    ///
    /// BetterDisplay's tagID is not stable: on macOS a PBP/PiP layout change re-enumerates the
    /// display, and it comes back under a new tag (seen alternating 220 ↔ 106 between 2-way and
    /// Single). A command sent to the old tag fails with "No display matched the selectors". So when
    /// a command fails on a cached tag, look the monitor up again and, if its tag changed, retry
    /// once. A command that fails on the old tag never reached the monitor, so retrying a write
    /// can't apply it twice.
    fn run_on_monitor(&mut self, op: &str, rest: &[&str]) -> Option<String> {
        let had_cached = self.cached_tag_id.is_some();
        let tag = self.detect_tag_id(false)?;
        if let Some(out) = self.run_with_tag(op, &tag, rest) {
            return Some(out);
        }
        if !had_cached {
            // The tag was just found, so the failure isn't a stale tag.
            return None;
        }
        match self.detect_tag_id(true) {
            Some(new_tag) if new_tag != tag => self.run_with_tag(op, &new_tag, rest),
            _ => None,
        }
    }

    fn read_once(&mut self, code: u8) -> Option<u16> {
        let vcp_arg = format!("--vcp=0x{:02X}", code);
        let out = self.run_on_monitor("get", &["--feature=ddcAlt", &vcp_arg])?;
        let value = parse_bd_vcp(&out);
        if value.is_none() {
            self.last_reply = None;
        }
        value
    }

    fn run_with_tag(&mut self, op: &str, tag: &str, rest: &[&str]) -> Option<String> {
        let tag_arg = format!("--tagID={}", tag);
        let mut args = vec![op, tag_arg.as_str()];
        args.extend_from_slice(rest);
        self.run_cmd(&args)
    }

    fn detect_tag_id(&mut self, force: bool) -> Option<String> {
        if !force {
            if let Some(tag) = &self.cached_tag_id {
                return Some(tag.clone());
            }
        }
        // Forget the old tag first, so a failed lookup shows as disconnected instead of
        // continuing to use a tag that may belong to nothing.
        self.cached_tag_id = None;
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

impl<R: CliRunner> MonitorTransport for BetterDisplayTransport<R> {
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
            // CLI reads take ~0.1 s and are reliable once spaced out, so poll like the other
            // backends, with more attempts to keep a similar overall timeout.
            max_attempts: 40,
            poll_delay_ms: 300,
            zero_confirmations: 2,
        }
    }

    fn layout_timing(&self) -> LayoutTiming {
        LayoutTiming::cli_fixed()
    }

    fn read_vcp(&mut self, code: u8) -> Option<u16> {
        let mut value = self.read_once(code)?;
        // Through BetterDisplay a reply sometimes arrives one command late, so a read returns the
        // previous code's value (an E3 read returning E2's 0x39xx, about one in five reads after
        // E2, at any spacing). If the value matches the previous reply for another code, read
        // again: the second read gets this code's own reply. Values that are really equal just
        // cost one extra read.
        if let Some((prev_code, prev_value)) = self.last_reply {
            if prev_code != code && prev_value == value {
                value = self.read_once(code)?;
            }
        }
        self.last_reply = Some((code, value));
        Some(value)
    }

    fn write_vcp(&mut self, code: u8, value: u16) -> bool {
        self.last_reply = None;
        let vcp_arg = format!("--vcp=0x{:02X}", code);
        let val_arg = format!("--value=0x{:04X}", value);
        let ok = self
            .run_on_monitor("set", &["--feature=ddcAlt", &vcp_arg, &val_arg])
            .is_some();
        if ok {
            let switches = matches!(code, VCP_LAYOUT | VCP_PANE_SOURCES | VCP_MAIN_INPUT);
            let settle = if switches {
                self.write_settle
            } else {
                self.write_settle.min(SETTING_SETTLE)
            };
            std::thread::sleep(settle);
        }
        ok
    }

    fn rediscover(&mut self) {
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

    /// Mimics BetterDisplay: the monitor answers only on its current tag.
    struct FakeBd {
        tag: Option<&'static str>,
        e2: u16,
        identifier_calls: usize,
        writes: Vec<String>,
        unsupported: Option<&'static str>,
        /// Returned once instead of the real value, like a late reply.
        stale: Option<u16>,
        e3: u16,
    }

    impl CliRunner for FakeBd {
        fn run(&mut self, _exe: &str, args: &[&str]) -> std::io::Result<(bool, String, String)> {
            if args == ["get", "--identifiers"] {
                self.identifier_calls += 1;
                let mut out = String::new();
                if let Some(tag) = self.tag {
                    out.push_str(&format!(
                        "{{\n  \"name\" : \"Odyssey G95NC\",\n  \"tagID\" : \"{tag}\"\n}},"
                    ));
                }
                out.push_str("{\n  \"name\" : \"Default Group\",\n  \"tagID\" : \"-1001\"\n}");
                return Ok((true, out, String::new()));
            }
            let on_monitor = self
                .tag
                .is_some_and(|t| args.get(1) == Some(&format!("--tagID={t}").as_str()));
            if !on_monitor || self.unsupported.is_some_and(|v| args.contains(&v)) {
                return Ok((false, "Failed.\n".into(), String::new()));
            }
            if args[0] == "set" {
                self.writes.push(args[2..].join(" "));
                return Ok((true, String::new(), String::new()));
            }
            if let Some(v) = self.stale.take() {
                return Ok((true, format!("{v}\n"), String::new()));
            }
            let value = if args.contains(&"--vcp=0xE3") { self.e3 } else { self.e2 };
            Ok((true, format!("{value}\n"), String::new()))
        }
    }

    fn transport(tag: Option<&'static str>) -> BetterDisplayTransport<FakeBd> {
        let fake = FakeBd {
            tag,
            e2: 0x3905,
            identifier_calls: 0,
            writes: Vec::new(),
            unsupported: None,
            stale: None,
            e3: 0x0100,
        };
        BetterDisplayTransport::with_runner("bd".into(), fake, Duration::ZERO)
    }

    #[test]
    fn read_follows_the_monitor_to_its_new_tag() {
        let mut t = transport(Some("220"));
        assert_eq!(t.read_vcp(0xE2), Some(0x3905));
        assert_eq!(t.cached_tag_id.as_deref(), Some("220"));

        // A layout change re-enumerates the display under a new tag.
        t.runner.tag = Some("106");
        t.runner.e2 = 0x3904;
        assert_eq!(t.read_vcp(0xE2), Some(0x3904));
        assert_eq!(t.cached_tag_id.as_deref(), Some("106"));
    }

    #[test]
    fn write_is_sent_once_after_the_tag_changes() {
        let mut t = transport(Some("220"));
        assert!(t.read_vcp(0xE2).is_some());
        t.runner.tag = Some("106");
        assert!(t.write_vcp(0xE2, 0x0003));
        assert_eq!(t.runner.writes, vec!["--feature=ddcAlt --vcp=0xE2 --value=0x0003"]);
    }

    #[test]
    fn failure_on_an_unchanged_tag_is_not_retried() {
        let mut t = transport(Some("220"));
        assert!(t.read_vcp(0xE2).is_some());
        let calls = t.runner.identifier_calls;
        // The tag is still valid, but this code doesn't answer: one lookup, no second try.
        t.runner.unsupported = Some("--vcp=0x10");
        assert_eq!(t.read_vcp(0x10), None);
        assert_eq!(t.runner.identifier_calls, calls + 1);
        assert_eq!(t.cached_tag_id.as_deref(), Some("220"));
    }

    #[test]
    fn late_reply_is_read_again() {
        let mut t = transport(Some("220"));
        assert_eq!(t.read_vcp(0xE2), Some(0x3905));
        t.runner.stale = Some(0x3905);
        assert_eq!(t.read_vcp(0xE3), Some(0x0100));
    }

    #[test]
    fn equal_values_for_different_codes_are_kept() {
        let mut t = transport(Some("220"));
        t.runner.e3 = 0x3905;
        assert_eq!(t.read_vcp(0xE2), Some(0x3905));
        assert_eq!(t.read_vcp(0xE3), Some(0x3905));
    }

    #[test]
    fn commands_are_spaced_out() {
        let mut t = transport(Some("220"));
        t.min_gap = Duration::from_millis(30);
        let start = Instant::now();
        // Lookup (identifiers + probe) plus two reads: three gaps.
        assert!(t.read_vcp(0xE2).is_some());
        assert!(t.read_vcp(0xE3).is_some());
        assert!(start.elapsed() >= Duration::from_millis(90));
    }

    #[test]
    fn monitor_gone_shows_disconnected() {
        let mut t = transport(Some("220"));
        assert!(t.read_vcp(0xE2).is_some());
        t.runner.tag = None;
        assert_eq!(t.read_vcp(0xE2), None);
        assert!(t.cached_tag_id.is_none());
        assert!(matches!(t.transport_info().kind, TransportKind::Disconnected));
    }
}
