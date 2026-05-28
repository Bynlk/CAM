use tauri::{State, Emitter};
use crate::state::AppState;
use crate::models::{Agent, Message, ConnectionStatus, Settings};
use crate::db;
use crate::api::CamClient;
use crate::settings;

#[tauri::command]
#[allow(dead_code)]
pub async fn get_agents(state: State<'_, AppState>) -> Result<Vec<Agent>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let conn = db.as_ref().ok_or("Database not initialized")?;
    db::get_agents(conn).map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "camelCase")]
#[allow(dead_code)]
pub async fn get_messages(
    state: State<'_, AppState>,
    agent_id: String,
    before: Option<i64>,
    limit: Option<i64>,
) -> Result<Vec<Message>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let conn = db.as_ref().ok_or("Database not initialized")?;
    db::get_messages(conn, &agent_id, before, limit.unwrap_or(50)).map_err(|e| e.to_string())
}

#[tauri::command(rename_all = "camelCase")]
#[allow(dead_code)]
pub async fn connect_server(
    state: State<'_, AppState>,
    app: tauri::AppHandle,
    server_url: String,
    token: String,
) -> Result<bool, String> {
    let client = CamClient::new(&server_url, &token).map_err(|e| e.to_string())?;
    let healthy = client.health_check().await.map_err(|e| e.to_string())?;
    if !healthy {
        return Err("Server health check failed".into());
    }
    let agents = client.get_agents().await.map_err(|e| e.to_string())?;
    let db_guard = state.db.lock().map_err(|e| e.to_string())?;
    if let Some(conn) = db_guard.as_ref() {
        for agent in &agents {
            db::upsert_agent(conn, agent).ok();
        }
    }
    drop(db_guard);

    let app_clone = app.clone();
    let client_clone = client.clone();
    let handle = tokio::spawn(async move {
        crate::sse::run_sse_loop(app_clone, client_clone).await;
    });
    *state.sse_handle.lock().map_err(|e| e.to_string())? = Some(handle);
    *state.api_client.lock().map_err(|e| e.to_string())? = Some(client);
    *state.connection.lock().map_err(|e| e.to_string())? = ConnectionStatus {
        connected: true,
        server_url: server_url,
        reconnecting: false,
        agent_count: agents.len() as i32,
    };
    Ok(true)
}

#[tauri::command]
#[allow(dead_code)]
pub async fn disconnect(state: State<'_, AppState>) -> Result<(), String> {
    if let Some(handle) = state.sse_handle.lock().map_err(|e| e.to_string())?.take() {
        handle.abort();
    }
    *state.api_client.lock().map_err(|e| e.to_string())? = None;
    *state.connection.lock().map_err(|e| e.to_string())? = ConnectionStatus {
        connected: false,
        server_url: String::new(),
        reconnecting: false,
        agent_count: 0,
    };
    Ok(())
}

#[tauri::command]
#[allow(dead_code)]
pub async fn get_connection_status(state: State<'_, AppState>) -> Result<ConnectionStatus, String> {
    state.connection.lock().map_err(|e| e.to_string()).map(|c| c.clone())
}

#[tauri::command(rename_all = "camelCase")]
#[allow(dead_code)]
pub async fn save_settings_cmd(server_url: String, token: String, notifications_enabled: Option<bool>) -> Result<(), String> {
    let existing = settings::load_settings();
    let s = Settings {
        server_url,
        token,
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
pub async fn start_discovery(state: State<'_, AppState>, app: tauri::AppHandle) -> Result<(), String> {
    let _settings_guard = state.settings.lock().map_err(|e| e.to_string())?.clone();
    tokio::spawn(async move {
        if let Some(url) = crate::discovery::discover_cam_server(10) {
            let _ = app.emit("discovery-found", &url);
        }
    });
    Ok(())
}

#[tauri::command]
#[allow(dead_code)]
pub async fn send_notification(title: String, body: String) -> Result<(), String> {
    tracing::info!("Notification: {} - {}", title, body);
    Ok(())
}
