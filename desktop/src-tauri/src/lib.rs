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
        ])
        .setup(|app| {
            tray::setup_tray(app)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
