use tauri::State;
use crate::state::AppState;
use crate::models::{ConnectionStatus, Settings};
use crate::settings;
use crate::server;
use crate::server::agent::{AgentWithStats, MessageListResult};

#[tauri::command]
#[allow(dead_code)]
pub async fn get_agents(state: State<'_, AppState>) -> Result<Vec<AgentWithStats>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let conn = db.as_ref().ok_or("Database not initialized")?;
    let result = server::agent::get_agents(conn, None, 100, 0).map_err(|e| e.to_string())?;
    Ok(result.agents)
}

#[tauri::command(rename_all = "camelCase")]
#[allow(dead_code)]
pub async fn get_messages(
    state: State<'_, AppState>,
    agent_id: String,
    before: Option<i64>,
    limit: Option<i64>,
) -> Result<MessageListResult, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let conn = db.as_ref().ok_or("Database not initialized")?;
    server::agent::get_messages(conn, &agent_id, before, limit.unwrap_or(50))
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[allow(dead_code)]
pub async fn get_connection_status(state: State<'_, AppState>) -> Result<ConnectionStatus, String> {
    let port = *state.server_port.lock().map_err(|e| e.to_string())?;
    let token = state.server_state.lock().map_err(|e| e.to_string())?
        .as_ref().map(|s| s.token.clone()).unwrap_or_default();

    let agent_count = {
        let db = state.db.lock().map_err(|e| e.to_string())?;
        match db.as_ref() {
            Some(conn) => {
                server::agent::get_agents(conn, None, 1000, 0)
                    .map(|r| r.agents.len() as i32)
                    .unwrap_or(0)
            }
            None => 0,
        }
    };

    Ok(ConnectionStatus {
        connected: true,
        server_url: format!("http://localhost:{}", port),
        reconnecting: false,
        agent_count,
        token: Some(token),
    })
}

#[tauri::command(rename_all = "camelCase")]
#[allow(dead_code)]
pub async fn save_settings_cmd(notifications_enabled: Option<bool>) -> Result<(), String> {
    let existing = settings::load_settings();
    let s = Settings {
        server_url: existing.server_url,
        token: existing.token,
        auto_discover: true,
        notifications_enabled: notifications_enabled.unwrap_or(existing.notifications_enabled),
    };
    settings::save_settings(&s).map_err(|e| e.to_string())
}

#[tauri::command]
#[allow(dead_code)]
pub async fn load_settings_cmd() -> Result<Settings, String> {
    Ok(settings::load_settings())
}

#[tauri::command]
#[allow(dead_code)]
pub async fn send_notification(
    app: tauri::AppHandle,
    title: String,
    body: String,
) -> Result<(), String> {
    use tauri_plugin_notification::NotificationExt;
    app.notification()
        .builder()
        .title(&title)
        .body(&body)
        .show()
        .map_err(|e| e.to_string())?;
    Ok(())
}
