use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum LayoutGroup {
    Off,
    TwoWay,
    ThreeWay,
    Pip,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Layout {
    Off,
    Pbp2_50_50,
    Pbp2LargeLeft,
    Pbp2LargeRight,
    Pbp3Equal,
    Pbp3_50_25_25,
    Pbp3_25_50_25,
    Pbp3_25_25_50,
    Pip,
}

impl Layout {
    pub const ALL: [Layout; 9] = [
        Layout::Off,
        Layout::Pbp2_50_50,
        Layout::Pbp2LargeLeft,
        Layout::Pbp2LargeRight,
        Layout::Pbp3Equal,
        Layout::Pbp3_50_25_25,
        Layout::Pbp3_25_50_25,
        Layout::Pbp3_25_25_50,
        Layout::Pip,
    ];

    /// Value written to VCP 0xE2 to select this layout.
    pub const fn code(self) -> u16 {
        match self {
            Layout::Off => 0x00,
            Layout::Pbp2_50_50 => 0x03,
            Layout::Pbp2LargeLeft => 0x04,
            Layout::Pbp2LargeRight => 0x05,
            Layout::Pbp3Equal => 0x06,
            Layout::Pbp3_50_25_25 => 0x07,
            Layout::Pbp3_25_50_25 => 0x08,
            Layout::Pbp3_25_25_50 => 0x09,
            Layout::Pip => 0x10,
        }
    }

    /// Layout index reported in E2 bits 1-3.
    pub const fn status_index(self) -> Option<u8> {
        match self {
            Layout::Off => None,
            Layout::Pbp2_50_50 => Some(0),
            Layout::Pbp2LargeLeft => Some(1),
            Layout::Pbp2LargeRight => Some(2),
            Layout::Pbp3Equal => Some(3),
            Layout::Pbp3_50_25_25 => Some(4),
            Layout::Pbp3_25_50_25 => Some(5),
            Layout::Pbp3_25_25_50 => Some(6),
            Layout::Pip => Some(7),
        }
    }

    pub const fn from_status_index(index: u8) -> Option<Layout> {
        match index {
            0 => Some(Layout::Pbp2_50_50),
            1 => Some(Layout::Pbp2LargeLeft),
            2 => Some(Layout::Pbp2LargeRight),
            3 => Some(Layout::Pbp3Equal),
            4 => Some(Layout::Pbp3_50_25_25),
            5 => Some(Layout::Pbp3_25_50_25),
            6 => Some(Layout::Pbp3_25_25_50),
            7 => Some(Layout::Pip),
            _ => None,
        }
    }

    pub const fn group(self) -> LayoutGroup {
        match self {
            Layout::Off => LayoutGroup::Off,
            Layout::Pbp2_50_50 | Layout::Pbp2LargeLeft | Layout::Pbp2LargeRight => {
                LayoutGroup::TwoWay
            }
            Layout::Pbp3Equal
            | Layout::Pbp3_50_25_25
            | Layout::Pbp3_25_50_25
            | Layout::Pbp3_25_25_50 => LayoutGroup::ThreeWay,
            Layout::Pip => LayoutGroup::Pip,
        }
    }

    pub const fn label(self) -> &'static str {
        match self {
            Layout::Off => "Single Display",
            Layout::Pbp2_50_50 => "50 / 50 Split",
            Layout::Pbp2LargeLeft => "21:9 + 11:9",
            Layout::Pbp2LargeRight => "11:9 + 21:9",
            Layout::Pbp3Equal => "Equal 3-Way",
            Layout::Pbp3_50_25_25 => "16:9 + 8:9 + 8:9",
            Layout::Pbp3_25_50_25 => "8:9 + 16:9 + 8:9",
            Layout::Pbp3_25_25_50 => "8:9 + 8:9 + 16:9",
            Layout::Pip => "Picture-in-Picture",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum SourceCode {
    Dp,
    Hdmi1,
    Hdmi2,
    Hdmi3,
}

impl SourceCode {
    pub const ALL: [SourceCode; 4] = [
        SourceCode::Dp,
        SourceCode::Hdmi1,
        SourceCode::Hdmi2,
        SourceCode::Hdmi3,
    ];

    pub const fn e3_code(self) -> u8 {
        match self {
            SourceCode::Hdmi1 => 0x00,
            SourceCode::Hdmi2 => 0x01,
            SourceCode::Hdmi3 => 0x02,
            SourceCode::Dp => 0x10,
        }
    }

    pub const fn mccs_code(self) -> u16 {
        match self {
            SourceCode::Hdmi1 => 0x11,
            SourceCode::Hdmi2 => 0x12,
            SourceCode::Hdmi3 => 0x32,
            SourceCode::Dp => 0x0F,
        }
    }

    pub const fn from_e3_code(code: u8) -> Option<SourceCode> {
        match code {
            0x00 => Some(SourceCode::Hdmi1),
            0x01 => Some(SourceCode::Hdmi2),
            0x02 => Some(SourceCode::Hdmi3),
            0x10 => Some(SourceCode::Dp),
            _ => None,
        }
    }

    pub const fn from_mccs_code(code: u16) -> Option<SourceCode> {
        match code & 0xFF {
            0x11 => Some(SourceCode::Hdmi1),
            0x12 => Some(SourceCode::Hdmi2),
            0x32 => Some(SourceCode::Hdmi3),
            0x0F => Some(SourceCode::Dp),
            _ => None,
        }
    }

    pub const fn label(self) -> &'static str {
        match self {
            SourceCode::Dp => "DisplayPort",
            SourceCode::Hdmi1 => "HDMI 1",
            SourceCode::Hdmi2 => "HDMI 2",
            SourceCode::Hdmi3 => "HDMI 3",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PaneChannel {
    Pane1,
    Pane2,
    Pane3,
}

impl PaneChannel {
    pub const fn channel_index(self) -> u8 {
        match self {
            PaneChannel::Pane1 => 0x00,
            PaneChannel::Pane2 => 0x01,
            PaneChannel::Pane3 => 0x02,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorStatus {
    pub layout: Layout,
    pub layout_status_raw: u16,
    pub pip_bits: u8,
    pub pane_sources: BTreeMap<PaneChannel, SourceCode>,
    pub audio_source: u8,
    pub main_input_source: u16,
    pub remembered_layout: Option<Layout>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum LightingEffect {
    Aurora,
    AuroraRotation,
    Comet,
    Static,
    Rainbow,
    Breathing,
}

impl LightingEffect {
    pub const fn code(self) -> u16 {
        match self {
            LightingEffect::Aurora => 0x00,
            LightingEffect::AuroraRotation => 0x01,
            LightingEffect::Comet => 0x02,
            LightingEffect::Static => 0x03,
            LightingEffect::Rainbow => 0x04,
            LightingEffect::Breathing => 0x05,
        }
    }

    pub const fn from_code(code: u8) -> Option<LightingEffect> {
        match code {
            0x00 => Some(LightingEffect::Aurora),
            0x01 => Some(LightingEffect::AuroraRotation),
            0x02 => Some(LightingEffect::Comet),
            0x03 => Some(LightingEffect::Static),
            0x04 => Some(LightingEffect::Rainbow),
            0x05 => Some(LightingEffect::Breathing),
            _ => None,
        }
    }

    pub const fn has_colour(self) -> bool {
        matches!(
            self,
            LightingEffect::Comet | LightingEffect::Static | LightingEffect::Breathing
        )
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum LightingSource {
    Off,
    Manual,
    CoreSync,
    Unknown,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LightingStatus {
    pub source: LightingSource,
    pub effect: Option<LightingEffect>,
    pub colour: Option<u8>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct AimPosition {
    pub x: u16,
    pub y: u16,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorExtras {
    pub brightness: Option<u8>,
    pub contrast: Option<u8>,
    pub volume: Option<u8>,
    pub muted: Option<bool>,
    pub picture_mode: Option<u8>,
    pub colour_tone: Option<u8>,
    pub aim_point: Option<u8>,
    pub aim_position: Option<AimPosition>,
    pub screen_size: Option<u8>,
    pub black_equalizer: Option<u8>,
    pub eye_saver: Option<u8>,
    pub adaptive_sync: Option<bool>,
    pub sharpness: Option<u8>,
    pub red_gain: Option<u8>,
    pub green_gain: Option<u8>,
    pub blue_gain: Option<u8>,
    pub lighting: Option<LightingStatus>,
}

impl MonitorExtras {
    pub fn or_previous(self, previous: MonitorExtras) -> MonitorExtras {
        MonitorExtras {
            brightness: self.brightness.or(previous.brightness),
            contrast: self.contrast.or(previous.contrast),
            volume: self.volume.or(previous.volume),
            muted: self.muted.or(previous.muted),
            picture_mode: self.picture_mode.or(previous.picture_mode),
            colour_tone: self.colour_tone.or(previous.colour_tone),
            aim_point: self.aim_point.or(previous.aim_point),
            aim_position: self.aim_position.or(previous.aim_position),
            screen_size: self.screen_size.or(previous.screen_size),
            black_equalizer: self.black_equalizer.or(previous.black_equalizer),
            eye_saver: self.eye_saver.or(previous.eye_saver),
            adaptive_sync: self.adaptive_sync.or(previous.adaptive_sync),
            sharpness: self.sharpness.or(previous.sharpness),
            red_gain: self.red_gain.or(previous.red_gain),
            green_gain: self.green_gain.or(previous.green_gain),
            blue_gain: self.blue_gain.or(previous.blue_gain),
            lighting: self.lighting.or(previous.lighting),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum TransportKind {
    Dxva2,
    NvApi,
    Ddcutil,
    BetterDisplayCli,
    Disconnected,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransportInfo {
    pub kind: TransportKind,
    pub detail: String,
    pub hardware_id: Option<String>,
    pub confirms_writes: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VcpDebugEntry {
    pub code: String,
    pub label: String,
    pub raw: Option<u16>,
    pub max: Option<u16>,
    pub hex: Option<String>,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OperationProgress {
    pub busy: bool,
    pub step: String,
}

pub const VCP_BRIGHTNESS: u8 = 0x10;
pub const VCP_CONTRAST: u8 = 0x12;
pub const VCP_VOLUME: u8 = 0x62;
pub const VCP_RED_GAIN: u8 = 0x16;
pub const VCP_GREEN_GAIN: u8 = 0x18;
pub const VCP_BLUE_GAIN: u8 = 0x1A;
pub const VCP_EYE_SAVER: u8 = 0x0A;
pub const VCP_COLOUR_TONE: u8 = 0x14;
pub const VCP_PICTURE_MODE: u8 = 0x2D;
pub const VCP_BLACK_EQUALIZER: u8 = 0x2F;
pub const VCP_SCREEN_SIZE: u8 = 0xDB;
pub const VCP_AIM_POINT: u8 = 0xED;
pub const VCP_AIM_POSITION: u8 = 0xEF;
pub const VCP_ADAPTIVE_SYNC: u8 = 0xF2;
pub const VCP_RESPONSE_TIME: u8 = 0xF3;
pub const VCP_SHARPNESS: u8 = 0x87;
pub const VCP_MUTE: u8 = 0x8D;
pub const VCP_MAIN_INPUT: u8 = 0x60;
pub const VCP_LAYOUT: u8 = 0xE2;
pub const VCP_PANE_SOURCES: u8 = 0xE3;
pub const VCP_AUDIO_SOURCE: u8 = 0xE8;
pub const VCP_LIGHTING_SOURCE: u8 = 0xF8;
pub const VCP_LIGHTING_EFFECT: u8 = 0xF9;
pub const VCP_LIGHTING_COLOUR: u8 = 0xFA;

pub const E3_SWAP_PANES: u16 = 0x1000;
pub const E2_PIP_SIZE_BASE: u16 = 0x11;
pub const E2_PIP_POSITION_BASE: u16 = 0x14;
// 0x13 also works but gives a distorted 720x480 inset the monitor menu does not offer.
pub const MAX_PIP_SIZE: u8 = 1;
pub const MAX_PIP_POSITION: u8 = 3;
pub const MAX_BRIGHTNESS: u8 = 50;
pub const MAX_CONTRAST: u8 = 50;
pub const MAX_VOLUME: u8 = 100;
pub const PICTURE_MODES: [&str; 10] = [
    "Entertain",
    "Graphic",
    "Eco",
    "Game Standard",
    "RPG",
    "RTS",
    "FPS",
    "Sports",
    "Original",
    "Custom",
];
pub const COLOUR_TONES: [&str; 5] = ["Cool", "Standard", "Warm 1", "Warm 2", "Natural"];
pub const AIM_POINTS: [&str; 7] = [
    "Off",
    "Blue",
    "Red",
    "Yellow",
    "Blue, large",
    "Red, large",
    "Yellow, large",
];
pub const AIM_POINT_RESET_POSITION: u8 = 7;
// EF carries one axis per write or read: bit 13 clear = x, set = y. The monitor clamps to these.
pub const AIM_Y_FLAG: u16 = 0x2000;
pub const AIM_X_RANGE: (u16, u16) = (852, 1664);
pub const AIM_Y_RANGE: (u16, u16) = (239, 443);
pub const MAX_RESPONSE_TIME: u8 = 2;
pub const SCREEN_SIZES: [&str; 10] = [
    "Auto",
    "Wide",
    "17\" 4:3",
    "19\" 4:3",
    "19\" Wide 16:10",
    "21.5\" Wide 16:9",
    "22\" Wide 16:10",
    "23\" Wide 16:9",
    "27\" Wide 16:9",
    "29\" Wide 21:9",
];
pub const MAX_BLACK_EQUALIZER: u8 = 10;
pub const MAX_EYE_SAVER: u8 = 2;
pub const MAX_SHARPNESS: u8 = 20;
pub const MAX_COLOUR_GAIN: u8 = 100;
pub const MUTE_ON: u16 = 0x01;
pub const MUTE_OFF: u16 = 0x00;
// The monitor reads 0x00 when unmuted but ignores a write of 0x00; unmute needs MCCS 0x02.
pub const MUTE_OFF_WRITE: u16 = 0x02;
pub const MAX_LIGHTING_COLOUR: u8 = 51; // 13 columns x 4 rows - 1
