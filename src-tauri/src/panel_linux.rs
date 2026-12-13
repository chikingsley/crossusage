use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Manager};

use crate::popover_platform;

static HAS_ANCHORED: AtomicBool = AtomicBool::new(false);

fn should_anchor_on_show() -> bool {
    let was_anchored = HAS_ANCHORED.swap(true, Ordering::SeqCst);
    !crate::panel_is_pinned() || !was_anchored
}

pub fn apply_pinned(app_handle: &AppHandle, pinned: bool) {
    if let Some(window) = app_handle.get_webview_window("main") {
        let _ = window.set_always_on_top(pinned);
        if !pinned && !window.is_visible().unwrap_or(false) {
            HAS_ANCHORED.store(false, Ordering::SeqCst);
        }
    } else if !pinned {
        HAS_ANCHORED.store(false, Ordering::SeqCst);
    }
}

/// Show the panel anchored to the tray when geometry is known; otherwise centered.
pub fn show_panel(app_handle: &AppHandle) {
    if let Some(window) = app_handle.get_webview_window("main") {
        // `tauri-plugin-positioner` needs a current monitor; that is only reliable after `show()`.
        let _ = window.show();
        if should_anchor_on_show() {
            popover_platform::move_main_near_tray(app_handle);
        }
        let _ = window.set_focus();
        crate::emit_panel_visibility(app_handle, true);
    }
}

/// Toggle panel visibility (global shortcut).
pub fn toggle_panel(app_handle: &AppHandle) {
    if let Some(window) = app_handle.get_webview_window("main") {
        if window.is_visible().unwrap_or(false) {
            log::debug!("toggle_panel: hiding window");
            let _ = window.hide();
            crate::emit_panel_visibility(app_handle, false);
        } else {
            log::debug!("toggle_panel: showing window");
            let _ = window.show();
            if should_anchor_on_show() {
                popover_platform::move_main_near_tray(app_handle);
            }
            let _ = window.set_focus();
            crate::emit_panel_visibility(app_handle, true);
        }
    }
}

pub fn init(app_handle: &tauri::AppHandle) -> tauri::Result<()> {
    if let Some(window) = app_handle.get_webview_window("main") {
        // Native window chrome (title bar, taskbar entry, minimize) — not frameless popover.
        let _ = window.set_decorations(true);
        let _ = window.set_skip_taskbar(false);
        let _ = window.set_always_on_top(crate::panel_is_pinned());
        let _ = window.set_shadow(true);
        let _ = window.set_minimizable(true);
        let _ = window.set_maximizable(true);
        let _ = window.set_closable(true);
        let _ = window.set_resizable(true);
        let _ = window.set_min_size(Some(tauri::Size::Logical(tauri::LogicalSize {
            width: 400.0,
            height: 480.0,
        })));
        let _ = window.set_size(tauri::Size::Logical(tauri::LogicalSize {
            width: 600.0,
            height: 800.0,
        }));

        let handle = app_handle.clone();
        window.on_window_event(move |event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                if let Some(w) = handle.get_webview_window("main") {
                    let _ = w.hide();
                }
                crate::emit_panel_visibility(&handle, false);
            }
        });
    }

    Ok(())
}
