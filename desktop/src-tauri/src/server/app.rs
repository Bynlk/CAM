use axum::{
    Extension, Router,
    http::Method,
    middleware,
    routing::{get, post},
};
use std::collections::HashMap;
use std::net::{IpAddr, SocketAddr};
use std::sync::Arc;
use std::time::Instant;
use tokio::sync::Mutex;
use tower_http::cors::CorsLayer;

use super::ServerState;
use super::auth::auth_middleware;
use super::routes;

/// Simple in-memory rate limiter state
struct RateLimiter {
    requests: Vec<Instant>,
    max_requests: usize,
    window: std::time::Duration,
}

impl RateLimiter {
    fn new(max_requests: usize, window: std::time::Duration) -> Self {
        Self {
            requests: Vec::new(),
            max_requests,
            window,
        }
    }

    fn check(&mut self) -> bool {
        let now = Instant::now();
        self.requests.retain(|t| now.duration_since(*t) < self.window);
        if self.requests.len() >= self.max_requests {
            false
        } else {
            self.requests.push(now);
            true
        }
    }
}

struct IpRateLimiter {
    limiters: HashMap<IpAddr, RateLimiter>,
    max_requests: usize,
    window: std::time::Duration,
}

impl IpRateLimiter {
    fn new(max_requests: usize, window: std::time::Duration) -> Self {
        Self {
            limiters: HashMap::new(),
            max_requests,
            window,
        }
    }

    fn check(&mut self, ip: IpAddr) -> bool {
        let limiter = self.limiters.entry(ip).or_insert_with(|| {
            RateLimiter::new(self.max_requests, self.window)
        });
        limiter.check()
    }
}

async fn rate_limit_middleware(
    req: axum::http::Request<axum::body::Body>,
    next: axum::middleware::Next,
) -> Result<axum::response::Response, axum::http::StatusCode> {
    let limiter = req.extensions().get::<Arc<Mutex<IpRateLimiter>>>().cloned();
    if let Some(limiter) = limiter {
        let ip = req.extensions()
            .get::<axum::extract::ConnectInfo<SocketAddr>>()
            .map(|c| c.ip())
            .unwrap_or_else(|| IpAddr::from([127, 0, 0, 1]));

        let mut rl = limiter.lock().await;
        if !rl.check(ip) {
            return Err(axum::http::StatusCode::TOO_MANY_REQUESTS);
        }
    }
    Ok(next.run(req).await)
}

/// Build the axum Router with all routes
pub fn build_router(state: ServerState) -> Router {
    let allowed_origins = vec![
        format!("http://localhost:{}", state.port).parse::<axum::http::HeaderValue>().unwrap(),
        format!("http://127.0.0.1:{}", state.port).parse::<axum::http::HeaderValue>().unwrap(),
        "tauri://localhost".parse::<axum::http::HeaderValue>().unwrap(),
        "https://tauri.localhost".parse::<axum::http::HeaderValue>().unwrap(),
        "http://localhost:1420".parse::<axum::http::HeaderValue>().unwrap(),
    ];
    let cors = CorsLayer::new()
        .allow_origin(allowed_origins)
        .allow_methods([Method::GET, Method::POST, Method::OPTIONS])
        .allow_headers(tower_http::cors::Any);

    let rate_limiter = Arc::new(Mutex::new(IpRateLimiter::new(60, std::time::Duration::from_secs(60))));

    Router::new()
        // Public routes (no auth)
        .route("/health", get(routes::health))
        .route("/api/config", get(routes::config))
        .route("/api/connect-info", get(routes::connect_info))
        // Protected routes
        .route("/api/agents/register", post(routes::register_agent))
        .route("/api/agents", get(routes::get_agents))
        .route("/api/agents/{id}", get(routes::get_agent))
        .route("/api/agents/{id}/messages", get(routes::get_messages))
        .route("/api/agents/{id}/heartbeat", post(routes::heartbeat))
        .route("/api/stream", get(routes::sse_stream))
        .route("/api/hook", post(routes::handle_hook))
        .route("/api/hooks/setup", post(routes::hooks_setup))
        .route("/api/hooks/cleanup", post(routes::hooks_cleanup))
        .route("/api/devices/register", post(routes::register_device))
        .layer(middleware::from_fn(rate_limit_middleware))
        .layer(Extension(rate_limiter))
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
        axum::serve(listener, router.into_make_service_with_connect_info::<SocketAddr>())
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
        match tokio::net::TcpListener::bind(format!("0.0.0.0:{}", port)).await {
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
