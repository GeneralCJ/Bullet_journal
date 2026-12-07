mod backup;

use tauri::{Manager, WindowEvent};
use tauri_plugin_sql::{Migration, MigrationKind};

#[cfg(desktop)]
use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem};
#[cfg(desktop)]
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
#[cfg(desktop)]
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

#[cfg(desktop)]
fn toggle_widget_from_tray(app: &tauri::AppHandle) {
    if let Some(widget) = app.get_webview_window("widget") {
        let is_visible = widget.is_visible().unwrap_or(false);
        if is_visible {
            let _ = widget.hide();
        } else {
            let _ = widget.show();
            let _ = widget.unminimize();
            let _ = widget.set_focus();
        }
    }
}

#[cfg(desktop)]
fn toggle_widget_from_shortcut(app: &tauri::AppHandle) {
    if let Some(widget) = app.get_webview_window("widget") {
        let is_visible = widget.is_visible().unwrap_or(false);
        let is_focused = widget.is_focused().unwrap_or(false);
        if !is_visible {
            let _ = widget.show();
            let _ = widget.unminimize();
            let _ = widget.set_focus();
        } else if is_focused {
            let _ = widget.hide();
        } else {
            let _ = widget.unminimize();
            let _ = widget.set_focus();
        }
    }
}

#[cfg(desktop)]
fn show_main_window(app: &tauri::AppHandle) {
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.show();
        let _ = main.unminimize();
        let _ = main.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = vec![Migration {
        version: 1,
        description: "create_initial_sync_ready_schema",
        sql: include_str!("../migrations/001_init.sql"),
        kind: MigrationKind::Up,
    }];

    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:bujo.db", migrations)
                .build(),
        )
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            backup::export_database_snapshot,
            backup::restore_database_snapshot,
        ])
        .on_window_event(|window, event| {
            if window.label() == "widget" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        });

    #[cfg(desktop)]
    {
        let shortcut = Shortcut::new(Some(Modifiers::ALT | Modifiers::SHIFT), Code::KeyB);

        builder = builder
            .plugin(
                tauri_plugin_global_shortcut::Builder::new()
                    .with_handler(move |app, triggered, event| {
                        if triggered == &shortcut && event.state() == ShortcutState::Pressed {
                            toggle_widget_from_shortcut(app);
                        }
                    })
                    .build(),
            )
            .setup(move |app| {
                let toggle_item = MenuItemBuilder::with_id(
                    "toggle_widget",
                    "Toggle Quick Widget (Alt+Shift+B)",
                )
                .build(app)?;
                let open_main_item =
                    MenuItemBuilder::with_id("open_main", "Open Full Journal").build(app)?;
                let separator = PredefinedMenuItem::separator(app)?;
                let quit_item = MenuItemBuilder::with_id("quit", "Quit").build(app)?;

                let tray_menu = MenuBuilder::new(app)
                    .items(&[&toggle_item, &open_main_item, &separator, &quit_item])
                    .build()?;

                let mut tray_builder = TrayIconBuilder::with_id("bujo-tray")
                    .menu(&tray_menu)
                    .tooltip("BuJo — Paper Journal")
                    .show_menu_on_left_click(false)
                    .on_menu_event(|app, event| match event.id().as_ref() {
                        "toggle_widget" => toggle_widget_from_tray(app),
                        "open_main" => show_main_window(app),
                        "quit" => app.exit(0),
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            toggle_widget_from_tray(tray.app_handle());
                        }
                    });

                if let Some(icon) = app.default_window_icon() {
                    tray_builder = tray_builder.icon(icon.clone());
                }

                tray_builder.build(app)?;

                if let Err(err) = app.global_shortcut().register(shortcut) {
                    eprintln!(
                        "Warning: global shortcut Alt+Shift+B could not be registered: {err}"
                    );
                }

                Ok(())
            });
    }

    builder
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
