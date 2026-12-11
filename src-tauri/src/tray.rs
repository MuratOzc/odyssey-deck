use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Rect};

use crate::commands::{apply_preset_by_id_internal, refresh_internal};
use crate::config::AppConfig;

pub const TRAY_ID: &str = "odyssey-deck-tray";
static LAST_FLYOUT_BLUR_MS: AtomicU64 = AtomicU64::new(0);

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn record_flyout_blur() {
    LAST_FLYOUT_BLUR_MS.store(now_ms(), Ordering::SeqCst);
}

pub fn setup_tray(app: &AppHandle, config: &AppConfig) -> tauri::Result<()> {
    let icon = Image::from_bytes(include_bytes!("../icons/32x32.png"))?;
    let menu = build_tray_menu(app, config)?;

    TrayIconBuilder::with_id(TRAY_ID)
        .icon(icon)
        .tooltip("Odyssey Deck — G95NC Controller")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            let id = event.id().as_ref().to_string();
            match id.as_str() {
                "open-main" => show_main_window(app),
                "open-flyout" => toggle_flyout(app, None),
                "refresh" => {
                    let handle = app.clone();
                    tauri::async_runtime::spawn(async move {
                        let _ = refresh_internal(&handle, true).await;
                    });
                }
                "quit" => {
                    app.exit(0);
                }
                other => {
                    if let Some(preset_id) = other.strip_prefix("preset:") {
                        let handle = app.clone();
                        let pid = preset_id.to_string();
                        tauri::async_runtime::spawn(async move {
                            let _ = apply_preset_by_id_internal(&handle, &pid).await;
                        });
                    }
                }
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                rect,
                ..
            } = event
            {
                // Avoid instant reopen if the click itself just blurred & hid the flyout.
                let elapsed = now_ms().saturating_sub(LAST_FLYOUT_BLUR_MS.load(Ordering::SeqCst));
                if elapsed < 220 {
                    return;
                }
                toggle_flyout(tray.app_handle(), Some(rect));
            }
        })
        .build(app)?;

    Ok(())
}

pub fn rebuild_tray_menu(app: &AppHandle, config: &AppConfig) {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        if let Ok(menu) = build_tray_menu(app, config) {
            let _ = tray.set_menu(Some(menu));
        }
    }
}

fn build_tray_menu(app: &AppHandle, config: &AppConfig) -> tauri::Result<Menu<tauri::Wry>> {
    let menu = Menu::new(app)?;

    let open_flyout = MenuItem::with_id(app, "open-flyout", "Quick Flyout", true, None::<&str>)?;
    let open_main = MenuItem::with_id(app, "open-main", "Open Odyssey Deck", true, None::<&str>)?;
    menu.append(&open_flyout)?;
    menu.append(&open_main)?;
    menu.append(&PredefinedMenuItem::separator(app)?)?;

    if !config.presets.is_empty() {
        for preset in &config.presets {
            let title = match &preset.hotkey {
                Some(hk) if !hk.is_empty() => format!("{}  ({})", preset.name, hk),
                _ => preset.name.clone(),
            };
            let item = MenuItem::with_id(
                app,
                format!("preset:{}", preset.id),
                title,
                true,
                None::<&str>,
            )?;
            menu.append(&item)?;
        }
        menu.append(&PredefinedMenuItem::separator(app)?)?;
    }

    let refresh = MenuItem::with_id(app, "refresh", "Refresh Monitor", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Odyssey Deck", true, None::<&str>)?;
    menu.append(&refresh)?;
    menu.append(&quit)?;
    Ok(menu)
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(flyout) = app.get_webview_window("flyout") {
        let _ = flyout.hide();
    }
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

pub fn hide_flyout_window(app: &AppHandle) {
    if let Some(flyout) = app.get_webview_window("flyout") {
        let _ = flyout.hide();
    }
}

pub fn toggle_flyout(app: &AppHandle, tray_rect: Option<Rect>) {
    let Some(flyout) = app.get_webview_window("flyout") else {
        return;
    };

    if flyout.is_visible().unwrap_or(false) {
        let _ = flyout.hide();
        return;
    }

    position_flyout(&flyout, tray_rect);
    let _ = flyout.show();
    let _ = flyout.set_focus();
    let _ = app.emit("flyout-opened", ());
}

fn position_flyout(flyout: &tauri::WebviewWindow, tray_rect: Option<Rect>) {
    let win_size: PhysicalSize<u32> = flyout
        .outer_size()
        .unwrap_or(PhysicalSize::new(410, 580));

    let monitor = flyout
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| flyout.primary_monitor().ok().flatten());

    let Some(monitor) = monitor else {
        return;
    };

    let work = monitor.work_area();
    let work_x = work.position.x;
    let work_y = work.position.y;
    let work_w = work.size.width as i32;
    let work_h = work.size.height as i32;
    let margin = 12i32;

    let (target_x, target_y) = if let Some(rect) = tray_rect {
        let scale = monitor.scale_factor();
        let rx = match rect.position {
            tauri::Position::Physical(p) => p.x,
            tauri::Position::Logical(p) => (p.x * scale) as i32,
        };
        let ry = match rect.position {
            tauri::Position::Physical(p) => p.y,
            tauri::Position::Logical(p) => (p.y * scale) as i32,
        };
        let rw = match rect.size {
            tauri::Size::Physical(s) => s.width as i32,
            tauri::Size::Logical(s) => (s.width * scale) as i32,
        };
        let rh = match rect.size {
            tauri::Size::Physical(s) => s.height as i32,
            tauri::Size::Logical(s) => (s.height * scale) as i32,
        };

        let centered_x = rx + rw / 2 - (win_size.width as i32) / 2;
        let clamped_x = centered_x.clamp(
            work_x + margin,
            (work_x + work_w - win_size.width as i32 - margin).max(work_x + margin),
        );

        // If tray is near the bottom (Windows), anchor above taskbar; if near top (macOS), below menu bar.
        let y = if ry > work_y + work_h / 2 {
            (work_y + work_h - win_size.height as i32 - margin).max(work_y + margin)
        } else {
            (ry + rh + margin).min(work_y + work_h - win_size.height as i32 - margin)
        };
        (clamped_x, y)
    } else {
        // Fallback: bottom-right of work area (or top-right on macOS).
        let x = (work_x + work_w - win_size.width as i32 - margin).max(work_x + margin);
        let y = if cfg!(target_os = "macos") {
            work_y + margin
        } else {
            (work_y + work_h - win_size.height as i32 - margin).max(work_y + margin)
        };
        (x, y)
    };

    let _ = flyout.set_position(PhysicalPosition::new(target_x, target_y));
}
