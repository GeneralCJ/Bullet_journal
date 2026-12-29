mod backup;
mod pomodoro;
mod pomodoro_audio;

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{Manager, WindowEvent};
use tauri_plugin_sql::{Migration, MigrationKind};

#[cfg(desktop)]
use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem};
#[cfg(desktop)]
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
#[cfg(desktop)]
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

const AUTOSTART_ARG: &str = "--autostart";

struct AutostartState {
    widget_launch_pending: AtomicBool,
}

#[tauri::command]
fn consume_autostart_widget_launch(state: tauri::State<'_, AutostartState>) -> bool {
    state.widget_launch_pending.swap(false, Ordering::AcqRel)
}

#[tauri::command]
fn close_widget_or_quit(app: tauri::AppHandle) {
    let main_visible = app
        .get_webview_window("main")
        .and_then(|win| win.is_visible().ok())
        .unwrap_or(false);

    if should_quit_on_widget_close(main_visible) {
        app.exit(0);
    } else if let Some(widget) = app.get_webview_window("widget") {
        let _ = widget.hide();
    }
}

fn is_autostart_args(args: &[String]) -> bool {
    args.iter().any(|arg| arg == AUTOSTART_ARG)
}

fn should_quit_on_widget_close(main_visible: bool) -> bool {
    !main_visible
}

fn should_hide_main_instead_of_close(widget_visible: bool) -> bool {
    widget_visible
}

fn should_exit_on_main_close(widget_visible: bool) -> bool {
    !widget_visible
}

#[cfg(desktop)]
fn show_main_window(app: &tauri::AppHandle) {
    if let Some(widget) = app.get_webview_window("widget") {
        let _ = widget.hide();
    }
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.show();
        let _ = main.unminimize();
        let _ = main.set_focus();
    }
}

#[cfg(desktop)]
fn show_widget_window(app: &tauri::AppHandle) {
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.hide();
    }
    if let Some(widget) = app.get_webview_window("widget") {
        let _ = widget.unminimize();
        let _ = widget.show();
        let _ = widget.set_focus();
    }
}

#[cfg(desktop)]
fn toggle_widget_from_tray(app: &tauri::AppHandle) {
    if let Some(widget) = app.get_webview_window("widget") {
        let is_visible = widget.is_visible().unwrap_or(false);
        if is_visible {
            let _ = widget.hide();
        } else {
            show_widget_window(app);
        }
    }
}

#[cfg(desktop)]
fn toggle_widget_from_shortcut(app: &tauri::AppHandle) {
    if let Some(widget) = app.get_webview_window("widget") {
        let is_visible = widget.is_visible().unwrap_or(false);
        let is_focused = widget.is_focused().unwrap_or(false);
        if !is_visible || !is_focused {
            show_widget_window(app);
        } else {
            let _ = widget.hide();
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let args: Vec<String> = std::env::args().collect();
    let launched_at_startup = is_autostart_args(&args);

    let migrations = vec![
        Migration {
            version: 1,
            description: "create_initial_sync_ready_schema",
            sql: include_str!("../migrations/001_init.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "create_pomodoro_sessions",
            sql: include_str!("../migrations/002_pomodoro.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "add_tracker_log_date_indexes",
            sql: include_str!("../migrations/003_tracker_indexes.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "create_recurring_reminders",
            sql: include_str!("../migrations/004_recurring_reminders.sql"),
            kind: MigrationKind::Up,
        },
    ];

    let pomodoro_manager = pomodoro::PomodoroManager::new();
    let pomodoro_for_setup = pomodoro_manager.clone();

    let mut builder = tauri::Builder::default();

    #[cfg(desktop)]
    {
        builder = builder
            .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
                if is_autostart_args(&argv) {
                    show_widget_window(app);
                } else {
                    show_main_window(app);
                }
            }))
            .plugin(
                tauri_plugin_autostart::Builder::new()
                    .args([AUTOSTART_ARG])
                    .build(),
            );
    }

    builder = builder
        .manage(AutostartState {
            widget_launch_pending: AtomicBool::new(launched_at_startup),
        })
        .manage(pomodoro_manager)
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
            consume_autostart_widget_launch,
            close_widget_or_quit,
            pomodoro::pomodoro_get_state,
            pomodoro::pomodoro_hydrate_config,
            pomodoro::pomodoro_set_config,
            pomodoro::pomodoro_start,
            pomodoro::pomodoro_preview_sound,
            pomodoro::pomodoro_pause,
            pomodoro::pomodoro_resume,
            pomodoro::pomodoro_finish_early,
            pomodoro::pomodoro_reset,
            pomodoro::pomodoro_get_pending_completed,
            pomodoro::pomodoro_ack_completed,
        ])
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "widget" {
                    api.prevent_close();
                    close_widget_or_quit(window.app_handle().clone());
                } else if window.label() == "main" {
                    let widget_visible = window
                        .app_handle()
                        .get_webview_window("widget")
                        .and_then(|win| win.is_visible().ok())
                        .unwrap_or(false);
                    if should_hide_main_instead_of_close(widget_visible) {
                        api.prevent_close();
                        let _ = window.hide();
                    } else if should_exit_on_main_close(widget_visible) {
                        api.prevent_close();
                        window.app_handle().exit(0);
                    }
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

                pomodoro::spawn_background_watcher(app.handle().clone(), pomodoro_for_setup);

                if !launched_at_startup {
                    show_main_window(app.handle());
                }

                Ok(())
            });
    }

    builder
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(all(test, desktop))]
mod tests {
    use super::{
        is_autostart_args, should_exit_on_main_close, should_hide_main_instead_of_close,
        should_quit_on_widget_close,
    };

    #[test]
    fn detects_autostart_flag_in_cli_args() {
        assert!(!is_autostart_args(&[]));
        assert!(!is_autostart_args(&["bujo.exe".to_string()]));
        assert!(is_autostart_args(&[
            "bujo.exe".to_string(),
            "--autostart".to_string()
        ]));
    }

    #[test]
    fn quits_when_widget_closes_with_main_hidden() {
        assert!(should_quit_on_widget_close(false));
        assert!(!should_quit_on_widget_close(true));
    }

    #[test]
    fn hides_main_instead_of_closing_when_widget_visible() {
        assert!(should_hide_main_instead_of_close(true));
        assert!(!should_hide_main_instead_of_close(false));
    }

    #[test]
    fn exits_when_main_closes_with_widget_hidden() {
        assert!(should_exit_on_main_close(false));
        assert!(!should_exit_on_main_close(true));
    }
}
