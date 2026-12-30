use std::collections::BTreeMap;
use std::sync::Arc;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tokio::sync::Mutex;

use crate::backends::MonitorController;
use crate::config::{save_config, AppConfig, InputAlias, Preset};
use crate::protocol::models::*;
use crate::tray::{hide_flyout_window, rebuild_tray_menu, show_main_window};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSnapshot {
    pub status: Option<MonitorStatus>,
    pub extras: Option<MonitorExtras>,
    pub transport: TransportInfo,
    pub config: AppConfig,
    pub last_error: Option<String>,
    pub busy: bool,
    pub busy_step: Option<String>,
}

pub struct AppState {
    pub controller: Arc<Mutex<MonitorController>>,
    pub config: Mutex<AppConfig>,
    pub status: Mutex<Option<MonitorStatus>>,
    pub extras: Mutex<Option<MonitorExtras>>,
    pub last_error: Mutex<Option<String>>,
    pub busy: Mutex<Option<String>>,
    /// Held while a preset is applied, so a second click, tray pick or hotkey doesn't queue up
    /// and apply a preset again once the first finishes.
    pub preset_running: Mutex<()>,
}

impl AppState {
    pub fn new(config: AppConfig) -> Self {
        let controller = MonitorController::new(&config.ddcutil_path, &config.betterdisplaycli_path);
        Self {
            controller: Arc::new(Mutex::new(controller)),
            config: Mutex::new(config),
            status: Mutex::new(None),
            extras: Mutex::new(None),
            last_error: Mutex::new(None),
            busy: Mutex::new(None),
            preset_running: Mutex::new(()),
        }
    }
}

pub async fn build_snapshot(state: &AppState) -> AppSnapshot {
    let transport = {
        let ctrl = state.controller.lock().await;
        ctrl.transport_info()
    };
    let status = state.status.lock().await.clone();
    let extras = state.extras.lock().await.clone();
    let config = state.config.lock().await.clone();
    let last_error = state.last_error.lock().await.clone();
    let busy_step = state.busy.lock().await.clone();
    AppSnapshot {
        status,
        extras,
        transport,
        config,
        last_error,
        busy: busy_step.is_some(),
        busy_step,
    }
}

async fn emit_snapshot(app: &AppHandle) {
    let state = app.state::<AppState>();
    let snap = build_snapshot(&state).await;
    let _ = app.emit("state-updated", &snap);
}

async fn set_busy(app: &AppHandle, step: Option<&str>) {
    let state = app.state::<AppState>();
    {
        let mut busy = state.busy.lock().await;
        *busy = step.map(|s| s.to_string());
    }
    let _ = app.emit(
        "operation-progress",
        OperationProgress {
            busy: step.is_some(),
            step: step.unwrap_or("").to_string(),
        },
    );
}

pub async fn refresh_internal(app: &AppHandle, rediscover: bool) -> AppSnapshot {
    let state = app.state::<AppState>();
    set_busy(app, Some("Reading monitor state…")).await;

    let (status, extras, err) = {
        let mut ctrl = state.controller.lock().await;
        if rediscover {
            ctrl.rediscover();
        }
        let st = ctrl.get_status().await;
        let ex = if st.is_some() {
            Some(ctrl.get_extras().await)
        } else {
            None
        };
        let err = if st.is_none() {
            ctrl.last_error().or_else(|| {
                Some("Couldn't read status from the G95NC monitor. Check power and cables.".into())
            })
        } else {
            None
        };
        (st, ex, err)
    };

    *state.status.lock().await = status;
    *state.extras.lock().await = extras;
    *state.last_error.lock().await = err;

    set_busy(app, None).await;
    let snap = build_snapshot(&state).await;
    let _ = app.emit("state-updated", &snap);
    snap
}

pub async fn apply_preset_by_id_internal(app: &AppHandle, preset_id: &str) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    let preset = {
        let cfg = state.config.lock().await;
        cfg.presets
            .iter()
            .find(|p| p.id == preset_id)
            .cloned()
            .ok_or_else(|| format!("Preset '{}' not found", preset_id))?
    };

    let _ = app.emit("preset-applying", ());
    apply_preset_internal(app, preset).await
}

async fn apply_preset_internal(app: &AppHandle, preset: Preset) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    let Ok(_running) = state.preset_running.try_lock() else {
        return Err("A preset is already being applied.".into());
    };
    *state.last_error.lock().await = None;
    set_busy(app, Some(&format!("Applying '{}'…", preset.name))).await;

    let result: Result<(), String> = async {
        let mut ctrl = state.controller.lock().await;
        let current = ctrl.get_status().await;

        let layout_changed = current.as_ref().map(|s| s.layout) != Some(preset.layout);
        if layout_changed {
            let app_clone = app.clone();
            ctrl.set_layout(preset.layout, |msg| {
                let _ = app_clone.emit(
                    "operation-progress",
                    OperationProgress {
                        busy: true,
                        step: msg.to_string(),
                    },
                );
            })
            .await?;

            // Wait for full status read after a layout switch before writing inputs.
            let _ = ctrl.get_status().await;
        }

        if preset.layout == Layout::Off {
            if let Some(&main_src) = preset.pane_sources.get(&PaneChannel::Pane1) {
                let needs_main = current
                    .as_ref()
                    .and_then(|s| s.pane_sources.get(&PaneChannel::Pane1).copied())
                    != Some(main_src)
                    || layout_changed;
                if needs_main {
                    let _ = app.emit(
                        "operation-progress",
                        OperationProgress {
                            busy: true,
                            step: format!("Switching input to {}…", main_src.label()),
                        },
                    );
                    ctrl.set_main_source(main_src).await?;
                }
            }
        } else {
            for (&channel, &source) in &preset.pane_sources {
                let already_matches = !layout_changed
                    && current
                        .as_ref()
                        .and_then(|s| s.pane_sources.get(&channel).copied())
                        == Some(source);
                if !already_matches {
                    let _ = app.emit(
                        "operation-progress",
                        OperationProgress {
                            busy: true,
                            step: format!(
                                "Setting pane {} to {}…",
                                channel.channel_index() + 1,
                                source.label()
                            ),
                        },
                    );
                    ctrl.set_pane_source(channel, source).await?;
                }
            }
        }

        if let Some(audio) = preset.audio_source {
            let _ = app.emit(
                "operation-progress",
                OperationProgress {
                    busy: true,
                    step: format!("Routing audio to pane {}…", audio + 1),
                },
            );
            ctrl.set_audio_source(audio).await?;
        }

        let known = state.extras.lock().await.clone();
        let set = &preset.settings;
        let pause = || tokio::time::sleep(Duration::from_millis(80));

        if let Some(mode) = set.picture_mode {
            if known.as_ref().and_then(|ex| ex.picture_mode) != Some(mode) {
                let _ = ctrl.set_picture_mode(mode);
                tokio::time::sleep(Duration::from_millis(300)).await;
            }
        }
        if let Some(level) = set.eye_saver.filter(|&v| v <= MAX_EYE_SAVER) {
            let _ = ctrl.set_level(VCP_EYE_SAVER, level);
            tokio::time::sleep(Duration::from_millis(200)).await;
        }

        if let Some(brightness) = preset.brightness {
            let _ = ctrl.set_brightness(brightness);
            pause().await;
        }

        let levels = [
            (VCP_CONTRAST, set.contrast, MAX_CONTRAST),
            (VCP_SHARPNESS, set.sharpness, MAX_SHARPNESS),
            (VCP_COLOUR_TONE, set.colour_tone, COLOUR_TONES.len() as u8 - 1),
            (VCP_BLACK_EQUALIZER, set.black_equalizer, MAX_BLACK_EQUALIZER),
            (VCP_RED_GAIN, set.red_gain, MAX_COLOUR_GAIN),
            (VCP_GREEN_GAIN, set.green_gain, MAX_COLOUR_GAIN),
            (VCP_BLUE_GAIN, set.blue_gain, MAX_COLOUR_GAIN),
            (VCP_SCREEN_SIZE, set.screen_size, SCREEN_SIZES.len() as u8 - 1),
            (VCP_AIM_POINT, set.aim_point, AIM_POINTS.len() as u8 - 1),
            (VCP_VOLUME, set.volume, MAX_VOLUME),
        ];
        for (code, value, max) in levels {
            if let Some(value) = value.filter(|&v| v <= max) {
                let _ = ctrl.set_level(code, value);
                pause().await;
            }
        }

        if let Some(muted) = set.muted {
            let _ = ctrl.set_muted(muted);
            pause().await;
        }

        let sync_known = known.as_ref().and_then(|ex| ex.adaptive_sync);
        if let Some(on) = set.adaptive_sync {
            if sync_known != Some(on) {
                let _ = ctrl.set_level(VCP_ADAPTIVE_SYNC, on as u8);
                if !on && set.response_time.is_some() {
                    tokio::time::sleep(Duration::from_secs(4)).await;
                }
            }
        }
        if let Some(value) = set.response_time {
            if set.adaptive_sync.or(sync_known) != Some(true) {
                let _ = ctrl.set_response_time(value);
                pause().await;
            }
        }

        if let Some(lighting) = &preset.lighting {
            let _ = ctrl.set_lighting_on(lighting.on);
            if lighting.on {
                if let Some(effect) = lighting.effect {
                    tokio::time::sleep(Duration::from_millis(120)).await;
                    let _ = ctrl.set_lighting_effect(effect);
                }
                if let Some(colour) = lighting.colour {
                    tokio::time::sleep(Duration::from_millis(120)).await;
                    let _ = ctrl.set_lighting_colour(colour);
                }
            }
        }

        Ok(())
    }
    .await;

    if let Err(err) = result {
        *state.last_error.lock().await = Some(err.clone());
        set_busy(app, None).await;
        emit_snapshot(app).await;
        return Err(err);
    }

    Ok(refresh_internal(app, false).await)
}

pub fn sync_hotkeys_internal(app: &AppHandle, config: &AppConfig) {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();

    for preset in &config.presets {
        let Some(hotkey) = preset.hotkey.as_ref().map(|s| s.trim()).filter(|s| !s.is_empty()) else {
            continue;
        };
        let preset_id = preset.id.clone();
        let app_handle = app.clone();
        let _ = gs.on_shortcut(hotkey, move |_app, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                let handle = app_handle.clone();
                let pid = preset_id.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = apply_preset_by_id_internal(&handle, &pid).await;
                });
            }
        });
    }
}

#[tauri::command]
pub async fn get_snapshot(state: State<'_, AppState>) -> Result<AppSnapshot, String> {
    Ok(build_snapshot(&state).await)
}

#[tauri::command]
pub async fn refresh_monitor(app: AppHandle, rediscover: Option<bool>) -> Result<AppSnapshot, String> {
    Ok(refresh_internal(&app, rediscover.unwrap_or(false)).await)
}

#[tauri::command]
pub async fn set_layout_cmd(app: AppHandle, layout: Layout) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    *state.last_error.lock().await = None;
    set_busy(&app, Some(&format!("Switching to {}…", layout.label()))).await;

    let res = {
        let mut ctrl = state.controller.lock().await;
        let app_clone = app.clone();
        ctrl.set_layout(layout, |msg| {
            let _ = app_clone.emit(
                "operation-progress",
                OperationProgress {
                    busy: true,
                    step: msg.to_string(),
                },
            );
        })
        .await
    };

    if let Err(err) = res {
        *state.last_error.lock().await = Some(err.clone());
        set_busy(&app, None).await;
        emit_snapshot(&app).await;
        return Err(err);
    }

    Ok(refresh_internal(&app, false).await)
}

#[tauri::command]
pub async fn set_pane_source_cmd(
    app: AppHandle,
    channel: PaneChannel,
    source: SourceCode,
) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    *state.last_error.lock().await = None;
    set_busy(
        &app,
        Some(&format!(
            "Switching pane {} to {}…",
            channel.channel_index() + 1,
            source.label()
        )),
    )
    .await;

    let res = {
        let mut ctrl = state.controller.lock().await;
        ctrl.set_pane_source(channel, source).await
    };

    if let Err(err) = res {
        *state.last_error.lock().await = Some(err.clone());
        set_busy(&app, None).await;
        emit_snapshot(&app).await;
        return Err(err);
    }

    Ok(refresh_internal(&app, false).await)
}

#[tauri::command]
pub async fn swap_panes_cmd(app: AppHandle) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    *state.last_error.lock().await = None;
    set_busy(&app, Some("Swapping panes…")).await;

    let res = {
        let mut ctrl = state.controller.lock().await;
        ctrl.swap_panes().await
    };

    if let Err(err) = res {
        *state.last_error.lock().await = Some(err.clone());
        set_busy(&app, None).await;
        emit_snapshot(&app).await;
        return Err(err);
    }

    Ok(refresh_internal(&app, false).await)
}

#[tauri::command]
pub async fn set_main_source_cmd(app: AppHandle, source: SourceCode) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    *state.last_error.lock().await = None;
    set_busy(&app, Some(&format!("Switching input to {}…", source.label()))).await;

    let res = {
        let mut ctrl = state.controller.lock().await;
        ctrl.set_main_source(source).await
    };

    if let Err(err) = res {
        *state.last_error.lock().await = Some(err.clone());
        set_busy(&app, None).await;
        emit_snapshot(&app).await;
        return Err(err);
    }

    tokio::time::sleep(Duration::from_millis(600)).await;
    Ok(refresh_internal(&app, false).await)
}

#[tauri::command]
pub async fn set_audio_source_cmd(app: AppHandle, audio_pane: u8) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    *state.last_error.lock().await = None;
    set_busy(&app, Some(&format!("Routing audio to pane {}…", audio_pane + 1))).await;

    let res = {
        let mut ctrl = state.controller.lock().await;
        ctrl.set_audio_source(audio_pane).await
    };

    if let Err(err) = res {
        *state.last_error.lock().await = Some(err.clone());
        set_busy(&app, None).await;
        emit_snapshot(&app).await;
        return Err(err);
    }

    Ok(refresh_internal(&app, false).await)
}

#[tauri::command]
pub async fn set_pip_inset_cmd(
    app: AppHandle,
    size: Option<u8>,
    position: Option<u8>,
) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    *state.last_error.lock().await = None;
    set_busy(&app, Some("Moving the PiP inset…")).await;

    let ok = {
        let mut ctrl = state.controller.lock().await;
        let mut ok = true;
        if let Some(size) = size {
            ok &= ctrl.set_pip_size(size);
            tokio::time::sleep(Duration::from_millis(1_200)).await;
        }
        if let Some(position) = position {
            ok &= ctrl.set_pip_position(position);
            tokio::time::sleep(Duration::from_millis(1_200)).await;
        }
        ok
    };

    if !ok {
        let err = "The monitor didn't accept the PiP inset change.".to_string();
        *state.last_error.lock().await = Some(err.clone());
        set_busy(&app, None).await;
        emit_snapshot(&app).await;
        return Err(err);
    }

    Ok(refresh_internal(&app, false).await)
}

#[tauri::command]
pub async fn apply_preset_cmd(app: AppHandle, preset_id: String) -> Result<AppSnapshot, String> {
    apply_preset_by_id_internal(&app, &preset_id).await
}

#[tauri::command]
pub async fn revert_status_cmd(
    app: AppHandle,
    previous: MonitorStatus,
) -> Result<AppSnapshot, String> {
    let synthetic = Preset {
        id: "revert".into(),
        name: "Previous display setup".into(),
        layout: previous.layout,
        pane_sources: previous.pane_sources,
        audio_source: Some(previous.audio_source),
        brightness: None,
        lighting: None,
        settings: Default::default(),
        hotkey: None,
        ask_to_keep: false,
        accent: "#38bdf8".into(),
    };
    apply_preset_internal(&app, synthetic).await
}

async fn set_level_internal(
    app: &AppHandle,
    code: u8,
    value: u8,
    what: &str,
    store: fn(&mut MonitorExtras, u8),
) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    let ok = {
        let mut ctrl = state.controller.lock().await;
        ctrl.set_level(code, value)
    };
    if !ok {
        return Err(format!("The monitor didn't accept the {} change.", what));
    }
    if let Some(ex) = state.extras.lock().await.as_mut() {
        store(ex, value);
    }
    let snap = build_snapshot(&state).await;
    let _ = app.emit("state-updated", &snap);
    Ok(snap)
}

#[tauri::command]
pub async fn set_brightness_cmd(app: AppHandle, value: u8) -> Result<AppSnapshot, String> {
    set_level_internal(
        &app,
        VCP_BRIGHTNESS,
        value.min(MAX_BRIGHTNESS),
        "brightness",
        |ex, v| ex.brightness = Some(v),
    )
    .await
}

#[tauri::command]
pub async fn set_contrast_cmd(app: AppHandle, value: u8) -> Result<AppSnapshot, String> {
    set_level_internal(
        &app,
        VCP_CONTRAST,
        value.min(MAX_CONTRAST),
        "contrast",
        |ex, v| ex.contrast = Some(v),
    )
    .await
}

#[tauri::command]
pub async fn set_volume_cmd(app: AppHandle, value: u8) -> Result<AppSnapshot, String> {
    set_level_internal(
        &app,
        VCP_VOLUME,
        value.min(MAX_VOLUME),
        "volume",
        |ex, v| ex.volume = Some(v),
    )
    .await
}

#[tauri::command]
pub async fn set_sharpness_cmd(app: AppHandle, value: u8) -> Result<AppSnapshot, String> {
    set_level_internal(
        &app,
        VCP_SHARPNESS,
        value.min(MAX_SHARPNESS),
        "sharpness",
        |ex, v| ex.sharpness = Some(v),
    )
    .await
}

#[tauri::command]
pub async fn set_colour_gain_cmd(
    app: AppHandle,
    channel: String,
    value: u8,
) -> Result<AppSnapshot, String> {
    let value = value.min(MAX_COLOUR_GAIN);
    match channel.as_str() {
        "red" => {
            set_level_internal(&app, VCP_RED_GAIN, value, "red gain", |ex, v| {
                ex.red_gain = Some(v)
            })
            .await
        }
        "green" => {
            set_level_internal(&app, VCP_GREEN_GAIN, value, "green gain", |ex, v| {
                ex.green_gain = Some(v)
            })
            .await
        }
        "blue" => {
            set_level_internal(&app, VCP_BLUE_GAIN, value, "blue gain", |ex, v| {
                ex.blue_gain = Some(v)
            })
            .await
        }
        _ => Err("Unknown colour channel.".into()),
    }
}

#[tauri::command]
pub async fn set_picture_mode_cmd(app: AppHandle, mode: u8) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    let ok = {
        let mut ctrl = state.controller.lock().await;
        ctrl.set_picture_mode(mode)
    };
    if !ok {
        return Err("The monitor didn't accept the picture mode change.".into());
    }
    if let Some(ex) = state.extras.lock().await.as_mut() {
        ex.picture_mode = Some(mode);
    }

    tokio::time::sleep(Duration::from_millis(300)).await;
    let fresh = {
        let mut ctrl = state.controller.lock().await;
        ctrl.get_picture_levels()
    };
    {
        let mut guard = state.extras.lock().await;
        let merged = match guard.take() {
            Some(old) => fresh.or_previous(old),
            None => fresh,
        };
        *guard = Some(merged);
    }
    let snap = build_snapshot(&state).await;
    let _ = app.emit("state-updated", &snap);
    Ok(snap)
}

#[tauri::command]
pub async fn set_black_equalizer_cmd(app: AppHandle, value: u8) -> Result<AppSnapshot, String> {
    set_level_internal(
        &app,
        VCP_BLACK_EQUALIZER,
        value.min(MAX_BLACK_EQUALIZER),
        "Black Equalizer",
        |ex, v| ex.black_equalizer = Some(v),
    )
    .await
}

#[tauri::command]
pub async fn set_colour_tone_cmd(app: AppHandle, tone: u8) -> Result<AppSnapshot, String> {
    if tone as usize >= COLOUR_TONES.len() {
        return Err("Unknown colour tone.".into());
    }
    set_level_internal(&app, VCP_COLOUR_TONE, tone, "colour tone", |ex, v| {
        ex.colour_tone = Some(v)
    })
    .await
}

#[tauri::command]
pub async fn set_aim_point_cmd(app: AppHandle, value: u8) -> Result<AppSnapshot, String> {
    if value > AIM_POINT_RESET_POSITION {
        return Err("Unknown aim point.".into());
    }
    set_level_internal(&app, VCP_AIM_POINT, value, "Virtual Aim Point", |ex, v| {
        if v != AIM_POINT_RESET_POSITION {
            ex.aim_point = Some(v);
        }
    })
    .await
}

#[tauri::command]
pub async fn set_screen_size_cmd(app: AppHandle, value: u8) -> Result<AppSnapshot, String> {
    if value as usize >= SCREEN_SIZES.len() {
        return Err("Unknown screen size.".into());
    }
    set_level_internal(&app, VCP_SCREEN_SIZE, value, "screen size", |ex, v| {
        ex.screen_size = Some(v)
    })
    .await
}

#[tauri::command]
pub async fn set_response_time_cmd(app: AppHandle, value: u8) -> Result<(), String> {
    let state = app.state::<AppState>();
    let mut ctrl = state.controller.lock().await;
    if ctrl.set_response_time(value) {
        Ok(())
    } else {
        Err("The monitor didn't accept the response time change.".into())
    }
}

#[tauri::command]
pub async fn set_eye_saver_cmd(app: AppHandle, level: u8) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    let level = level.min(MAX_EYE_SAVER);
    let (colour_tone, black_equalizer) = {
        let mut ctrl = state.controller.lock().await;
        if !ctrl.set_level(VCP_EYE_SAVER, level) {
            return Err("The monitor didn't accept the Eye Saver change.".into());
        }
        tokio::time::sleep(Duration::from_millis(500)).await;
        ctrl.read_eye_saver_dependents()
    };
    if let Some(ex) = state.extras.lock().await.as_mut() {
        ex.eye_saver = Some(level);
        ex.colour_tone = colour_tone;
        ex.black_equalizer = black_equalizer;
    }
    let snap = build_snapshot(&state).await;
    let _ = app.emit("state-updated", &snap);
    Ok(snap)
}

#[tauri::command]
pub async fn set_adaptive_sync_cmd(app: AppHandle, on: bool) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    let ok = {
        let mut ctrl = state.controller.lock().await;
        ctrl.set_level(VCP_ADAPTIVE_SYNC, on as u8)
    };
    if !ok {
        return Err("The monitor didn't accept the Adaptive-Sync change.".into());
    }
    if let Some(ex) = state.extras.lock().await.as_mut() {
        ex.adaptive_sync = Some(on);
    }
    let snap = build_snapshot(&state).await;
    let _ = app.emit("state-updated", &snap);
    Ok(snap)
}

#[tauri::command]
pub async fn set_muted_cmd(app: AppHandle, muted: bool) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    let ok = {
        let mut ctrl = state.controller.lock().await;
        ctrl.set_muted(muted)
    };
    if !ok {
        return Err("The monitor didn't accept the mute change.".into());
    }
    if let Some(ex) = state.extras.lock().await.as_mut() {
        ex.muted = Some(muted);
    }
    let snap = build_snapshot(&state).await;
    let _ = app.emit("state-updated", &snap);
    Ok(snap)
}

#[tauri::command]
pub async fn set_lighting_on_cmd(app: AppHandle, on: bool) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    let extras = {
        let mut ctrl = state.controller.lock().await;
        if !ctrl.set_lighting_on(on) {
            return Err("Failed to toggle Core Lighting.".into());
        }
        tokio::time::sleep(Duration::from_millis(150)).await;
        ctrl.get_extras().await
    };
    *state.extras.lock().await = Some(extras);
    let snap = build_snapshot(&state).await;
    let _ = app.emit("state-updated", &snap);
    Ok(snap)
}

#[tauri::command]
pub async fn set_lighting_effect_cmd(
    app: AppHandle,
    effect: LightingEffect,
) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    let extras = {
        let mut ctrl = state.controller.lock().await;
        if !ctrl.set_lighting_effect(effect) {
            return Err("Failed to change Core Lighting effect.".into());
        }
        tokio::time::sleep(Duration::from_millis(150)).await;
        ctrl.get_extras().await
    };
    *state.extras.lock().await = Some(extras);
    let snap = build_snapshot(&state).await;
    let _ = app.emit("state-updated", &snap);
    Ok(snap)
}

#[tauri::command]
pub async fn set_lighting_colour_cmd(app: AppHandle, colour: u8) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    let extras = {
        let mut ctrl = state.controller.lock().await;
        if !ctrl.set_lighting_colour(colour) {
            return Err("Failed to change Core Lighting colour.".into());
        }
        tokio::time::sleep(Duration::from_millis(150)).await;
        ctrl.get_extras().await
    };
    *state.extras.lock().await = Some(extras);
    let snap = build_snapshot(&state).await;
    let _ = app.emit("state-updated", &snap);
    Ok(snap)
}

#[tauri::command]
pub async fn save_preset_cmd(app: AppHandle, preset: Preset) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    let updated_cfg = {
        let mut cfg = state.config.lock().await;
        if let Some(existing) = cfg.presets.iter_mut().find(|p| p.id == preset.id) {
            *existing = preset;
        } else {
            cfg.presets.push(preset);
        }
        save_config(&cfg)?;
        cfg.clone()
    };
    rebuild_tray_menu(&app, &updated_cfg);
    sync_hotkeys_internal(&app, &updated_cfg);
    let snap = build_snapshot(&state).await;
    let _ = app.emit("state-updated", &snap);
    Ok(snap)
}

#[tauri::command]
pub async fn delete_preset_cmd(app: AppHandle, preset_id: String) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    let updated_cfg = {
        let mut cfg = state.config.lock().await;
        cfg.presets.retain(|p| p.id != preset_id);
        save_config(&cfg)?;
        cfg.clone()
    };
    rebuild_tray_menu(&app, &updated_cfg);
    sync_hotkeys_internal(&app, &updated_cfg);
    let snap = build_snapshot(&state).await;
    let _ = app.emit("state-updated", &snap);
    Ok(snap)
}

#[tauri::command]
pub async fn reorder_presets_cmd(app: AppHandle, ids: Vec<String>) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    let updated_cfg = {
        let mut cfg = state.config.lock().await;
        let mut reordered = Vec::with_capacity(cfg.presets.len());
        for id in ids {
            if let Some(pos) = cfg.presets.iter().position(|p| p.id == id) {
                reordered.push(cfg.presets.remove(pos));
            }
        }
        reordered.extend(cfg.presets.drain(..));
        cfg.presets = reordered;
        save_config(&cfg)?;
        cfg.clone()
    };
    rebuild_tray_menu(&app, &updated_cfg);
    let snap = build_snapshot(&state).await;
    let _ = app.emit("state-updated", &snap);
    Ok(snap)
}

#[tauri::command]
pub async fn update_input_aliases_cmd(
    app: AppHandle,
    aliases: BTreeMap<SourceCode, InputAlias>,
) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    {
        let mut cfg = state.config.lock().await;
        cfg.input_aliases = aliases;
        save_config(&cfg)?;
    }
    let snap = build_snapshot(&state).await;
    let _ = app.emit("state-updated", &snap);
    Ok(snap)
}

#[tauri::command]
pub async fn save_settings_cmd(app: AppHandle, config: AppConfig) -> Result<AppSnapshot, String> {
    let state = app.state::<AppState>();
    {
        let mut ctrl = state.controller.lock().await;
        ctrl.update_cli_paths(&config.ddcutil_path, &config.betterdisplaycli_path);
    }
    {
        let mut cfg = state.config.lock().await;
        *cfg = config.clone();
        save_config(&cfg)?;
    }
    rebuild_tray_menu(&app, &config);
    sync_hotkeys_internal(&app, &config);
    let snap = build_snapshot(&state).await;
    let _ = app.emit("state-updated", &snap);
    Ok(snap)
}

#[tauri::command]
pub async fn probe_debug_vcps_cmd(app: AppHandle) -> Result<Vec<VcpDebugEntry>, String> {
    let state = app.state::<AppState>();
    set_busy(&app, Some("Scanning VCP codes (read-only)…")).await;
    let entries = {
        let mut ctrl = state.controller.lock().await;
        ctrl.probe_debug_vcps()
    };
    set_busy(&app, None).await;
    Ok(entries)
}

#[tauri::command]
pub fn open_main_window_cmd(app: AppHandle) {
    show_main_window(&app);
}

#[tauri::command]
pub fn hide_flyout_cmd(app: AppHandle) {
    hide_flyout_window(&app);
}

#[tauri::command]
pub async fn clear_error_cmd(app: AppHandle) {
    let state = app.state::<AppState>();
    *state.last_error.lock().await = None;
    emit_snapshot(&app).await;
}
