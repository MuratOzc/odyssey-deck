# How the Samsung Odyssey G95NC's DDC/CI control works

A reference for anyone controlling the G95NC's picture-by-picture (PBP) and picture-in-picture
(PiP) modes over DDC/CI. It covers what the monitor actually does, how to read its state, how to
get from any state to any other, and what is still unknown.

**Where this comes from.** Measured on a real G95NC (firmware `1009.2`) from Windows 11 through
DXVA2 and NVAPI, on 2026-11-30, with the monitor's own menu as the reference for what each value
means. It builds on the reverse-engineering in
[mwd102/g95nc-ddc](https://github.com/mwd102/g95nc-ddc) and corrects it where the two disagree
(see [Differences from the earlier notes](#differences-from-the-earlier-notes)). Older firmware
(`1007.0`, `1008.2`) doesn't support these codes at all. Linux (`ddcutil`) and macOS
(`betterdisplaycli`) use the same codes, but their timing hasn't been measured.

This document is adapted from `docs/PROTOCOL.md` in
[ema987/g95nc-ddc-app](https://github.com/ema987/g95nc-ddc-app) (MIT), where it was written for
pull requests [#11](https://github.com/ema987/g95nc-ddc-app/pull/11) and
[#14](https://github.com/ema987/g95nc-ddc-app/pull/14). See [NOTICE.md](../NOTICE.md).

## The codes

| VCP | What it controls | Read | Write |
|---|---|---|---|
| `E2` | PBP/PiP mode and layout | State: on/off, layout, PiP size/position | Mode commands (below) |
| `E3` | Input shown in each pane | Pane inputs, packed | `(pane << 8) \| input` |
| `E8` | Which pane's audio plays | Pane number | Pane number |
| `60` | Main input when PBP/PiP is off (standard MCCS) | MCCS input code | MCCS input code |

All four are vendor-specific apart from `60`. Values are 16-bit; only the bits described below
mean anything.

## The monitor's state

Think of the monitor as holding three things:

1. **On or off.** "Off" means PBP/PiP is off: the monitor shows a single input full-screen.
2. **A remembered mode and layout.** One of nine: 50/50, Large-1 / Small-2, Small-1 / Large-2, the
   four 3-way layouts, or PiP. It's kept while off, and "on" returns to it.
3. **The last PBP layout.** Separately remembered, so leaving PiP can return to it.

Panes are numbered 1-2-3 from left to right (in PiP: 1 = main picture, 2 = sub picture).

## Reading the state: E2

E2 reads `0x39NN`. The high byte is always `0x39` on this monitor, which also makes it a good way
to recognise the G95NC. The low byte is a set of bit fields:

| Bits | Mask | Meaning |
|---|---|---|
| 0 | `0x01` | 1 = PBP/PiP on, 0 = off |
| 1-3 | `0x0E` | Layout number (table below). Kept while off: it's the layout "on" will return to. |
| 4-5 | `0x30` | PiP inset size: `0x00` small (1280 × 720), `0x10` large (1920 × 1080), `0x20` a 720 × 480 inset the menu doesn't offer, with the wrong proportions. |
| 6-7 | `0xC0` | PiP inset position: `0x00` top left, `0x40` top right, `0x80` bottom left, `0xC0` bottom right. |

The PiP bits are present in **every** layout, not just PiP.

| # | Layout | Pane widths (px) | Read when on | Read when off |
|---|---|---|---|---|
| 0 | 50/50 | 3840 + 3840 | `0x3901` | `0x3900` |
| 1 | Large-1 / Small-2 | 5120 + 2560 | `0x3903` | `0x3902` |
| 2 | Small-1 / Large-2 | 2560 + 5120 | `0x3905` | `0x3904` |
| 3 | Equal split 1-2-3 | 2560 × 3 | `0x3907` | `0x3906` |
| 4 | Large-1 / Small-2-3 | 3840 + 1920 + 1920 | `0x3909` | `0x3908` |
| 5 | Large-2 / Small-1-3 | 1920 + 3840 + 1920 | `0x390B` | `0x390A` (expected) |
| 6 | Large-3 / Small-1-2 | 1920 + 1920 + 3840 | `0x390D` | `0x390C` (expected) |
| 7 | PiP | full screen + inset | `0x390F` | `0x390E` |

Every pane is the panel's full 2160 px height.

**Always decode by masking, never by comparing whole values.** Once PiP's size or position has
been changed in the menu, bits 4-6 are set in every layout. For example, after setting PiP to
large and top-right, Large-1 / Small-2 reads `0x3953` instead of `0x3903`, and PiP reads `0x395F`.
Measured while changing PiP in the menu: size `0x391F` ↔ `0x390F`, then position `0x391F` →
`0x395F` → `0x399F` → `0x39DF`, in the menu's order (top left, top right, bottom left, bottom
right). The menu has two sizes and doesn't name them; `0x10` as the large one comes from an
earlier session, not from this pass. No other code in `E0`-`FF` mirrors the size or position.

`0x0000` was never read on this monitor; other setups have reported it as a stale echo while the
bus is busy, so treat it as "unknown, read again".

## Changing the mode: E2 writes

| Write | Effect |
|---|---|
| `00` | Turn PBP/PiP off (keeps the remembered layout) |
| `01` | Turn on, into the remembered layout (which may be 3-way or PiP). Not a layout itself. |
| `02` | **Leave PiP**: back to the last PBP layout. In PBP it does nothing except make the screen blink. |
| `03` | 50/50 |
| `04` | Large-1 / Small-2 |
| `05` | Small-1 / Large-2 |
| `06` | Equal split 1-2-3 |
| `07` | Large-1 / Small-2-3 |
| `08` | Large-2 / Small-1-3 |
| `09` | Large-3 / Small-1-2 |
| `10` | PiP |
| `11` `12` `13` | PiP inset size: small, large, 720 × 480 (off-menu, distorted; the app does not use it) |
| `14` `15` `16` `17` | PiP inset position: top left, top right, bottom left, bottom right |

These nine layouts are exactly the ones in the monitor's own menu.

The PiP size and position writes were found by trying `11`-`1F` one at a time with PiP on and
reading E2 back after each: `11` → `0x390F`, `12` → `0x391F`, `13` → `0x392F`, `14` → `0x392F`
(already top left), `15` → `0x396F`, `16` → `0x39AF`, `17` → `0x39EF`. `18`-`1F` changed
nothing. They have only been sent while PiP was on. A read straight after one of these writes
can fail; a second later it answers.

E2 reports a maximum of `0x7F`; `0A`-`0F` and `20` and up have never been tried.

### What a write does depends on the current state

| Current state | Layout write (`03`-`10`) | `01` | `02` | `00` |
|---|---|---|---|---|
| **On, PBP** | Switches directly | Not tested | Screen blinks only | Turns off |
| **On, PiP** | **Ignored** | No effect | Back to the last PBP layout | Turns off |
| **Off, PBP layout remembered** | Only changes the remembered layout; nothing visible happens (readback follows within ~0.6 s) | Turns on into the remembered layout | Not tested | Already off |
| **Off, PiP remembered** | **Ignored** (also when followed by `01`) | Turns on into PiP | Not tested | Already off |

So:

- A layout write while off doesn't turn anything on: sending `03` while off appears to do
  nothing.
- PiP is a separate mode that layout writes can't leave. Only `02` (or `00`) gets out of it.
- Turning PiP off first and then writing a layout doesn't work: the monitor stays off,
  remembering PiP, until something turns it on again.

### Getting from any state to any layout

Each "switch" below is one visible mode change.

| From | To a PBP layout X | To PiP | To off |
|---|---|---|---|
| On, PBP | write X (1 switch) | `10` (1) | `00` (1) |
| On, PiP | `02`, then X if the last PBP layout isn't X (1-2) | already there | `00` (1) |
| Off, PBP remembered | X, wait for the readback, then `01` (1) | `10`, then `01` (1) | already there |
| Off, PiP remembered | `01`, then `02`, then X if needed (2-3) | `01` (1) | already there |

Wait for E2 to confirm each step before the next write. The last row could probably be shortened
if `02` works while off, which hasn't been tested.

## Timing

| What | Measured |
|---|---|
| A layout write while off showing up in the readback | ~0.6 s |
| A switch while on (e.g. 2-way ↔ 3-way) until E2 reports it | 1.2-2 s |
| Turning on from off (`01`) | 3-6 s |
| Leaving PiP with `02` | ~4 s |

During a switch, reads often fail for a few seconds: Windows re-detects the displays, and the
monitor stops answering DDC/CI. Treat failed reads during a switch as "not yet", not as failure.

**E2 can report the new layout before the monitor has finished.** Leaving PiP for Large-1 / Small-2
once left the newly sized DP pane black for a while. During that time E2 already read the new
layout, but almost every other code failed, and the monitor's own menu didn't respond either. It
recovered by itself. Before writing inputs after a switch, wait until a full status read (E2, E3
and `60`) succeeds.

## Pane inputs: E3

**Writing.** `(pane << 8) | input`, with pane `0`-`2` from left to right and input:

| Input | E3 code | MCCS code for `60` |
|---|---|---|
| HDMI 1 | `00` | `0x11` |
| HDMI 2 | `01` | `0x12` |
| HDMI 3 | `02` | `0x32` |
| DisplayPort | `10` | `0x0F` |

For example, `0x0202` sets pane 3 to HDMI 3.

Writing works for every pane in every layout, and the same input can be put on more than one
pane (DisplayPort was shown on panes 1 and 2 at once).

**Swapping.** Writing `0x1000` exchanges two panes in one step. It was found in the firmware by
[obezuk/g95nc-control](https://github.com/obezuk/g95nc-control) and confirmed here
(firmware 1009.2):

| Layout | What `0x1000` swaps | Measured |
|---|---|---|
| 2-way | Pane 1 and pane 2 | `0x1000` → `0x0010` → `0x1000` |
| 3-way | Pane 1 and pane 2; pane 3 stays | `0xC001` → `0x8201` |
| PiP | Main picture and inset | `0x0010` → `0x1000` → `0x0010` |

It is a toggle, not "set pane 1 to DisplayPort": the same write flips the panes back. In PiP the
monitor stops answering DDC for several seconds afterwards (reads 4 s later failed, reads 8 s
later were fine).

**Reading** depends on the layout:

| Layout | E3 read | Example |
|---|---|---|
| 2-way and PiP | High byte = pane 1, low byte = pane 2 | `0x0110` = pane 1 HDMI 2, pane 2 DP |
| 3-way | Bit 15 set, then three 5-bit fields: pane 1 in bits 10-14, pane 2 in bits 5-9, pane 3 in bits 0-4 | `0x8602` = pane 1 HDMI 2, pane 2 DP, pane 3 HDMI 3 |

The fields hold the same input codes as writes. The 3-way format was worked out by changing one
pane at a time: `0xC020` (DP, HDMI 2, HDMI 1), `0xC042` (DP, HDMI 3, HDMI 3), `0xC201`
(DP, DP, HDMI 2), `0x8810` (HDMI 3, HDMI 1, DP). It also explains the `0xC001` other units
reported (DP, HDMI 1, HDMI 2). While off, E3 keeps the format of the remembered layout
(`0xC020` was read with E2 = `0x3906`), so test bit 15 instead of relying on E2. A read taken
right after a pane write can fail or return the old value.

In PiP, VCP `60` follows the main picture's input (`0x11` when the main picture was HDMI 1).
E3's reported maximum is `0x5151`.

**While off**, the full-screen input is VCP `60`, using the MCCS codes above. Firmware `1007.0`
used `0x05` / `0x06` for HDMI 1 / HDMI 2 instead.

## Audio: E8

E8 selects which pane's audio plays: the pane number (`0`-`2`), with a reported maximum of `0x02`.
Only the low byte matters (`0x1002` has been read on another unit). Writes don't always take on the first try, and a read straight after a
write can return the old value, so confirm with two matching reads in a row and resend if needed.
This part comes from the earlier work; it wasn't re-measured here.

## Finding the monitor (Windows)

- The G95NC appears **once per cable** connected to the PC. Any connection can be used for
  control; they report the same state.
- Its hardware ID **changes with the layout** (seen: `SAM747A`, `SAM747C`, `SAM747E`, `SAM747F`,
  `SAM7478`, `SAM741E`, `SAM73CF`, `SAM73D3`, `SAM73D4`). Match the `SAM` prefix, not a full ID.
- The reliable test is an E2 read in the `0x39xx` family. Never fall back to "the first monitor":
  E2 and E3 are vendor codes, and writing them to another monitor could change something on it.
- One connection once returned a stale E2 (`0x3907` while the screen was in `0x3903`) and failed
  more `60` reads than the other. Reading E2 a few times on each connection and using the one that
  answers most consistently avoids it.
- The monitor's capabilities string couldn't be read over DXVA2.
- **DisplayPort 2.1 doesn't answer DDC/CI** outside PBP/PiP: reads fail with `0xC0262589`
  (`ERROR_GRAPHICS_DDCCI_INVALID_MESSAGE_COMMAND`) and writes are ignored. With the monitor's
  DisplayPort version set to 1.4 it answers, but 7680×2160 then runs at 60 Hz at most (240 Hz
  only at 5120×1440). Measured on an RTX 5070 Ti, matching the RTX 5090 report in
  [#10](https://github.com/ema987/g95nc-ddc-app/issues/10), which also found it stays broken after
  dropping back from 240 Hz until the link is reset.
- **HDMI answers even when it isn't on the Windows desktop**, but DXVA2 only reaches displays that
  are. With DisplayPort as the only desktop display and HDMI also connected, Odyssey Deck talks to
  the HDMI connection through NVIDIA's NVAPI I2C functions (`NvAPI_I2CWrite` / `NvAPI_I2CRead`, DDC
  port, address `0x6E`), framing DDC/CI itself. It reports the same state, and layout, input,
  brightness and lighting writes all work over it. NVAPI on the active DisplayPort 2.1 output
  returned nothing, so a single DisplayPort cable can't be reached this way.
- Two programs talking DDC/CI to the monitor at the same time (e.g. another monitor-control tool
  polling it) garble each other's replies. Replies are checksummed, so they're rejected and retried.

## Other codes that answer

A read-only scan of `E0`-`FF` found these answering besides E2, E3 and E8: `E0`, `E1`, `E4`,
`E5`, `E6`, `E9`, `EB`, `EC`, `ED`, `EE`, `EF`, `F1`, `F2`, `F5`, `F7`, `F8`, `F9`, `FA`, `FC`,
`FD`, `FE` (some only intermittently). `F8`-`FA` are the rear lighting (below); the others'
meanings are unknown. What's been seen:

- `F3` is response time. It is **write-only** (a read gets no answer), which is why watching
  the readable codes never found it: `00`, `01`, `02` are what Samsung Display Manager sends for
  its three response-time values. Which is Standard, Faster and Extreme has not been checked
  against the menu; the app assumes that order. The menu greys response time out while
  Adaptive-Sync is on.
- `EF` is the Virtual Aim Point's position, one axis per message: bit 13 clear carries x, bit 13
  set carries y, and successive reads alternate between the two (`0x04EA`, `0x2155` = x 1258,
  y 341). The monitor clamps x to 852-1664 and y to 239-443, found by writing `0x0000` /
  `0x2000` and `0x1FFF` / `0x3FFF` and reading back. Which way each axis runs on screen has not
  been checked.
- `EE` nudges the aim point: Samsung Display Manager writes `04` to begin, `00`-`03` for the
  four directions and `05` to end. Reading it returns a repeating set of four words instead.
- `ED` is Virtual Aim Point, read and write: `00` off, `01` blue, `02` red, `03` yellow, `04`-`06`
  the same three colours large, and `07` is presumably the menu's "reset position" (the reported
  maximum is 7; not sent). Its position on screen wasn't found.
- `ED`, `EE` and `EF` read `0x00FD` while PBP/PiP is on. Before the aim point had ever been
  moved,
  `EE` steps through the same four words on successive reads (`0x466A`, `0x61AB`, `0x0BC6`,
  `0x2362`, maximum 3) and `EF` alternates between `0x0000` and `0x2000`. The words never
  changed with any setting, so `EE` looks like a small fixed data block read out a word at a
  time, not a setting.
- `F2` is Adaptive-Sync: `01` on, `00` off, read and write. Turning it off reads back at once;
  turning it on took more than 5 s to read back `01`. The menu greys out response time while it
  is on.
- `FE` read `2` in Large-1 / Small-2 and `1` in 50/50, not consistently.
- Other values in Large-1 / Small-2: `E1`=`0x0001`, `EB`=`0x00A0`, `F1`=`0x0100`,
  `F8`=`0x0001`, `F9`=`0x0003`, `FA`=`0x0026`; `E0`, `E4`, `E5`, `E6`, `E9`, `EC`, `F5`, `F7`, `FC`
  and `FD` read `0x0000`.

What other sources suggest, none of it confirmed on this monitor:

- **`0xFD` means "not available in the current state"**, as it does on the lighting codes; the
  same convention is used on other Odyssey models. So `ED`, `EE` and `EF` are probably three
  settings the monitor disables in PBP/PiP, not mirrors of the on/off state.
- `E4` is PC/AV mode on an Odyssey OLED G7
  ([touste/samsung-monitor-control](https://github.com/touste/samsung-monitor-control)).
- `EF` and `F1` were seen in Samsung Display Manager's own traffic, along with the
  lighting codes, so tracing that program is the way to learn what they do.

None of these should be written without knowing what they do.

## Picture, sound and Core Lighting

Brightness is the standard MCCS `10`, with a maximum of `50` on this monitor (not `100`).
Contrast is `12` (maximum `50`) and volume is `62` (maximum `100`).

The capabilities string this monitor returns (firmware 1009.2, over DisplayPort):

```
(prot(monitor)type(lcd)model(SEC)cmds(01 02 03 07 0C E3 F3)vcp(02 04 05 08 10 12 14(05 08 0B 0C) 16 18 1A 52 60(11 12 0F ) 62 87 8D CC mswhql(1)mccs_ver(2.0)asset_eep(32)mpu_ver(01))
```

It leaves out a lot: `E2`, `E3`, `E8`, the lighting codes and HDMI 3 are all missing. The
standard codes it does list, with the ranges the monitor reports:

| VCP | Meaning | Range | Notes |
|---|---|---|---|
| `10` | Brightness | 0-50 | |
| `12` | Contrast | 0-50 | |
| `14` | Colour tone | 0-4 | the advertised `05`, `08`, `0B`, `0C` are not what it uses: the menu's colour tone options read and write as `00`-`04`. The menu lists Cool, Standard, Warm 1, Warm 2, Natural; taking them as `00`-`04` in that order fits the readings (Standard was `01`) but each value has not been checked against its name. Reads `0xFD` while Eye Saver is on |
| `16` `18` `1A` | Red, green, blue gain | 0-100 | all read 50 at defaults |
| `2D` | Picture mode | 0-9 | not in the capabilities string. `00` Entertain, `01` Graphic, `02` Eco, `03` Game Standard, `04` RPG, `05` RTS, `06` FPS, `07` Sports, `08` Original, `09` Custom: the menu's order, measured by stepping through it. Brightness and other settings change with the mode. Reads `0xFD` while PBP or PiP is on (the mirror on `DC` keeps the value) |
| `2F` | Black Equalizer | 0-10 | not in the capabilities string. Reads `0xFD` while Eye Saver is on |
| `0A` | Eye Saver | 0-2 | not in the capabilities string. `00` off, `01` and `02` the two levels |
| `62` | Volume | 0-100 | |
| `87` | Sharpness | 0-20 | read 10 at default |
| `8D` | Mute | | write `01` to mute, `02` to unmute; reads back `01` muted, `00` not muted. A write of `00` is ignored. Confirmed by readback only, not by ear |
| `CC` | OSD language | 0-`26` | read `02` (English) |

A read-only scan of `00`-`DF` found more codes answering that the string doesn't list. Current
value and reported maximum:

| VCP | Read | Max | Guess |
|---|---|---|---|
| `09` | `0x78` | 1 | |
| `0C` | 1 | 2 | |
| `0D`, `0F` | 3 | 6 | |
| `23` | 2 | 3 | |
| `25` | 4 | `0x17` | Off Timer duration in hours (1-23). Read `01`, `17`, `04` as the menu was set to 1 h, 23 h, 4 h. The on/off switch is somewhere else |
| `2B` | 2 | 1 | |
| `2C` | 1 | 1 | |
| `2E` | 1 | 3 | |
| `B6` | 3 | 9 | display technology (MCCS: 3 = LCD) |
| `C8` | 5 | `0x10` | display controller type |
| `C6`, `C9` | 1 | 1 | |
| `CA` | 2 | 2 | OSD enabled |
| `DB` | 1 | 9 | Screen size, read and write: `00` Auto, `01` Wide, `02` 17" 4:3, `03` 19" 4:3, `04` 19" Wide 16:10, `05` 21.5" Wide 16:9, `06` 22" Wide 16:10, `07` 23" Wide 16:9, `08` 27" Wide 16:9, `09` 29" Wide 21:9 (`09` by the menu's order; it was stepped past too fast to read). The readback after a write can lag by several seconds |
| `DC` | 8 | `0xFF` | read-only mirror of picture mode (`2D`); a write is accepted but ignored |
| `DF` | `0x0200` | | MCCS version 2.0 |

None of the guesses has been checked against the menu. Reading all of these back to back makes
the monitor close its on-screen menu; a handful of codes with a pause between reads does not. The Protocol Lab highlights codes whose
value changed since the previous scan, so changing one setting in the menu and scanning again
shows which code it lives on.

The rear Core Lighting uses three codes that the capabilities string doesn't list, decoded in
[genedeng-ca's notes](https://gist.github.com/genedeng-ca/5ac2fb01ed7764c4122e1d2eef354414) and
confirmed here (read and write, firmware 1009.2):

| VCP | Meaning | Values |
|---|---|---|
| `F8` | Lighting source | `00` off, `01` manual; `03` = CoreSync, read-only |
| `F9` | Effect (manual) | `00` Aurora, `01` Aurora Rotation, `02` Comet, `03` Static, `04` Rainbow, `05` Breathing |
| `FA` | Colour | `00`-`33`: the menu's 13 × 4 palette, row-major (`row * 13 + column`) |

`F8` reports a maximum of `0x11`; `02` is rejected on write and `04`-`11` have never been tried.

`F9` and `FA` read `0xFD` when they don't apply (lighting off, an effect without colour, or
CoreSync). While CoreSync is on, all three are read-only; it can only be turned off in the menu.

## How the write-only codes were found

Samsung Display Manager (Microsoft Store, version 1.4.0) talks to the monitor through
`dxva2.dll`. Its main library is packed and its setting functions are virtualised, so they
can't be read from disk or from memory, but they are exported by name
(`sdm::GameModel::SetResponseTime`, `MoveVirtualAimPoint`, `SetVirtualAimPointPosition`, ...).
Hooking `SetVCPFeature` and `GetVCPFeatureAndVCPFeatureReply` in the running process with
Frida and then calling those exports directly shows what each one sends, without touching the
program's window. Its exports cover response time, Adaptive-Sync, Black Equalizer, the aim
point, lighting, picture mode, brightness, contrast, sharpness, Eye Saver, colour tone and
white balance; there is nothing for gamma, Local Dimming or Contrast Enhancer.

It also polls `EB`, which it uses as a selector: its firmware-version routine writes
`EB` = `0xC3`, reads `E0`-`E4`, then writes `EB` = `0xA2` to clean up.

## Things to know before testing

- **Mode switches can black out the screen**, even from the monitor's own menu with no DDC traffic
  at all. Seen: a display that stayed black until the PC restarted; the bottom half of the screen
  showing colour noise after setting PiP to large, until a monitor power-cycle; and the case above,
  which recovered by itself. On Windows, Win + Ctrl + Shift + B (resets the graphics driver) is
  the first thing to try, then a monitor power-cycle.
- **Keep DDC traffic light.** Long sessions of heavy traffic have been seen to make the channel
  return inconsistent answers; polling every ~500 ms during a switch was
  fine.

## Still unknown

- Whether `02` works while off with PiP remembered (it would save a mode switch).
- What the PiP size and position writes do outside PiP.
- What E2 values `0A`-`0F` and `20`+ do.
- Where Local Dimming, Contrast Enhancer and HDR Tone Mapping live. Each was changed in the
  menu while every answering code that isn't decoded was watched, and none moved. Windows HDR
  being on isn't reported either; the only visible effect is brightness (`10`) reading its
  maximum, `0x32`, while HDR is on and returning to the user's value when it goes off.
- Where PC/AV mode, Auto Source Switch+, the Off Timer's on/off switch and the Eco Timer live.
  None moved on the 25 vendor and low-numbered codes watched during that pass (`E4` did not
  follow PC/AV here); the remaining standard codes were not watched for these four.
- Where gamma lives. It moved no readable code, and Samsung Display Manager has no function
  for it. The same goes for Local Dimming, Contrast Enhancer and HDR Tone Mapping.
- Timing on Linux (`ddcutil`) and macOS (`betterdisplaycli`).
- The off-state readback for layouts 5 and 6 (`0x390A`, `0x390C` expected but not seen).

## Differences from the earlier notes

Compared with [mwd102/g95nc-ddc's protocol notes](https://github.com/mwd102/g95nc-ddc/blob/main/docs/protocol.md):

| Topic | Earlier notes | Measured |
|---|---|---|
| E2 `01` | "2-way, last split" | Turns on into the remembered layout, which can be 3-way or PiP |
| E2 `02` | "Large-left / small-right" | Leaves PiP; in PBP it only blinks |
| E2 `04` | "21:9 left pane" | Large-1 / Small-2 (5120 px is a 21:9 pane) |
| E2 `05` | "Uneven" | Small-1 / Large-2 |
| E2 `06` | "Square center" | Equal split 1-2-3 |
| E2 readback | A table of whole values | Bit fields: on/off, layout, PiP size/position |
| Turning on from off | Write a layout | Write the layout (only remembered), then `01` |
| E3 read in 3-way | Not decodable | Low byte = pane 3; panes 1-2 still unknown |
| HDMI 3 via `60` (`0x32`) | Unconfirmed | Works (confirmed 2026-09-06) |
