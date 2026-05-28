use axum::{
    Extension, Router,
    middleware,
    routing::{get, post},
};
use tower_http::cors::{CorsLayer, Any};

use super::ServerState;
use super::auth::auth_middleware;
use super::routes;

/// Build the axum Router with all routes
pub fn build_router(state: ServerState) -> Router {
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    Router::new()
        // Public routes (no auth)
        .route("/health", get(routes::health))
        .route("/api/config", get(routes::config))
        .route("/api/connect-info", get(routes::connect_info))
        // Protected routes
        .route("/api/agents/register", post(routes::register_agent))
        .route("/api/agents", get(routes::get_agents))
        .route("/api/agents/:id", get(routes::get_agent))
        .route("/api/agents/:id/messages", get(routes::get_messages))
        .route("/api/agents/:id/heartbeat", post(routes::heartbeat))
        .route("/api/stream", get(routes::sse_stream))
        .route("/api/hook", post(routes::handle_hook))
        .route("/api/hooks/setup", post(routes::hooks_setup))
        .route("/api/hooks/cleanup", post(routes::hooks_cleanup))
        .route("/api/devices/register", post(routes::register_device))
        .layer(middleware::from_fn(auth_middleware))
        .layer(Extension(state.token.clone()))
        .layer(cors)
        .with_state(state)
}

/// Start the HTTP server on the given port. Tries ports 3900-3910 if occupied.
/// Returns the actual port used and a shutdown signal sender.
pub async fn start_server(
    initial_port: u16,
    state: ServerState,
) -> Result<(u16, tokio::sync::oneshot::Sender<()>), String> {
    let (port, listener) = bind_port(initial_port).await?;

    let (shutdown_tx, shutdown_rx) = tokio::sync::oneshot::channel::<()>();

    let router = build_router(state);

    tracing::info!("CAM HTTP server listening on 127.0.0.1:{}", port);

    tokio::spawn(async move {
        axum::serve(listener, router)
            .with_graceful_shutdown(async {
                let _ = shutdown_rx.await;
                tracing::info!("CAM HTTP server shutting down");
            })
            .await
            .unwrap_or_else(|e| tracing::error!("Server error: {}", e));
    });

    Ok((port, shutdown_tx))
}

/// Try to bind to port, falling back to 3901-3910 if occupied
async fn bind_port(initial_port: u16) -> Result<(u16, tokio::net::TcpListener), String> {
    for port in initial_port..=initial_port + 10 {
        match tokio::net::TcpListener::bind(format!("127.0.0.1:{}", port)).await {
            Ok(listener) => return Ok((port, listener)),
            Err(e) => {
                tracing::warn!("Port {} unavailable: {}", port, e);
                continue;
            }
        }
    }
    Err(format!(
        "All ports {}-{} are occupied",
        initial_port,
        initial_port + 10
    ))
}
