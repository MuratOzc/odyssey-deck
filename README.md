<h1 align="center">Odyssey Deck</h1>

<p align="center">
  A small, fast control deck for the <b>Samsung Odyssey Neo G9 57" (G95NC)</b>.<br>
  Switch PBP/PiP layouts, route inputs and audio, and change picture, game and lighting settings — from a tray flyout, a hotkey, or one click on a preset.
</p>

<p align="center">
  <img src="docs/screenshots/main-dark.png" alt="Odyssey Deck main window, dark theme, showing a 21:9 + 11:9 split and the preset list" width="560">
</p>

The G95NC can show up to three inputs side by side, but changing the layout means digging through
the on-screen menu with the joystick under the panel. Odyssey Deck sends the same commands over
DDC/CI, the control channel that already runs through your video cable, so the whole menu trip
becomes one click.

It is an unofficial, community-built tool and is not affiliated with or endorsed by Samsung.

## What it does

- **All nine layouts.** Single, three 2-way splits, four 3-way splits and PiP. The app knows how
  to get from any state to any other, including the cases the monitor ignores when asked directly
  (switching from off, or out of PiP).
- **Click a pane to change its input.** The window is a 32:9 picture of your screen. Click a pane
  to pick DisplayPort or HDMI 1–3 for it; click its speaker to send that pane's audio to the
  monitor's output.
- **Your devices, by name.** Label each port once ("Gaming PC", "MacBook", "PS5") and every pane,
  preset and menu uses those names.
- **Swap panes and place the PiP inset.** One button swaps the two panes of a split, or the main
  picture and the inset in PiP. The inset can be small or large and sit in any corner.
- **Picture settings.** Picture mode, brightness, contrast, sharpness, colour tone, Eye Saver,
  red/green/blue gain and screen size, each showing the same number as the monitor's own menu.
- **Game settings.** Adaptive-Sync, response time, Black Equalizer and the Virtual Aim Point.
- **Sound and Core Lighting.** Volume and mute, plus the rear lighting's on/off, six effects and
  the menu's 13 × 4 colour palette.
- **Presets with global hotkeys.** A preset stores a layout, the input for each pane and the audio
  pane, and can also carry brightness, Core Lighting and any of the picture, game and sound
  settings. Apply it from the window, the tray menu, the flyout, or a system-wide shortcut.
- **Tray flyout.** Left-click the tray icon for presets, brightness, contrast and lighting without
  opening the full window. It closes itself when you click away.
- **Safe mode.** After a layout or input change, a 15-second countdown reverts it unless you
  confirm, in case the new layout leaves you without a picture. Turn off "Ask to keep changes" on a
  preset to skip the countdown for it, for example when switching between PCs like a KVM.
- **Works when DisplayPort 2.1 won't.** At full resolution and refresh rate the monitor stops
  answering DDC/CI over DisplayPort 2.1. On Windows with an NVIDIA card, Odyssey Deck falls back
  to a second cable through NVAPI — see [DisplayPort 2.1](#displayport-21).
- **Protocol Lab.** A read-only scan of every known code, decoded into plain words, and of the
  whole vendor range, with a copy button, for diagnosing problems or exploring codes nobody has
  decoded yet.
- **Updates itself.** When a new release is published on GitHub the app offers to install it;
  nothing is installed without you clicking.
- **Dark and light themes**, start at login, close to tray, single instance.

## Screenshots

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/screenshots/picture-dark.png" alt="Picture tab: picture mode, brightness, contrast, sharpness, colour tone, Eye Saver, colour gains and screen size"><br><sub>Picture settings</sub></td>
    <td align="center" width="50%"><img src="docs/screenshots/main-light.png" alt="Main window, light theme, 3-way layout"><br><sub>Light theme, 3-way layout</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/game-dark.png" alt="Game tab: Adaptive-Sync, response time, Black Equalizer and Virtual Aim Point"><br><sub>Game settings</sub></td>
    <td align="center"><img src="docs/screenshots/lighting-dark.png" alt="Volume, mute, and Core Lighting effects and colour palette"><br><sub>Sound and Core Lighting</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/flyout-dark.png" alt="Tray flyout, dark theme" width="300"><br><sub>Tray flyout</sub></td>
    <td align="center"><img src="docs/screenshots/flyout-light.png" alt="Tray flyout, light theme" width="300"><br><sub>Tray flyout, light theme</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/preset-editor-dark.png" alt="Preset editor"><br><sub>Preset editor</sub></td>
    <td align="center"><img src="docs/screenshots/inputs-dark.png" alt="Naming the inputs"><br><sub>Naming the inputs</sub></td>
  </tr>
</table>

## Requirements

- A Samsung Odyssey Neo G9 57" (`G95NC`) on firmware **1009.2 or newer**. Older firmware
  (`1007.0`, `1008.2`) doesn't support the layout codes at all. If your region's Samsung support page
  stops at 1008.2, 1009.2 is published on the Korean one:
  [firmware](https://downloadcenter.samsung.com/content/FM/202511/20251112115545623/M-C9557GGPA-1009.2.zip),
  [USB update guide (Korean)](https://downloadcenter.samsung.com/content/FM/202602/20260204111531485/G95NC_USB_Update_Guide_1009.2.pdf).
  One owner has [flashed it on a Levant model](https://github.com/MuratOzc/odyssey-deck/issues/2);
  installing another region's firmware is at your own risk.
- DDC/CI enabled in the monitor's menu (it is by default).

| Platform | How it talks to the monitor | Extra software | Status |
|---|---|---|---|
| Windows 10/11 | `dxva2.dll`, with an NVIDIA NVAPI fallback | None | Tested on Windows 11 with an NVIDIA GPU |
| Linux | [`ddcutil`](https://www.ddcutil.com/) | `ddcutil` on `PATH`, with access to `/dev/i2c-*` | Implemented, not yet tested on hardware |
| macOS | [`betterdisplaycli`](https://github.com/waydabber/betterdisplaycli) | BetterDisplay and its CLI, with CLI access enabled in BetterDisplay's settings | [Tested by a user](https://github.com/MuratOzc/odyssey-deck/issues/2) on an M3 Max over HDMI: picture, lighting, Single and 2-way presets. PiP, 3-way, game settings and hotkeys not yet tested |

If you run it on Linux, or try the untested parts on macOS, a report of what works is very welcome.

## Install

Download the installer for your platform from the
[latest release](https://github.com/MuratOzc/odyssey-deck/releases/latest). The macOS builds
aren't notarised, so the first launch needs right-click → Open.

To build it from source instead you need [Node.js](https://nodejs.org/) 20 or newer, [Rust](https://rustup.rs/) (stable) and the
[Tauri prerequisites](https://tauri.app/start/prerequisites/) for your platform.

```bash
git clone https://github.com/MuratOzc/odyssey-deck.git
cd odyssey-deck
npm install
npm run tauri build
```

The installer is written to `src-tauri/target/release/bundle/`.

## Using it

- **Left-click the tray icon** for the flyout; **right-click** for the menu with your presets.
- **Pick a layout** from the bar under the monitor picture. 2-Way and 3-Way open a second row with
  the exact split.
- **Click a pane** to choose its input, and the speaker in a pane to move audio to it.
- **The tabs under the layout bar** hold everything else: Presets, Picture, Game, and Sound &
  Lighting. The app reopens on the tab you used last.
- **Save Current** stores the monitor's present state as a preset: layout, inputs, brightness,
  lighting and every picture, game and sound setting it reports. In the editor, click a setting to
  leave it out of the preset, and add a global shortcut.
- **The gear** opens appearance, safe mode, close-to-tray, start-at-login, the input names and the
  Protocol Lab.

Settings and presets are kept in `config.json` under `%APPDATA%\muratozcan\odyssey-deck\config\`
on Windows, `~/.config/odyssey-deck/` on Linux and
`~/Library/Application Support/dev.muratozcan.odyssey-deck/` on macOS.

## Updates

On start, the app asks GitHub whether a newer release exists and, if so, shows a banner with an
**Install and restart** button. The download is checked against a signing key built into the app
before it is installed. You can check by hand, or turn the automatic check off, under the gear.
That request to GitHub is the only network traffic the app makes.

Updates install in place on Windows, on macOS and for the Linux AppImage. The `.deb` and `.rpm`
packages can't update themselves; install the new package over the old one.

## DisplayPort 2.1

With the monitor's DisplayPort version set to 2.1 and PBP/PiP off, the G95NC does not answer
DDC/CI at all. This is the monitor's behaviour, not a driver bug, and every DDC/CI tool hits it.
There are three ways around it:

1. **Add an HDMI cable from the same NVIDIA card** (Windows). The HDMI connection answers even
   when it isn't part of the desktop, and Odyssey Deck reaches it through NVAPI automatically. The
   header shows `NVAPI` when this is in use. This keeps 7680 × 2160 at 240 Hz on DisplayPort.
2. **Set the monitor's DisplayPort version to 1.4.** DDC/CI then works over the DisplayPort cable,
   but 7680 × 2160 is limited to 60 Hz.
3. **Control it from another connected computer**, whose cable does answer.

A single DisplayPort 2.1 cable on its own can't be reached by any route found so far. There is no
fallback for AMD or Intel graphics yet.

## Good to know

- **Layout switches take a few seconds** and Windows re-detects the displays while they happen.
  The app waits for the monitor to confirm each step.
- **A switch can occasionally leave the screen black**, even when done from the monitor's own
  menu. On Windows, <kbd>Win</kbd>+<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>B</kbd> resets the
  graphics driver; if that doesn't help, power-cycle the monitor.
- **Don't run two DDC/CI tools at once.** Two programs polling the monitor garble each other's
  replies.
- **Picture Mode is locked in split and PiP layouts.** The monitor refuses it there, so a preset
  that changes both applies the layout and skips the picture mode.
- **Response time can't be read back** and needs Adaptive-Sync off. The app shows the value it
  last set, and nothing until then.
- **Eye Saver locks Colour Tone and Black Equalizer** while it is on, as in the monitor's menu.
- **Gamma, Local Dimming, Contrast Enhancer and HDR Tone Mapping aren't here.** No code that
  reads or sets them has been found.
- **CoreSync lighting is read-only.** Turn it off in the monitor's menu to control the lighting
  here.

## How it works

The front end is React and TypeScript; everything that touches the monitor is Rust, packaged with
[Tauri 2](https://tauri.app/). The Rust side builds and checks DDC/CI frames itself where it has
to (NVAPI), decodes the monitor's state as bit fields, and runs each layout change as a small
state machine that waits for the monitor's readback before the next write.

```
src/                    React UI (main window and tray flyout)
src-tauri/src/protocol  G95NC codes, state decoding, layout/input/audio writers
src-tauri/src/backends  DXVA2, NVAPI, ddcutil, betterdisplaycli
src-tauri/src/tray.rs   Tray icon, menu, flyout placement
```

The codes, the state machine and the measurements behind them are written up in
[docs/PROTOCOL.md](docs/PROTOCOL.md).

## Development

```bash
npm install
npm run tauri dev            # run the app with hot reload

cd src-tauri
cargo test                   # protocol, writers, monitor selection, NVAPI struct layout
cargo test live_hardware_probe -- --ignored --nocapture   # read-only probe of a connected G95NC
```

The README screenshots are generated from the running app with demo data, so nothing is sent to
the monitor:

```powershell
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=9333 --remote-allow-origins=*"
npm run tauri dev
node scripts/screenshots.mjs docs/screenshots   # in a second terminal
```

To publish a release, set the same version in `package.json`, `src-tauri/Cargo.toml` and
`src-tauri/tauri.conf.json`, then push a matching tag (`v0.2.0`). The
[release workflow](.github/workflows/release.yml) builds and signs the installers and opens a
draft release; publishing the draft is what makes the update reach existing installs. It needs
the `TAURI_SIGNING_PRIVATE_KEY` repository secret, the private half of the key whose public half
is in `tauri.conf.json`.

Bug reports and pull requests are welcome, especially hardware reports from Linux, macOS and
non-NVIDIA Windows machines, and anything that fills in a gap under
["Still unknown"](docs/PROTOCOL.md#still-unknown).

## Credits and references

Odyssey Deck is a rewrite, in Rust and React, of ideas proven by other people's work:

- [ema987/g95nc-ddc-app](https://github.com/ema987/g95nc-ddc-app) — the original Kotlin/Compose
  controller for this monitor, and the starting point for this app's features and behaviour.
- [tsikes](https://github.com/tsikes)'s pull requests to it
  ([#11](https://github.com/ema987/g95nc-ddc-app/pull/11),
  [#12](https://github.com/ema987/g95nc-ddc-app/pull/12)) — the bit-field decoding of the layout
  state, the off → on and PiP → PBP sequences, and the protocol write-up this repo's is adapted
  from.
- [mwd102/g95nc-ddc](https://github.com/mwd102/g95nc-ddc) — the first reverse-engineering of the
  G95NC's PBP codes.
- [genedeng-ca's notes](https://gist.github.com/genedeng-ca/5ac2fb01ed7764c4122e1d2eef354414) —
  the Core Lighting codes.
- [obezuk/g95nc-control](https://github.com/obezuk/g95nc-control),
  [hugoalkimim/g95nc-deck](https://github.com/hugoalkimim/g95nc-deck) and
  [touste/samsung-monitor-control](https://github.com/touste/samsung-monitor-control) — the pane
  swap command, the contrast and volume ranges, and what the `0xFD` marker means.
- [g95nc-ddc-app issue #10](https://github.com/ema987/g95nc-ddc-app/issues/10) — the report that
  pinned down the DisplayPort 2.1 behaviour.

Standards and tools:

- [VESA Monitor Control Command Set (MCCS)](https://vesa.org/vesa-standards/) and DDC/CI — the
  command set and the transport.
- [Microsoft Monitor Configuration API](https://learn.microsoft.com/en-us/windows/win32/monitor/monitor-configuration)
  (`dxva2.dll`) and [NVIDIA NVAPI](https://github.com/NVIDIA/nvapi) (`NvAPI_I2CRead` /
  `NvAPI_I2CWrite`).
- [ddcutil](https://www.ddcutil.com/) and [BetterDisplay](https://github.com/waydabber/BetterDisplay).
- [Tauri](https://tauri.app/), [React](https://react.dev/), [Tailwind CSS](https://tailwindcss.com/)
  and [Lucide](https://lucide.dev/) icons.

## License

[MIT](LICENSE). Third-party notices are in [NOTICE.md](NOTICE.md).

Samsung and Odyssey are trademarks of Samsung Electronics Co., Ltd. This project is independent
and uses the names only to say which monitor it works with.
