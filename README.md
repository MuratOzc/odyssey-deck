# Odyssey Deck

A fast, lightweight, cross-platform **Tauri v2 (Rust + React/TypeScript)** control deck for the **Samsung Odyssey Neo G9 57" (G95NC)** over DDC/CI.

## Highlights

- **Taskbar Flyout + Full Companion Deck**: Click the tray icon for an instant floating popover (presets, interactive 32:9 monitor preview, brightness slider, Core Lighting toggle) or expand into the full companion window.
- **Interactive 32:9 Monitor Canvas**: Click any pane directly to swap its input or route audio (`VCP 0xE8`), with a live rear Core Lighting ambient halo.
- **Device Aliases & Icons**: Name your DisplayPort and HDMI 1–3 inputs after the actual devices plugged into them (e.g. *Gaming PC*, *MacBook Pro*, *PS5*).
- **Rich Presets & Global Hotkeys**: Combine layout, per-pane inputs, audio pane, brightness, and Core Lighting into one-click presets bound to system-wide keyboard shortcuts.
- **Native Windows DXVA2 + NVIDIA NVAPI Fallback**: Automatically talks raw DDC/CI over an off-desktop HDMI cable via `nvapi64.dll` when DisplayPort 2.1 @ 240 Hz stops answering DXVA2.
- **Cross-Platform**: Native DXVA2/NVAPI on Windows, `ddcutil` on Linux, and `betterdisplaycli` on macOS.
- **Read-Only DDC/CI Protocol Lab**: Inspect live `E2`/`E3`/`E8`/`10`/`F8–FA` and undecoded Samsung vendor registers (`0xE0–0xFE`).

## Requirements

- Samsung Odyssey Neo G9 57" (`G95NC`) on firmware **`1009.2`** or newer.
- **Windows**: No external tools needed (native `dxva2.dll` + optional `nvapi64.dll`).
- **Linux**: `ddcutil` installed on `PATH`.
- **macOS**: `betterdisplaycli` installed on `PATH`.

## Development

```bash
npm install
npm run tauri dev
```

### Tests & Production Build

```bash
# Rust unit tests (protocol, writers, DXVA2 selection, NVAPI 64-bit ABI layout)
cd src-tauri && cargo test

# Live read-only probe against a connected G95NC
cd src-tauri && cargo test live_hardware_probe -- --ignored --nocapture

# Frontend typecheck & bundle
npm run build

# Full native installer build
npm run tauri build
```
