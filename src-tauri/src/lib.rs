pub mod models;
pub mod monitor;
pub mod shared;
pub mod windows;

use std::path::PathBuf;
use std::sync::Arc;

use tauri::image::Image;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, TrayIconBuilder, TrayIconEvent};
use tauri::{Manager, WindowEvent};
use tauri_plugin_notification::NotificationExt;

use crate::models::{ActivitySnapshot, MonitorPolicy, ProcessInfo};
use crate::shared::AppShared;

#[tauri::command]
fn set_monitor_policy(state: tauri::State<'_, Arc<AppShared>>, policy: MonitorPolicy) {
    *state.policy.write().expect("policy lock") = Some(policy);
}

#[tauri::command]
fn get_active_window(state: tauri::State<'_, Arc<AppShared>>) -> Option<ActivitySnapshot> {
    monitor::current_activity_snapshot(state.inner())
}

#[tauri::command]
fn list_user_processes() -> Vec<ProcessInfo> {
    #[cfg(windows)]
    {
        windows::list_user_processes()
    }

    #[cfg(not(windows))]
    {
        Vec::new()
    }
}

#[tauri::command]
fn send_session_notification(app: tauri::AppHandle, kind: String) {
    monitor::notify_session_event(&app, &kind);
}

#[tauri::command]
fn send_test_notification(app: tauri::AppHandle, language: String) {
    monitor::notify_test_event(&app, &language);
}

#[tauri::command]
fn set_notification_theme(theme: String) {
    monitor::set_notification_theme(&theme);
}

#[tauri::command]
fn set_notification_language(language: String) {
    monitor::set_notification_language(&language);
}

fn theme_icon_path(app: &tauri::AppHandle, theme: &str, size: &str) -> PathBuf {
    let relative = if theme == "light" {
        PathBuf::from("icons").join("white").join(size)
    } else {
        PathBuf::from("icons").join(size)
    };

    if let Ok(resource_dir) = app.path().resource_dir() {
        let bundled = resource_dir.join(&relative);
        if bundled.exists() {
            return bundled;
        }
    }

    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(relative)
}

#[tauri::command]
fn set_app_theme_icon(app: tauri::AppHandle, theme: String) -> Result<(), String> {
    let window_icon = Image::from_path(theme_icon_path(&app, &theme, "256x256.png"))
        .map_err(|error| error.to_string())?;
    let tray_icon = Image::from_path(theme_icon_path(&app, &theme, "32x32.png"))
        .map_err(|error| error.to_string())?;

    if let Some(window) = app.get_webview_window("main") {
        window
            .set_icon(window_icon)
            .map_err(|error| error.to_string())?;
    }

    if let Some(tray) = app.tray_by_id("main") {
        tray.set_icon(Some(tray_icon))
            .map_err(|error| error.to_string())?;
    }

    Ok(())
}

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

pub fn run_gui() {
    let shared = Arc::new(AppShared::new());
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(shared.clone())
        .invoke_handler(tauri::generate_handler![
            set_monitor_policy,
            get_active_window,
            list_user_processes,
            send_session_notification,
            send_test_notification,
            set_notification_theme,
            set_notification_language,
            set_app_theme_icon
        ])
        .setup(move |app| {
            let _ = app.notification().request_permission();
            let show_item = MenuItem::with_id(app, "show", "Открыть", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
            let tray_menu = Menu::with_items(app, &[&show_item, &quit_item])?;
            let mut tray_builder = TrayIconBuilder::with_id("main")
                .tooltip("Focus Guard / Antislop")
                .menu(&tray_menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "show" => show_main_window(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| match event {
                    TrayIconEvent::Click {
                        button: MouseButton::Left,
                        ..
                    }
                    | TrayIconEvent::DoubleClick {
                        button: MouseButton::Left,
                        ..
                    } => show_main_window(tray.app_handle()),
                    _ => {}
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }

            let tray = tray_builder.build(app)?;
            app.manage(tray);

            if let Some(window) = app.get_webview_window("main") {
                let window_to_hide = window.clone();
                window.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = window_to_hide.hide();
                    }
                });
            }
            monitor::spawn_monitor_loop(app.handle().clone(), shared.clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Focus Guard");
}
