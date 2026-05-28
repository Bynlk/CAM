use tauri::{Manager, WindowEvent};

pub mod error;
pub mod models;
pub mod api;
pub mod state;
pub mod settings;
pub mod db;
pub mod sse;
pub mod discovery;
pub mod commands;
pub mod tray;
pub mod window_state;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_notification::init())
        .manage(state::AppState::new())
        .invoke_handler(tauri::generate_handler![
            commands::get_agents,
            commands::get_messages,
            commands::connect_server,
            commands::disconnect,
            commands::get_connection_status,
            commands::save_settings_cmd,
            commands::load_settings_cmd,
            commands::start_discovery,
            commands::send_notification,
            commands::setup_hooks,
            commands::cleanup_hooks,
        ])
        .setup(|app| {
            tray::setup_tray(app)?;
            let state = app.state::<state::AppState>();
            match db::init_db() {
                Ok(conn) => {
                    let mut db = state.db.lock().map_err(|e| e.to_string())?;
                    *db = Some(conn);
                    tracing::info!("Database initialized");
                }
                Err(e) => {
                    tracing::error!("Failed to init database: {}", e);
                }
            }
            // Setup CAM hooks in Claude Code settings
            tokio::spawn(async {
                if let Err(e) = commands::setup_hooks().await {
                    tracing::warn!("Hooks setup failed: {}", e);
                }
            });
            Ok(())
        })
        .on_window_event(|_window, event| {
            if let WindowEvent::CloseRequested { .. } = event {
                tracing::info!("Window close requested, cleaning up hooks");
                tokio::spawn(async {
                    if let Err(e) = commands::cleanup_hooks().await {
                        tracing::warn!("Hooks cleanup failed: {}", e);
                    }
                });
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
