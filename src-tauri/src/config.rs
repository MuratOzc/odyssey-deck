use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;

use directories::ProjectDirs;
use serde::{Deserialize, Serialize};

use crate::protocol::models::*;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InputAlias {
    pub name: String,
    pub icon: String,
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PresetLighting {
    pub on: bool,
    pub effect: Option<LightingEffect>,
    pub colour: Option<u8>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PresetSettings {
    pub picture_mode: Option<u8>,
    pub contrast: Option<u8>,
    pub sharpness: Option<u8>,
    pub colour_tone: Option<u8>,
    pub eye_saver: Option<u8>,
    pub black_equalizer: Option<u8>,
    pub red_gain: Option<u8>,
    pub green_gain: Option<u8>,
    pub blue_gain: Option<u8>,
    pub screen_size: Option<u8>,
    pub adaptive_sync: Option<bool>,
    pub response_time: Option<u8>,
    pub aim_point: Option<u8>,
    pub volume: Option<u8>,
    pub muted: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Preset {
    pub id: String,
    pub name: String,
    pub layout: Layout,
    pub pane_sources: BTreeMap<PaneChannel, SourceCode>,
    pub audio_source: Option<u8>,
    pub brightness: Option<u8>,
    pub lighting: Option<PresetLighting>,
    #[serde(default)]
    pub settings: PresetSettings,
    pub hotkey: Option<String>,
    #[serde(default = "default_ask_to_keep")]
    pub ask_to_keep: bool,
    pub accent: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub presets: Vec<Preset>,
    pub input_aliases: BTreeMap<SourceCode, InputAlias>,
    pub enable_safety_countdown: bool,
    pub close_to_tray: bool,
    pub theme: String,
    pub ddcutil_path: String,
    pub betterdisplaycli_path: String,
    #[serde(default = "default_check_updates")]
    pub check_updates: bool,
}

fn default_ask_to_keep() -> bool {
    true
}

fn default_check_updates() -> bool {
    true
}

impl Default for AppConfig {
    fn default() -> Self {
        let mut input_aliases = BTreeMap::new();
        input_aliases.insert(
            SourceCode::Dp,
            InputAlias {
                name: "DisplayPort".into(),
                icon: "monitor".into(),
                color: "#38bdf8".into(),
            },
        );
        input_aliases.insert(
            SourceCode::Hdmi1,
            InputAlias {
                name: "HDMI 1".into(),
                icon: "laptop".into(),
                color: "#a78bfa".into(),
            },
        );
        input_aliases.insert(
            SourceCode::Hdmi2,
            InputAlias {
                name: "HDMI 2".into(),
                icon: "gamepad".into(),
                color: "#34d399".into(),
            },
        );
        input_aliases.insert(
            SourceCode::Hdmi3,
            InputAlias {
                name: "HDMI 3".into(),
                icon: "tv".into(),
                color: "#fb923c".into(),
            },
        );

        Self {
            presets: Vec::new(),
            input_aliases,
            enable_safety_countdown: true,
            close_to_tray: true,
            theme: "dark".into(),
            ddcutil_path: "ddcutil".into(),
            betterdisplaycli_path: "betterdisplaycli".into(),
            check_updates: true,
        }
    }
}

pub fn config_path() -> PathBuf {
    if let Some(dirs) = ProjectDirs::from("dev", "muratozcan", "odyssey-deck") {
        dirs.config_dir().join("config.json")
    } else {
        PathBuf::from("odyssey-deck-config.json")
    }
}

pub fn load_config() -> AppConfig {
    let path = config_path();
    let Ok(raw) = fs::read_to_string(&path) else {
        return AppConfig::default();
    };
    let mut cfg: AppConfig = serde_json::from_str(&raw).unwrap_or_default();
    // Ensure all 4 inputs always have an alias entry.
    let defaults = AppConfig::default().input_aliases;
    for (src, alias) in defaults {
        cfg.input_aliases.entry(src).or_insert(alias);
    }
    cfg
}

pub fn save_config(cfg: &AppConfig) -> Result<(), String> {
    let path = config_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed creating config dir: {}", e))?;
    }
    let json =
        serde_json::to_string_pretty(cfg).map_err(|e| format!("Failed serializing config: {}", e))?;
    fs::write(&path, json).map_err(|e| format!("Failed writing config: {}", e))
}
