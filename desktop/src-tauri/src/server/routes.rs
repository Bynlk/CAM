use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use serde::Deserialize;

use super::ServerState;
use super::utils;
use crate::error::CamError;

fn validate_agent_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 256
        && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.')
}

// ─── Health & Config ─────────────────────────────────────────────

pub async fn health() -> impl IntoResponse {
    let timestamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_millis() as i64;
    Json(serde_json::json!({ "status": "ok", "timestamp": timestamp }))
}

pub async fn config(State(state): State<ServerState>) -> impl IntoResponse {
    Json(serde_json::json!({
        "port": state.port,
        "bind": "127.0.0.1"
    }))
}

pub async fn connect_info(State(state): State<ServerState>) -> impl IntoResponse {
    let lan_ip = utils::get_lan_ip();
    Json(serde_json::json!({
        "url": format!("http://{}:{}", lan_ip, state.port),
        "port": state.port,
        "host": lan_ip
    }))
}

// ─── Agents ──────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct RegisterBody {
    id: String,
    name: String,
    #[serde(rename = "projectPath")]
    project_path: Option<String>,
}

pub async fn register_agent(
    State(state): State<ServerState>,
    Json(body): Json<RegisterBody>,
) -> Result<impl IntoResponse, StatusCode> {
    if !validate_agent_id(&body.id) {
        return Err(StatusCode::BAD_REQUEST);
    }
    let db = state.db.lock().map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let conn = db.as_ref().ok_or(StatusCode::INTERNAL_SERVER_ERROR)?;
    super::agent::register_agent(conn, &body.id, &body.name, body.project_path.as_deref())
        .map(|agent| (StatusCode::CREATED, Json(agent)))
        .map_err(|e| match e {
            CamError::NotFound(_) => StatusCode::NOT_FOUND,
            CamError::InvalidInput(_) => StatusCode::BAD_REQUEST,
            _ => {
                tracing::error!("Register agent error: {}", e);
                StatusCode::INTERNAL_SERVER_ERROR
            }
        })
}

#[derive(Deserialize)]
pub struct AgentQuery {
    status: Option<String>,
    limit: Option<i64>,
    offset: Option<i64>,
}

pub async fn get_agents(
    State(state): State<ServerState>,
    Query(q): Query<AgentQuery>,
) -> Result<impl IntoResponse, StatusCode> {
    let db = state.db.lock().map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let conn = db.as_ref().ok_or(StatusCode::INTERNAL_SERVER_ERROR)?;
    let limit = q.limit.unwrap_or(20).clamp(1, 500);
    let offset = q.offset.unwrap_or(0).max(0);
    super::agent::get_agents(conn, q.status.as_deref(), limit, offset)
        .map(Json)
        .map_err(|e| {
            tracing::error!("Get agents error: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })
}

pub async fn get_agent(
    State(state): State<ServerState>,
    Path(id): Path<String>,
) -> Result<impl IntoResponse, StatusCode> {
    if id.len() > 256 {
        return Err(StatusCode::BAD_REQUEST);
    }
    let db = state.db.lock().map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let conn = db.as_ref().ok_or(StatusCode::INTERNAL_SERVER_ERROR)?;
    match super::agent::get_agent(conn, &id) {
        Some(agent) => Ok(Json(agent)),
        None => Err(StatusCode::NOT_FOUND),
    }
}

#[derive(Deserialize)]
pub struct MessageQuery {
    before: Option<i64>,
    limit: Option<i64>,
}

pub async fn get_messages(
    State(state): State<ServerState>,
    Path(id): Path<String>,
    Query(q): Query<MessageQuery>,
) -> Result<impl IntoResponse, StatusCode> {
    if id.len() > 256 {
        return Err(StatusCode::BAD_REQUEST);
    }
    let db = state.db.lock().map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let conn = db.as_ref().ok_or(StatusCode::INTERNAL_SERVER_ERROR)?;
    let limit = q.limit.unwrap_or(50).clamp(1, 500);
    super::agent::get_messages(conn, &id, q.before, limit)
        .map(Json)
        .map_err(|e| {
            tracing::error!("Get messages error: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })
}

pub async fn heartbeat(
    State(state): State<ServerState>,
    Path(id): Path<String>,
) -> Result<impl IntoResponse, StatusCode> {
    if id.len() > 256 {
        return Err(StatusCode::BAD_REQUEST);
    }
    let db = state.db.lock().map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let conn = db.as_ref().ok_or(StatusCode::INTERNAL_SERVER_ERROR)?;
    super::agent::heartbeat(conn, &id)
        .map(|()| Json(serde_json::json!({ "ok": true })))
        .map_err(|e| {
            tracing::error!("Heartbeat error: {}", e);
            StatusCode::INTERNAL_SERVER_ERROR
        })
}

// ─── SSE Stream ──────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct StreamParams {
    #[serde(rename = "agentId")]
    agent_id: Option<String>,
    token: Option<String>,
}

pub async fn sse_stream(
    State(state): State<ServerState>,
    Query(params): Query<StreamParams>,
) -> Result<impl IntoResponse, StatusCode> {
    use axum::response::sse::{Event, Sse};

    // Authenticate via query param (EventSource can't send headers)
    if !state.token.is_empty() && params.token.as_deref() != Some(&state.token) {
        return Err(StatusCode::UNAUTHORIZED);
    }

    let mut rx = state.broadcaster.subscribe();
    let filter_id = params.agent_id.clone();

    let stream = async_stream::stream! {
        // Initial connection comment
        yield Ok::<_, std::convert::Infallible>(Event::default().comment("connected"));

        loop {
            match rx.recv().await {
                Ok(event) => {
                    // Filter by agentId if specified
                    if let Some(ref fid) = filter_id {
                        if event.agent_id.as_deref() != Some(fid.as_str()) {
                            continue;
                        }
                    }
                    let data = serde_json::to_string(&event.data).unwrap_or_default();
                    yield Ok(Event::default().event(&event.event).data(data));
                }
                Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => continue,
                Err(tokio::sync::broadcast::error::RecvError::Closed) => break,
            }
        }
    };

    Ok(Sse::new(stream).keep_alive(axum::response::sse::KeepAlive::default()))
}

// ─── Hooks ───────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct HookBody {
    #[serde(rename = "agentId")]
    agent_id: String,
    event: String,
    data: Option<serde_json::Value>,
}

pub async fn handle_hook(
    State(state): State<ServerState>,
    Json(body): Json<HookBody>,
) -> Result<impl IntoResponse, StatusCode> {
    if !validate_agent_id(&body.agent_id) {
        return Err(StatusCode::BAD_REQUEST);
    }
    let data = body.data.unwrap_or(serde_json::Value::Null);
    match super::hooks::parse_hook_event(&state, &body.agent_id, &body.event, &data) {
        Ok(msg) => Ok((StatusCode::CREATED, Json(msg))),
        Err(e) => match e {
            CamError::NotFound(_) => Err(StatusCode::NOT_FOUND),
            CamError::InvalidInput(_) => Err(StatusCode::BAD_REQUEST),
            _ => {
                tracing::error!("Hook error: {}", e);
                Err(StatusCode::INTERNAL_SERVER_ERROR)
            }
        },
    }
}

pub async fn hooks_setup(
    State(state): State<ServerState>,
) -> Result<impl IntoResponse, StatusCode> {
    match super::hook_setup::setup_hooks(state.port, &state.token) {
        Ok(()) => Ok(Json(serde_json::json!({ "ok": true }))),
        Err(e) => {
            tracing::warn!("Hooks setup failed: {}", e);
            match e {
                CamError::InvalidInput(_) => Err(StatusCode::BAD_REQUEST),
                _ => Err(StatusCode::INTERNAL_SERVER_ERROR),
            }
        }
    }
}

pub async fn hooks_cleanup() -> Result<impl IntoResponse, StatusCode> {
    match super::hook_setup::cleanup_hooks() {
        Ok(()) => Ok(Json(serde_json::json!({ "ok": true }))),
        Err(e) => {
            tracing::warn!("Hooks cleanup failed: {}", e);
            Err(StatusCode::INTERNAL_SERVER_ERROR)
        }
    }
}

// ─── Devices ─────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct DeviceBody {
    token: String,
    #[allow(dead_code)]
    platform: Option<String>,
}

pub async fn register_device(
    Json(body): Json<DeviceBody>,
) -> Result<impl IntoResponse, StatusCode> {
    if body.token.is_empty() {
        return Err(StatusCode::BAD_REQUEST);
    }
    // FCM not needed for desktop — just acknowledge
    Ok(Json(serde_json::json!({ "registered": true })))
}

#[cfg(test)]
mod tests {
    use super::*;
    use super::super::test_helpers;
    use axum::body::Body;
    use axum::routing::{get, post};
    use axum::Router;
    use tower::ServiceExt;

    fn test_app() -> (Router, super::super::ServerState) {
        let state = test_helpers::setup_test_state();
        let router = Router::new()
            .route("/health", get(health))
            .route("/api/config", get(config))
            .route("/api/connect-info", get(connect_info))
            .route("/api/agents/register", post(register_agent))
            .route("/api/agents", get(get_agents))
            .route("/api/agents/{id}", get(get_agent))
            .route("/api/agents/{id}/messages", get(get_messages))
            .route("/api/agents/{id}/heartbeat", post(heartbeat))
            .with_state(state.clone());
        (router, state)
    }

    // ── validate_agent_id (existing) ──

    #[test]
    fn test_validate_agent_id_valid() {
        assert!(validate_agent_id("CAM"));
        assert!(validate_agent_id("my-project"));
        assert!(validate_agent_id("my_project"));
        assert!(validate_agent_id("project.name"));
        assert!(validate_agent_id("CAM-123"));
        assert!(validate_agent_id("a"));
        assert!(validate_agent_id(&"x".repeat(256)));
    }

    #[test]
    fn test_validate_agent_id_empty() {
        assert!(!validate_agent_id(""));
    }

    #[test]
    fn test_validate_agent_id_too_long() {
        assert!(!validate_agent_id(&"x".repeat(257)));
    }

    #[test]
    fn test_validate_agent_id_path_traversal() {
        assert!(!validate_agent_id("../../etc/passwd"));
        assert!(!validate_agent_id("..\\windows\\system32"));
        assert!(!validate_agent_id("foo/bar"));
        assert!(!validate_agent_id("foo\\bar"));
    }

    #[test]
    fn test_validate_agent_id_special_chars() {
        assert!(!validate_agent_id("hello world"));
        assert!(!validate_agent_id("项目"));
        assert!(!validate_agent_id("foo@bar"));
        assert!(!validate_agent_id("foo#bar"));
        assert!(!validate_agent_id("foo;bar"));
    }

    // ── HTTP integration tests ──

    #[tokio::test]
    async fn test_health_returns_ok_and_json() {
        let (app, _) = test_app();
        let resp = app
            .oneshot(
                axum::http::Request::builder()
                    .uri("/health")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let body = axum::body::to_bytes(resp.into_body(), usize::MAX).await.unwrap();
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(json["status"], "ok");
    }

    #[tokio::test]
    async fn test_config_returns_port() {
        let (app, _) = test_app();
        let resp = app
            .oneshot(
                axum::http::Request::builder()
                    .uri("/api/config")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let body = axum::body::to_bytes(resp.into_body(), usize::MAX).await.unwrap();
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(json["port"], 3900);
    }

    #[tokio::test]
    async fn test_connect_info_returns_url_and_host() {
        let (app, _) = test_app();
        let resp = app
            .oneshot(
                axum::http::Request::builder()
                    .uri("/api/connect-info")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let body = axum::body::to_bytes(resp.into_body(), usize::MAX).await.unwrap();
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert!(json["url"].as_str().is_some());
        assert!(json["host"].as_str().is_some());
    }

    #[tokio::test]
    async fn test_register_agent_returns_201() {
        let (app, _) = test_app();
        let resp = app
            .oneshot(
                axum::http::Request::builder()
                    .method("POST")
                    .uri("/api/agents/register")
                    .header("content-type", "application/json")
                    .body(Body::from(serde_json::to_vec(&serde_json::json!({
                        "id": "test-1",
                        "name": "Test Agent"
                    })).unwrap()))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::CREATED);
    }

    #[tokio::test]
    async fn test_register_agent_invalid_id_returns_400() {
        let (app, _) = test_app();
        let resp = app
            .oneshot(
                axum::http::Request::builder()
                    .method("POST")
                    .uri("/api/agents/register")
                    .header("content-type", "application/json")
                    .body(Body::from(serde_json::to_vec(&serde_json::json!({
                        "id": "../../bad",
                        "name": "Bad"
                    })).unwrap()))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    }

    #[tokio::test]
    async fn test_get_agents_returns_list() {
        let (app, state) = test_app();
        // Register an agent first
        {
            let db = state.db.lock().unwrap();
            let conn = db.as_ref().unwrap();
            test_helpers::register_test_agent(conn, "a1");
        }
        let resp = app
            .oneshot(
                axum::http::Request::builder()
                    .uri("/api/agents")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let body = axum::body::to_bytes(resp.into_body(), usize::MAX).await.unwrap();
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert!(json["agents"].as_array().unwrap().len() >= 1);
    }

    #[tokio::test]
    async fn test_get_agents_empty_returns_empty_array() {
        let (app, _) = test_app();
        let resp = app
            .oneshot(
                axum::http::Request::builder()
                    .uri("/api/agents")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let body = axum::body::to_bytes(resp.into_body(), usize::MAX).await.unwrap();
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(json["agents"].as_array().unwrap().len(), 0);
    }

    #[tokio::test]
    async fn test_get_messages_empty_returns_empty_array() {
        let (app, state) = test_app();
        {
            let db = state.db.lock().unwrap();
            let conn = db.as_ref().unwrap();
            test_helpers::register_test_agent(conn, "a1");
        }
        let resp = app
            .oneshot(
                axum::http::Request::builder()
                    .uri("/api/agents/a1/messages")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let body = axum::body::to_bytes(resp.into_body(), usize::MAX).await.unwrap();
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(json["messages"].as_array().unwrap().len(), 0);
    }

    #[tokio::test]
    async fn test_heartbeat_returns_ok() {
        let (app, state) = test_app();
        {
            let db = state.db.lock().unwrap();
            let conn = db.as_ref().unwrap();
            test_helpers::register_test_agent(conn, "a1");
        }
        let resp = app
            .oneshot(
                axum::http::Request::builder()
                    .method("POST")
                    .uri("/api/agents/a1/heartbeat")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let body = axum::body::to_bytes(resp.into_body(), usize::MAX).await.unwrap();
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(json["ok"], true);
    }

    #[tokio::test]
    async fn test_heartbeat_nonexistent_agent() {
        let (app, _) = test_app();
        let resp = app
            .oneshot(
                axum::http::Request::builder()
                    .method("POST")
                    .uri("/api/agents/nonexistent/heartbeat")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        // heartbeat() does UPDATE without existence check — succeeds with 0 rows affected
        assert_eq!(resp.status(), StatusCode::OK);
    }
}
