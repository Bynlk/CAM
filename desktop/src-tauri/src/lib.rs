pub mod error;
pub mod models;
pub mod api;
pub mod state;
pub mod settings;
pub mod db;
pub mod sse;
pub mod discovery;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
