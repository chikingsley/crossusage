//! Window placement for tray-style popovers on Windows / Linux.
//!
//! **Linux (AppIndicator):** tray icon events often never populate `tauri-plugin-positioner`'s
//! internal state before the user opens the menu, and the plugin **panics** with
//! `"Tray position not set"` for `TrayCenter`. We **do not** use `TrayCenter` on Linux.
//!
//! **Windows:** Anchor the tray flyout cleanly in the bottom-right corner of the active
//! monitor's work area (`monitor.work_area()`, excluding the taskbar).
//!
//! Call [`move_main_near_tray`] only **after** [`WebviewWindow::show`](tauri::WebviewWindow::show)
//! so `current_monitor()` is usually available.

use tauri::{AppHandle, Manager};

#[cfg(target_os = "linux")]
use gtk::gdk::{self, prelude::*};
#[cfg(any(target_os = "linux", target_os = "windows"))]
use tauri::{PhysicalPosition, Runtime, WebviewWindow};

#[cfg(any(target_os = "windows", test))]
pub fn compute_bottom_right_position(
    work_x: i32,
    work_y: i32,
    work_w: i32,
    work_h: i32,
    win_w: i32,
    win_h: i32,
    margin: i32,
) -> (i32, i32) {
    let min_x = work_x + margin;
    let min_y = work_y + margin;
    let x = (work_x + work_w - win_w - margin).max(min_x);
    let y = (work_y + work_h - win_h - margin).max(min_y);
    (x, y)
}

/// Move the main window using monitor/tray geometry constrained to the work area.
/// Must run **after** `show()`.
pub fn move_main_near_tray(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };

    #[cfg(target_os = "linux")]
    {
        if window.current_monitor().ok().flatten().is_none() {
            log::debug!("popover: no current monitor; centering");
            let _ = window.center();
            return;
        }
        place_linux_pointer_popover(&window);
    }

    #[cfg(target_os = "windows")]
    place_windows_bottom_right_flyout(&window);
}

/// Linux AppIndicator does not reliably expose tray geometry, so anchor the popover near the
/// current pointer/menu position and clamp it to the monitor work area.
#[cfg(target_os = "linux")]
fn place_linux_pointer_popover<R: Runtime>(window: &WebviewWindow<R>) {
    let Ok(outer) = window.outer_size() else {
        let _ = window.center();
        return;
    };

    let Some(display) = gdk::Display::default() else {
        log::debug!("popover: no GDK display; centering");
        let _ = window.center();
        return;
    };

    let Some(pointer) = display.default_seat().and_then(|seat| seat.pointer()) else {
        log::debug!("popover: no pointer device; centering");
        let _ = window.center();
        return;
    };

    let (_, pointer_x, pointer_y) = pointer.position();
    let Some(monitor) = display.monitor_at_point(pointer_x, pointer_y) else {
        log::debug!("popover: no monitor at pointer; centering");
        let _ = window.center();
        return;
    };

    let workarea = monitor.workarea();
    let margin = 12i32;
    let width = outer.width as i32;
    let height = outer.height as i32;
    let min_x = workarea.x() + margin;
    let max_x = workarea.x() + workarea.width() - width - margin;
    let x = (pointer_x - (width / 2)).clamp(min_x, max_x.max(min_x));

    let workarea_mid_y = workarea.y() + (workarea.height() / 2);
    let prefer_top_anchor = pointer_y <= workarea_mid_y;
    let y = if prefer_top_anchor {
        workarea.y() + margin
    } else {
        workarea.y() + workarea.height() - height - margin
    };

    let _ = window.set_position(PhysicalPosition::new(x, y));
}

/// Windows tray flyout: pin the frameless panel to the bottom-right corner of
/// the active monitor's work area (just above the Windows taskbar).
#[cfg(target_os = "windows")]
fn place_windows_bottom_right_flyout<R: Runtime>(window: &WebviewWindow<R>) {
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten());
    let size = window.outer_size().or_else(|_| window.inner_size());
    match (monitor, size) {
        (Some(monitor), Ok(win_size)) => {
            let work = monitor.work_area();
            let margin = (12.0 * monitor.scale_factor()).round().max(8.0) as i32;
            let (x, y) = compute_bottom_right_position(
                work.position.x,
                work.position.y,
                work.size.width as i32,
                work.size.height as i32,
                win_size.width as i32,
                win_size.height as i32,
                margin,
            );
            let _ = window.set_position(PhysicalPosition::new(x, y));
        }
        _ => {
            let _ = window.center();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::compute_bottom_right_position;

    #[test]
    fn positions_flush_to_bottom_right_above_taskbar() {
        let (x, y) = compute_bottom_right_position(0, 0, 1920, 1032, 420, 520, 12);
        assert_eq!(x, 1920 - 420 - 12);
        assert_eq!(y, 1032 - 520 - 12);
    }

    #[test]
    fn accounts_for_scaled_dpi_and_secondary_monitor_origin() {
        let (x, y) = compute_bottom_right_position(1920, 100, 2560, 1392, 630, 780, 18);
        assert_eq!(x, 1920 + 2560 - 630 - 18);
        assert_eq!(y, 100 + 1392 - 780 - 18);
    }

    #[test]
    fn clamps_when_window_exceeds_work_area() {
        let (x, y) = compute_bottom_right_position(0, 0, 400, 300, 500, 400, 12);
        assert_eq!(x, 12);
        assert_eq!(y, 12);
    }
}
