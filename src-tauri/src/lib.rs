use serde::{Deserialize, Serialize};
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Emitter, Manager,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DesktopPrefsPayload {
    pub floating_assistant_visible: Option<bool>,
    pub floating_always_on_top: Option<bool>,
    pub launch_on_startup: Option<bool>,
}

/// Configurable AI provider abstraction in Rust so Gemini or future providers
/// sit strictly behind backend / IPC boundaries without exposing keys to WebView JS.
pub trait AiTeachingProvider: Send + Sync {
    fn provider_name(&self) -> &'static str;
    fn endpoint_base(&self) -> &'static str;
}

pub struct GeminiBackendProvider;

impl AiTeachingProvider for GeminiBackendProvider {
    fn provider_name(&self) -> &'static str {
        "gemini"
    }
    fn endpoint_base(&self) -> &'static str {
        "http://127.0.0.1:3000/api"
    }
}

#[tauri::command]
fn toggle_fullscreen(window: tauri::WebviewWindow) -> Result<bool, String> {
    let current = window.is_fullscreen().map_err(|e| e.to_string())?;
    window.set_fullscreen(!current).map_err(|e| e.to_string())?;
    Ok(!current)
}

#[tauri::command]
fn toggle_floating_meera(app: tauri::AppHandle, visible: bool) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("floating-meera") {
        if visible {
            win.show().map_err(|e| e.to_string())?;
        } else {
            win.hide().map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[tauri::command]
fn sync_desktop_preferences(
    app: tauri::AppHandle,
    prefs: serde_json::Value,
) -> Result<(), String> {
    if let Some(visible) = prefs
        .get("floatingAssistantVisible")
        .and_then(|v| v.as_bool())
    {
        let _ = toggle_floating_meera(app.clone(), visible);
    }
    if let Some(on_top) = prefs
        .get("floatingAlwaysOnTop")
        .and_then(|v| v.as_bool())
    {
        if let Some(win) = app.get_webview_window("floating-meera") {
            let _ = win.set_always_on_top(on_top);
        }
    }
    Ok(())
}

#[tauri::command]
fn save_local_lesson_state(app: tauri::AppHandle, snapshot: serde_json::Value) -> Result<(), String> {
    app.emit("lesson-snapshot-saved", snapshot)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn open_main_classroom(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.show();
        let _ = main_win.unminimize();
        main_win.set_focus().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn trigger_floating_raise_hand(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.show();
        let _ = main_win.unminimize();
        let _ = main_win.set_focus();
    }
    app.emit("desktop-raise-hand", ())
        .map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|app| {
            // System Tray Menu: Open Classroom, Show/Hide Meera, Raise Hand, Quit
            let open_item = MenuItem::with_id(app, "open_classroom", "Open Classroom", true, None::<&str>)?;
            let meera_item = MenuItem::with_id(app, "toggle_meera", "Show / Hide Meera", true, None::<&str>)?;
            let raise_item = MenuItem::with_id(app, "raise_hand", "Raise Hand", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &meera_item, &raise_item, &quit_item])?;

            let _tray = TrayIconBuilder::new()
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open_classroom" => {
                        if let Some(main_win) = app.get_webview_window("main") {
                            let _ = main_win.show();
                            let _ = main_win.set_focus();
                        }
                    }
                    "toggle_meera" => {
                        if let Some(float_win) = app.get_webview_window("floating-meera") {
                            let visible = float_win.is_visible().unwrap_or(false);
                            if visible {
                                let _ = float_win.hide();
                            } else {
                                let _ = float_win.show();
                            }
                        }
                    }
                    "raise_hand" => {
                        let _ = app.emit("desktop-raise-hand", ());
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .build(app)?;

            // Global configurable desktop shortcuts (Ctrl+Shift+M, Ctrl+Shift+H, Ctrl+Shift+L)
            let toggle_meera_sc = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyM);
            let raise_hand_sc = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyH);
            let open_class_sc = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyL);
            let handle = app.handle().clone();
            let _ = app.global_shortcut().on_shortcuts(
                [toggle_meera_sc, raise_hand_sc, open_class_sc],
                move |_app, shortcut, _event| {
                    if shortcut == &toggle_meera_sc {
                        if let Some(w) = handle.get_webview_window("floating-meera") {
                            let vis = w.is_visible().unwrap_or(false);
                            let _ = if vis { w.hide() } else { w.show() };
                        }
                    } else if shortcut == &raise_hand_sc {
                        let _ = handle.emit("desktop-raise-hand", ());
                    } else if shortcut == &open_class_sc {
                        if let Some(w) = handle.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                    }
                },
            );

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            toggle_fullscreen,
            toggle_floating_meera,
            sync_desktop_preferences,
            save_local_lesson_state,
            open_main_classroom,
            trigger_floating_raise_hand
        ])
        .run(tauri::generate_context!())
        .expect("error while running Aaliya's Math Buddy desktop application");
}
