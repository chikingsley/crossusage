use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};

use crate::popover_platform;

static HAS_ANCHORED: AtomicBool = AtomicBool::new(false);
static LAST_SHOWN_AT: OnceLock<Mutex<Option<Instant>>> = OnceLock::new();
static LAST_BLUR_HIDDEN_AT: OnceLock<Mutex<Option<Instant>>> = OnceLock::new();

fn last_shown_lock() -> &'static Mutex<Option<Instant>> {
    LAST_SHOWN_AT.get_or_init(|| Mutex::new(None))
}

fn last_blur_hidden_lock() -> &'static Mutex<Option<Instant>> {
    LAST_BLUR_HIDDEN_AT.get_or_init(|| Mutex::new(None))
}

fn mark_shown_now() {
    if let Ok(mut guard) = last_shown_lock().lock() {
        *guard = Some(Instant::now());
    }
    if let Ok(mut guard) = last_blur_hidden_lock().lock() {
        *guard = None;
    }
}

fn recently_shown(window_ms: u64) -> bool {
    last_shown_lock()
        .lock()
        .ok()
        .and_then(|g| *g)
        .is_some_and(|ts| ts.elapsed() < Duration::from_millis(window_ms))
}

fn consume_recent_blur_hide(window_ms: u64) -> bool {
    let Ok(mut guard) = last_blur_hidden_lock().lock() else {
        return false;
    };
    let recent = guard
        .as_ref()
        .is_some_and(|ts| ts.elapsed() < Duration::from_millis(window_ms));
    if recent {
        *guard = None;
    }
    recent
}

fn should_anchor_on_show() -> bool {
    let was_anchored = HAS_ANCHORED.swap(true, Ordering::SeqCst);
    !crate::panel_is_pinned() || !was_anchored
}

pub fn apply_pinned(app_handle: &AppHandle, pinned: bool) {
    if !pinned {
        if let Some(window) = app_handle.get_webview_window("main")
            && window.is_visible().unwrap_or(false)
        {
            popover_platform::move_main_near_tray(app_handle);
            HAS_ANCHORED.store(true, Ordering::SeqCst);
        } else {
            HAS_ANCHORED.store(false, Ordering::SeqCst);
        }
    }
}

fn show_and_anchor(app_handle: &AppHandle, window: &tauri::WebviewWindow) {
    mark_shown_now();
    let _ = window.show();
    if should_anchor_on_show() {
        popover_platform::move_main_near_tray(app_handle);
    }
    let _ = window.set_focus();
    crate::emit_panel_visibility(app_handle, true);
}

/// Show the panel pinned to the bottom-right tray corner.
pub fn show_panel(app_handle: &AppHandle) {
    if let Some(window) = app_handle.get_webview_window("main") {
        show_and_anchor(app_handle, &window);
    }
}

/// Toggle tray flyout visibility. Absorbs quick blur-hide races when clicking the tray icon.
pub fn toggle_panel(app_handle: &AppHandle) {
    if let Some(window) = app_handle.get_webview_window("main") {
        if window.is_visible().unwrap_or(false) {
            log::debug!("toggle_panel: hiding window");
            let _ = window.hide();
            crate::emit_panel_visibility(app_handle, false);
        } else if consume_recent_blur_hide(300) {
            log::debug!("toggle_panel: suppressed reopen right after blur-hide");
        } else {
            log::debug!("toggle_panel: showing window");
            show_and_anchor(app_handle, &window);
        }
    }
}

pub fn init(app_handle: &tauri::AppHandle) -> tauri::Result<()> {
    if let Some(window) = app_handle.get_webview_window("main") {
        // Frameless bottom-right tray flyout on Windows.
        let _ = window.set_decorations(false);
        let _ = window.set_skip_taskbar(true);
        let _ = window.set_always_on_top(true);
        let _ = window.set_resizable(false);
        let _ = window.set_shadow(true);
        let _ = window.set_min_size(Some(tauri::Size::Logical(tauri::LogicalSize {
            width: 340.0,
            height: 260.0,
        })));
        let _ = window.set_size(tauri::Size::Logical(tauri::LogicalSize {
            width: 420.0,
            height: 520.0,
        }));

        let handle = app_handle.clone();
        window.on_window_event(move |event| match event {
            tauri::WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                if let Some(w) = handle.get_webview_window("main") {
                    let _ = w.hide();
                }
                crate::emit_panel_visibility(&handle, false);
            }
            tauri::WindowEvent::Resized(_) => {
                if !crate::panel_is_pinned()
                    && let Some(w) = handle.get_webview_window("main")
                    && w.is_visible().unwrap_or(false)
                {
                    popover_platform::move_main_near_tray(&handle);
                }
            }
            tauri::WindowEvent::Focused(false) => {
                if crate::panel_is_pinned() || recently_shown(200) {
                    return;
                }
                if let Ok(mut guard) = last_blur_hidden_lock().lock() {
                    *guard = Some(Instant::now());
                }
                if let Some(w) = handle.get_webview_window("main") {
                    let _ = w.hide();
                }
                crate::emit_panel_visibility(&handle, false);
            }
            _ => {}
        });
    }

    Ok(())
}
