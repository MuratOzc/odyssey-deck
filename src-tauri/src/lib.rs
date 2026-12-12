pub mod backends;
pub mod commands;
pub mod config;
pub mod protocol;
pub mod tray;

use tauri::{Manager, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;

use crate::commands::{
    apply_preset_cmd, clear_error_cmd, delete_preset_cmd, get_snapshot, hide_flyout_cmd,
    open_main_window_cmd, probe_debug_vcps_cmd, refresh_internal, refresh_monitor,
    reorder_presets_cmd, revert_status_cmd, save_preset_cmd, save_settings_cmd,
    set_audio_source_cmd, set_brightness_cmd, set_contrast_cmd, set_volume_cmd, set_sharpness_cmd, set_colour_gain_cmd, set_muted_cmd, set_picture_mode_cmd, set_black_equalizer_cmd, set_eye_saver_cmd, set_colour_tone_cmd, set_aim_point_cmd, set_aim_position_cmd, set_response_time_cmd, set_screen_size_cmd, set_adaptive_sync_cmd, swap_panes_cmd, set_pip_inset_cmd, set_layout_cmd, set_lighting_colour_cmd,
    set_lighting_effect_cmd, set_lighting_on_cmd, set_main_source_cmd, set_pane_source_cmd,
    sync_hotkeys_internal, update_input_aliases_cmd, AppState,
};
use crate::config::load_config;
use crate::tray::{record_flyout_blur, setup_tray, show_main_window};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let initial_config = load_config();
    let app_state = AppState::new(initial_config.clone());

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(app_state)
        .setup(move |app| {
            let handle = app.handle().clone();
            setup_tray(&handle, &initial_config)?;
            sync_hotkeys_internal(&handle, &initial_config);

            // If launched with --minimized (e.g. start at login), keep main window hidden in tray.
            let launched_minimized = std::env::args().any(|a| a == "--minimized");
            if launched_minimized {
                if let Some(main_win) = app.get_webview_window("main") {
                    let _ = main_win.hide();
                }
            }

            // Intercept close on main window (close-to-tray) and blur on flyout window.
            if let Some(main_win) = app.get_webview_window("main") {
                let h = handle.clone();
                let main_clone = main_win.clone();
                main_win.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        let state = h.state::<AppState>();
                        let close_to_tray = state
                            .config
                            .try_lock()
                            .map(|c| c.close_to_tray)
                            .unwrap_or(true);
                        if close_to_tray {
                            api.prevent_close();
                            let _ = main_clone.hide();
                        }
                    }
                });
            }

            if let Some(flyout_win) = app.get_webview_window("flyout") {
                let flyout_clone = flyout_win.clone();
                flyout_win.on_window_event(move |event| {
                    if let WindowEvent::Focused(false) = event {
                        record_flyout_blur();
                        let _ = flyout_clone.hide();
                    }
                });
            }

            // Kick off an initial non-blocking monitor status fetch on startup.
            let startup_handle = handle.clone();
            tauri::async_runtime::spawn(async move {
                let _ = refresh_internal(&startup_handle, false).await;
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_snapshot,
            refresh_monitor,
            set_layout_cmd,
            set_pane_source_cmd,
            set_main_source_cmd,
            set_audio_source_cmd,
            apply_preset_cmd,
            revert_status_cmd,
            set_brightness_cmd,
            set_contrast_cmd,
            set_volume_cmd,
            set_sharpness_cmd,
            set_colour_gain_cmd,
            set_muted_cmd,
            set_picture_mode_cmd,
            set_black_equalizer_cmd,
            set_eye_saver_cmd,
            set_colour_tone_cmd,
            set_aim_point_cmd,
            set_aim_position_cmd,
            set_response_time_cmd,
            set_screen_size_cmd,
            set_adaptive_sync_cmd,
            swap_panes_cmd,
            set_pip_inset_cmd,
            set_lighting_on_cmd,
            set_lighting_effect_cmd,
            set_lighting_colour_cmd,
            save_preset_cmd,
            delete_preset_cmd,
            reorder_presets_cmd,
            update_input_aliases_cmd,
            save_settings_cmd,
            probe_debug_vcps_cmd,
            open_main_window_cmd,
            hide_flyout_cmd,
            clear_error_cmd,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Odyssey Deck");
}
