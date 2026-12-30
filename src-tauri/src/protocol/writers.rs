use std::time::{Duration, Instant};

use crate::protocol::models::*;
use crate::protocol::status::{decode_e2, e3_positions, layout_from_e2, source_in_e3, E2Status};

const PBP_ON: u16 = 0x01;
const PBP_LEAVE_PIP: u16 = 0x02;
const PIP_INDEX: u8 = 7;

/// Safe, `Send` VCP read/write bus interface used by protocol writers.
pub trait VcpBus: Send {
    fn read_vcp(&mut self, code: u8) -> Option<u16>;
    fn write_vcp(&mut self, code: u8, value: u16) -> bool;
    fn last_error(&self) -> Option<String> {
        None
    }
}

#[derive(Debug, Clone, Copy)]
pub enum LayoutTiming {
    /// Poll E2 to confirm each stage (Windows native DXVA2 / NVAPI).
    Confirm {
        poll_ms: u64,
        switch_timeout_ms: u64,
        remember_timeout_ms: u64,
        remember_attempts: usize,
        write_retry_ms: u64,
        unreadable_timeout_ms: u64,
    },
    /// Fixed waits between stages, then polls E2 for the result (Linux ddcutil / macOS betterdisplaycli).
    Fixed {
        poll_ms: u64,
        switch_timeout_ms: u64,
        write_retry_ms: u64,
        after_remember_ms: u64,
        reread_delay_ms: u64,
        reread_attempts: usize,
    },
}

impl LayoutTiming {
    pub const fn windows_confirm() -> Self {
        Self::Confirm {
            poll_ms: 500,
            switch_timeout_ms: 12_000,
            remember_timeout_ms: 3_000,
            remember_attempts: 3,
            write_retry_ms: 8_000,
            unreadable_timeout_ms: 3_000,
        }
    }

    pub const fn cli_fixed() -> Self {
        Self::Fixed {
            poll_ms: 500,
            switch_timeout_ms: 12_000,
            write_retry_ms: 8_000,
            after_remember_ms: 1_000,
            reread_delay_ms: 500,
            reread_attempts: 2,
        }
    }
}

pub async fn set_layout<B: VcpBus + ?Sized, P: FnMut(&str)>(
    bus: &mut B,
    layout: Layout,
    timing: LayoutTiming,
    mut on_progress: P,
) -> Result<(), String> {
    if layout == Layout::Off {
        on_progress("Switching to Single Display…");
        send_e2(bus, timing, layout, Layout::Off.code()).await?;
        return confirm_e2(bus, timing, layout, |s| !s.on).await;
    }

    let target_index = layout
        .status_index()
        .ok_or_else(|| format!("{} has no status index", layout.label()))?;
    let is_target = |s: E2Status| s.on && s.layout_index == target_index;

    on_progress("Reading current monitor state…");
    let state = read_state(bus, timing).await;

    let Some(state) = state else {
        if matches!(timing, LayoutTiming::Fixed { .. }) {
            on_progress(&format!("Sending {}…", layout.label()));
            send_e2(bus, timing, layout, layout.code()).await?;
            return confirm_e2(bus, timing, layout, is_target).await;
        }
        return Err(format!(
            "Couldn't read the monitor's current layout, so {} wasn't sent. Try again in a moment.",
            layout.label()
        ));
    };

    if is_target(state) {
        return Ok(());
    }

    // Leaving PiP (whether currently on or off-but-remembered) requires 0x02 first.
    if state.layout_index == PIP_INDEX && layout != Layout::Pip {
        let LayoutTiming::Confirm {
            poll_ms,
            switch_timeout_ms,
            ..
        } = timing
        else {
            return Err(format!(
                "Leaving PiP automatically is only supported on Windows so far. Switch to {} from the monitor OSD.",
                layout.label()
            ));
        };

        if !state.on {
            on_progress("Waking PiP before leaving…");
            send_e2(bus, timing, layout, PBP_ON).await?;
            if !wait_for_e2(bus, poll_ms, switch_timeout_ms, |s| s.on).await {
                return Err(format_e2_fail(
                    &format!("The monitor didn't turn on to leave PiP for {}", layout.label()),
                    bus.read_vcp(VCP_LAYOUT),
                ));
            }
        }

        on_progress("Leaving PiP mode…");
        send_e2(bus, timing, layout, PBP_LEAVE_PIP).await?;
        if !wait_for_e2(bus, poll_ms, switch_timeout_ms, |s| {
            s.on && s.layout_index != PIP_INDEX
        })
        .await
        {
            return Err(format_e2_fail(
                &format!("The monitor didn't leave PiP to switch to {}", layout.label()),
                bus.read_vcp(VCP_LAYOUT),
            ));
        }

        if let Some(now) = bus.read_vcp(VCP_LAYOUT).and_then(decode_e2) {
            if is_target(now) {
                return Ok(());
            }
        }

        on_progress(&format!("Applying {}…", layout.label()));
        send_e2(bus, timing, layout, layout.code()).await?;
        return confirm_e2(bus, timing, layout, is_target).await;
    }

    if state.on {
        on_progress(&format!("Switching to {}…", layout.label()));
        send_e2(bus, timing, layout, layout.code()).await?;
        return confirm_e2(bus, timing, layout, is_target).await;
    }

    // Monitor is Off: write target layout so it remembers it, then send 0x01 to turn PBP on.
    match timing {
        LayoutTiming::Fixed {
            after_remember_ms, ..
        } => {
            on_progress(&format!("Remembering {}…", layout.label()));
            send_e2(bus, timing, layout, layout.code()).await?;
            tokio::time::sleep(Duration::from_millis(after_remember_ms)).await;
            on_progress("Turning PBP on…");
            send_e2(bus, timing, layout, PBP_ON).await?;
            confirm_e2(bus, timing, layout, is_target).await
        }
        LayoutTiming::Confirm {
            poll_ms,
            switch_timeout_ms,
            remember_timeout_ms,
            remember_attempts,
            ..
        } => {
            let remembers = |s: E2Status| !s.on && s.layout_index == target_index;
            let mut remembered = false;
            on_progress(&format!("Setting remembered layout to {}…", layout.label()));
            for _ in 0..remember_attempts {
                send_e2(bus, timing, layout, layout.code()).await?;
                if wait_for_e2(bus, poll_ms, remember_timeout_ms, |s| {
                    remembers(s) || is_target(s)
                })
                .await
                {
                    remembered = true;
                    break;
                }
            }

            let after_rem = bus.read_vcp(VCP_LAYOUT);
            if let Some(now) = after_rem.and_then(decode_e2) {
                if is_target(now) {
                    return Ok(());
                }
            }
            if !remembered {
                return Err(format_e2_fail(
                    &format!("The monitor didn't accept {} while off", layout.label()),
                    after_rem,
                ));
            }

            on_progress(&format!("Turning on {}…", layout.label()));
            send_e2(bus, timing, layout, PBP_ON).await?;
            if wait_for_e2(bus, poll_ms, switch_timeout_ms, is_target).await {
                return Ok(());
            }

            if let Some(after) = bus.read_vcp(VCP_LAYOUT).and_then(decode_e2) {
                if remembers(after) {
                    on_progress("Retrying PBP activation…");
                    send_e2(bus, timing, layout, PBP_ON).await?;
                    return confirm_e2(bus, timing, layout, is_target).await;
                }
            }

            Err(format_e2_fail(
                &format!("The monitor didn't switch to {}", layout.label()),
                bus.read_vcp(VCP_LAYOUT),
            ))
        }
    }
}

async fn read_state<B: VcpBus + ?Sized>(bus: &mut B, timing: LayoutTiming) -> Option<E2Status> {
    if let Some(s) = bus.read_vcp(VCP_LAYOUT).and_then(decode_e2) {
        return Some(s);
    }
    match timing {
        LayoutTiming::Confirm {
            poll_ms,
            unreadable_timeout_ms,
            ..
        } => {
            let start = Instant::now();
            while start.elapsed() < Duration::from_millis(unreadable_timeout_ms) {
                tokio::time::sleep(Duration::from_millis(poll_ms)).await;
                if let Some(s) = bus.read_vcp(VCP_LAYOUT).and_then(decode_e2) {
                    return Some(s);
                }
            }
            None
        }
        LayoutTiming::Fixed {
            reread_delay_ms,
            reread_attempts,
            ..
        } => {
            for _ in 0..reread_attempts {
                tokio::time::sleep(Duration::from_millis(reread_delay_ms)).await;
                if let Some(s) = bus.read_vcp(VCP_LAYOUT).and_then(decode_e2) {
                    return Some(s);
                }
            }
            None
        }
    }
}

async fn send_e2<B: VcpBus + ?Sized>(
    bus: &mut B,
    timing: LayoutTiming,
    layout: Layout,
    code: u16,
) -> Result<(), String> {
    if bus.write_vcp(VCP_LAYOUT, code) {
        return Ok(());
    }
    let (LayoutTiming::Confirm {
        poll_ms,
        write_retry_ms,
        ..
    }
    | LayoutTiming::Fixed {
        poll_ms,
        write_retry_ms,
        ..
    }) = timing;

    let start = Instant::now();
    while start.elapsed() < Duration::from_millis(write_retry_ms) {
        tokio::time::sleep(Duration::from_millis(poll_ms)).await;
        if bus.write_vcp(VCP_LAYOUT, code) {
            return Ok(());
        }
    }

    if matches!(timing, LayoutTiming::Fixed { .. }) {
        if let Some(detail) = bus.last_error() {
            return Err(format!(
                "Failed writing layout command for {}: {}",
                layout.label(),
                detail
            ));
        }
    }
    Err(format!(
        "The monitor stopped answering while switching to {}.",
        layout.label()
    ))
}

async fn confirm_e2<B: VcpBus + ?Sized, Pred: Fn(E2Status) -> bool>(
    bus: &mut B,
    timing: LayoutTiming,
    layout: Layout,
    done: Pred,
) -> Result<(), String> {
    let (LayoutTiming::Confirm {
        poll_ms,
        switch_timeout_ms,
        ..
    }
    | LayoutTiming::Fixed {
        poll_ms,
        switch_timeout_ms,
        ..
    }) = timing;
    if wait_for_e2(bus, poll_ms, switch_timeout_ms, &done).await {
        return Ok(());
    }
    let last = bus.read_vcp(VCP_LAYOUT);
    if matches!(timing, LayoutTiming::Fixed { .. }) {
        // The CLI can lose reads on a layout that did switch, so only a readable mismatch is a failure.
        match last.and_then(decode_e2) {
            Some(s) if !done(s) => {}
            _ => return Ok(()),
        }
    }
    Err(format_e2_fail(
        &format!("The monitor didn't switch to {}", layout.label()),
        last,
    ))
}

async fn wait_for_e2<B: VcpBus + ?Sized, Pred: Fn(E2Status) -> bool>(
    bus: &mut B,
    poll_ms: u64,
    timeout_ms: u64,
    done: Pred,
) -> bool {
    let start = Instant::now();
    let mut hits = 0usize;
    while start.elapsed() < Duration::from_millis(timeout_ms) {
        tokio::time::sleep(Duration::from_millis(poll_ms)).await;
        if let Some(s) = bus.read_vcp(VCP_LAYOUT).and_then(decode_e2) {
            if done(s) {
                hits += 1;
                if hits >= 2 {
                    return true;
                }
                continue;
            }
        }
        hits = 0;
    }
    false
}

fn format_e2_fail(message: &str, last_e2: Option<u16>) -> String {
    let detail = match last_e2 {
        None => "no answer".to_string(),
        Some(v) if decode_e2(v).is_none() => format!("unreadable value (0x{:04X})", v),
        Some(v) => layout_from_e2(v).label().to_string(),
    };
    format!("{} — monitor reports: {}.", message, detail)
}

pub async fn set_pane_source<B: VcpBus + ?Sized>(
    bus: &mut B,
    channel: PaneChannel,
    source: SourceCode,
    confirms_writes: bool,
) -> Result<(), String> {
    let value = ((channel.channel_index() as u16) << 8) | (source.e3_code() as u16);

    if !confirms_writes {
        if bus.write_vcp(VCP_PANE_SOURCES, value) {
            return Ok(());
        }
        return Err(format!(
            "Failed to switch pane {} to {}.",
            channel.channel_index() + 1,
            source.label()
        ));
    }

    let mut current_layout = bus
        .read_vcp(VCP_LAYOUT)
        .and_then(|v| decode_e2(v).map(|_| layout_from_e2(v)));
    if current_layout.is_none() {
        let start = Instant::now();
        while start.elapsed() < Duration::from_millis(3_000) {
            tokio::time::sleep(Duration::from_millis(500)).await;
            if let Some(v) = bus.read_vcp(VCP_LAYOUT) {
                if decode_e2(v).is_some() {
                    current_layout = Some(layout_from_e2(v));
                    break;
                }
            }
        }
    }

    if !bus.write_vcp(VCP_PANE_SOURCES, value) {
        let start = Instant::now();
        let mut ok = false;
        while start.elapsed() < Duration::from_millis(3_000) {
            tokio::time::sleep(Duration::from_millis(500)).await;
            if bus.write_vcp(VCP_PANE_SOURCES, value) {
                ok = true;
                break;
            }
        }
        if !ok {
            return Err(format!(
                "The monitor stopped answering while switching pane {} to {}.",
                channel.channel_index() + 1,
                source.label()
            ));
        }
    }

    let field = current_layout.and_then(|l| {
        e3_positions(l)
            .iter()
            .find(|&&(ch, _)| ch == channel)
            .map(|&(_, f)| f)
    });

    let Some(field) = field else {
        tokio::time::sleep(Duration::from_millis(4_000)).await;
        return Ok(());
    };

    let start = Instant::now();
    let mut hits = 0usize;
    while start.elapsed() < Duration::from_millis(8_000) {
        tokio::time::sleep(Duration::from_millis(500)).await;
        if let Some(e3) = bus.read_vcp(VCP_PANE_SOURCES) {
            if source_in_e3(e3, field) == Some(source) {
                hits += 1;
                if hits >= 2 {
                    return Ok(());
                }
                continue;
            }
        }
        hits = 0;
    }

    Err(format!(
        "The monitor didn't confirm pane {} switching to {}.",
        channel.channel_index() + 1,
        source.label()
    ))
}

/// Exchanges panes 1 and 2 (main and inset in PiP). The monitor can stop answering for
/// several seconds afterwards, so the wait is on E3 changing, not on a fixed delay.
pub async fn swap_panes<B: VcpBus + ?Sized>(bus: &mut B) -> Result<(), String> {
    let before = bus.read_vcp(VCP_PANE_SOURCES);
    if !bus.write_vcp(VCP_PANE_SOURCES, E3_SWAP_PANES) {
        return Err("The monitor didn't accept the pane swap.".into());
    }
    let start = Instant::now();
    let mut hits = 0usize;
    while start.elapsed() < Duration::from_millis(10_000) {
        tokio::time::sleep(Duration::from_millis(500)).await;
        match bus.read_vcp(VCP_PANE_SOURCES) {
            Some(now) if Some(now) != before => {
                hits += 1;
                if hits >= 2 {
                    return Ok(());
                }
            }
            _ => hits = 0,
        }
    }
    Ok(())
}

pub async fn set_audio_source<B: VcpBus + ?Sized>(
    bus: &mut B,
    audio_code: u8,
) -> Result<(), String> {
    for _ in 0..3 {
        if !bus.write_vcp(VCP_AUDIO_SOURCE, audio_code as u16) {
            return Err("Monitor rejected audio source write.".into());
        }
        let mut prev = (bus.read_vcp(VCP_AUDIO_SOURCE).unwrap_or(0) & 0xFF) as u8;
        let settled = {
            let mut val = prev;
            for _ in 0..2 {
                tokio::time::sleep(Duration::from_millis(500)).await;
                let cur = (bus.read_vcp(VCP_AUDIO_SOURCE).unwrap_or(0) & 0xFF) as u8;
                if cur == prev {
                    val = cur;
                    break;
                }
                prev = cur;
                val = cur;
            }
            val
        };
        if settled == audio_code {
            return Ok(());
        }
    }
    Err(format!(
        "Monitor did not confirm audio pane {} after 3 attempts.",
        audio_code + 1
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    struct MockBus {
        e2: u16,
        writes: Vec<(u8, u16)>,
    }

    impl VcpBus for MockBus {
        fn read_vcp(&mut self, code: u8) -> Option<u16> {
            match code {
                VCP_LAYOUT => Some(self.e2),
                _ => None,
            }
        }

        fn write_vcp(&mut self, code: u8, value: u16) -> bool {
            self.writes.push((code, value));
            if code == VCP_LAYOUT {
                match value {
                    0x04 => self.e2 = 0x3902,
                    0x01 => self.e2 |= 0x01,
                    0x02 => self.e2 = 0x3901,
                    0x06 => self.e2 = 0x3907,
                    _ => {}
                }
            }
            true
        }
    }

    #[tokio::test]
    async fn off_to_pbp_writes_remember_then_on() {
        let mut bus = MockBus {
            e2: 0x3900,
            writes: Vec::new(),
        };
        let timing = LayoutTiming::Confirm {
            poll_ms: 1,
            switch_timeout_ms: 100,
            remember_timeout_ms: 50,
            remember_attempts: 2,
            write_retry_ms: 20,
            unreadable_timeout_ms: 20,
        };

        set_layout(&mut bus, Layout::Pbp2LargeLeft, timing, |_| {})
            .await
            .unwrap();

        assert_eq!(bus.writes, vec![(VCP_LAYOUT, 0x04), (VCP_LAYOUT, 0x01)]);
        assert_eq!(bus.e2, 0x3903);
    }

    #[tokio::test]
    async fn pip_to_pbp_sends_leave_pip_then_target() {
        let mut bus = MockBus {
            e2: 0x390F,
            writes: Vec::new(),
        };
        let timing = LayoutTiming::Confirm {
            poll_ms: 1,
            switch_timeout_ms: 100,
            remember_timeout_ms: 50,
            remember_attempts: 2,
            write_retry_ms: 20,
            unreadable_timeout_ms: 20,
        };

        set_layout(&mut bus, Layout::Pbp3Equal, timing, |_| {})
            .await
            .unwrap();

        assert_eq!(bus.writes, vec![(VCP_LAYOUT, 0x02), (VCP_LAYOUT, 0x06)]);
        assert_eq!(bus.e2, 0x3907);
    }

    /// Reports `before` for `stale_reads` reads after an accepted write, then `after`.
    struct SettlingBus {
        before: Option<u16>,
        after: Option<u16>,
        stale_reads: usize,
        failing_writes: usize,
        accepted: Vec<u16>,
    }

    impl VcpBus for SettlingBus {
        fn read_vcp(&mut self, _code: u8) -> Option<u16> {
            if self.accepted.is_empty() {
                return self.before;
            }
            if self.stale_reads > 0 {
                self.stale_reads -= 1;
                return self.before;
            }
            self.after
        }

        fn write_vcp(&mut self, _code: u8, value: u16) -> bool {
            if self.failing_writes > 0 {
                self.failing_writes -= 1;
                return false;
            }
            self.accepted.push(value);
            true
        }

        fn last_error(&self) -> Option<String> {
            Some("cli said no".into())
        }
    }

    const FAST_CLI: LayoutTiming = LayoutTiming::Fixed {
        poll_ms: 1,
        switch_timeout_ms: 200,
        write_retry_ms: 200,
        after_remember_ms: 1,
        reread_delay_ms: 1,
        reread_attempts: 2,
    };

    fn settling(before: Option<u16>, after: Option<u16>) -> SettlingBus {
        SettlingBus {
            before,
            after,
            stale_reads: 3,
            failing_writes: 0,
            accepted: Vec::new(),
        }
    }

    #[tokio::test]
    async fn cli_waits_until_the_new_layout_is_reported() {
        for (before, layout, after) in [
            (0x3907, Layout::Pbp2LargeLeft, 0x3903),
            (0x3900, Layout::Pbp2LargeLeft, 0x3903),
            (0x3903, Layout::Off, 0x3902),
        ] {
            let mut bus = settling(Some(before), Some(after));
            set_layout(&mut bus, layout, FAST_CLI, |_| {}).await.unwrap();
            assert_eq!(bus.stale_reads, 0);
            assert_eq!(bus.read_vcp(VCP_LAYOUT), Some(after));
        }
    }

    #[tokio::test]
    async fn cli_retries_a_failed_layout_write() {
        let mut bus = settling(Some(0x3907), Some(0x3903));
        bus.failing_writes = 2;
        set_layout(&mut bus, Layout::Pbp2LargeLeft, FAST_CLI, |_| {})
            .await
            .unwrap();
        assert_eq!(bus.accepted, vec![0x04]);
    }

    #[tokio::test]
    async fn cli_write_failure_includes_the_tool_error() {
        let mut bus = settling(Some(0x3907), None);
        bus.failing_writes = usize::MAX;
        let err = set_layout(&mut bus, Layout::Pbp2LargeLeft, FAST_CLI, |_| {})
            .await
            .unwrap_err();
        assert!(err.contains("cli said no"), "{err}");
    }

    #[tokio::test]
    async fn cli_reports_a_layout_that_never_changed_but_allows_lost_reads() {
        let mut stuck = settling(Some(0x3907), Some(0x3907));
        assert!(set_layout(&mut stuck, Layout::Pbp2LargeLeft, FAST_CLI, |_| {})
            .await
            .is_err());

        let mut unreadable = settling(None, None);
        set_layout(&mut unreadable, Layout::Pbp2LargeLeft, FAST_CLI, |_| {})
            .await
            .unwrap();
    }
}
