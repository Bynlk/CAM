use axum::{
    extract::Request,
    http::{StatusCode, header},
    middleware::Next,
    response::Response,
};
use subtle::ConstantTimeEq;

/// Bearer token auth middleware. Checks Authorization header against stored token.
/// Public routes (health, config, connect-info) skip auth.
/// SSE stream (/api/stream) uses query parameter token validation.
pub async fn auth_middleware(
    req: Request,
    next: Next,
) -> Result<Response, StatusCode> {
    let path = req.uri().path().to_string();

    // Public routes that skip auth entirely
    let public_paths = ["/health", "/api/config", "/api/connect-info"];
    if public_paths.iter().any(|p| path == *p) {
        return Ok(next.run(req).await);
    }

    // Get token from extensions (set by the route layer)
    let expected_token = req
        .extensions()
        .get::<String>()
        .cloned()
        .unwrap_or_default();

    if expected_token.is_empty() {
        // No token configured — reject to prevent unauthenticated access
        return Err(StatusCode::INTERNAL_SERVER_ERROR);
    }

    // SSE stream: validate token from query parameter
    if path == "/api/stream" {
        let query = req.uri().query().unwrap_or("");
        let provided = query
            .split('&')
            .find_map(|pair| {
                let (k, v) = pair.split_once('=')?;
                if k == "token" { Some(v) } else { None }
            })
            .unwrap_or("");

        if bool::from(provided.as_bytes().ct_eq(expected_token.as_bytes())) {
            return Ok(next.run(req).await);
        } else {
            return Err(StatusCode::UNAUTHORIZED);
        }
    }

    // All other routes: Bearer token in Authorization header
    let auth_header = req
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok());

    match auth_header {
        Some(header) if header.starts_with("Bearer ") => {
            let provided = &header[7..];
            if bool::from(provided.as_bytes().ct_eq(expected_token.as_bytes())) {
                Ok(next.run(req).await)
            } else {
                Err(StatusCode::FORBIDDEN)
            }
        }
        _ => Err(StatusCode::UNAUTHORIZED),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{Router, routing::get, body::Body};
    use tower::ServiceExt;

    fn test_token() -> String {
        "test-secret-token-123".to_string()
    }

    fn app() -> Router {
        Router::new()
            .route("/health", get(|| async { "ok" }))
            .route("/api/stream", get(|| async { "sse-ok" }))
            .route("/api/agents", get(|| async { "agents-ok" }))
            .layer(axum::middleware::from_fn(auth_middleware))
            .layer(axum::extract::Extension(test_token()))
    }

    fn app_no_token() -> Router {
        Router::new()
            .route("/health", get(|| async { "ok" }))
            .route("/api/agents", get(|| async { "agents-ok" }))
            .layer(axum::middleware::from_fn(auth_middleware))
    }

    #[tokio::test]
    async fn test_sse_no_token_returns_401() {
        let resp = app()
            .oneshot(
                Request::builder()
                    .uri("/api/stream")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    async fn test_sse_wrong_token_returns_401() {
        let resp = app()
            .oneshot(
                Request::builder()
                    .uri("/api/stream?token=wrong-token")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    async fn test_sse_correct_token_passes() {
        let resp = app()
            .oneshot(
                Request::builder()
                    .uri(format!("/api/stream?token={}", test_token()))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn test_public_routes_still_work() {
        let resp = app()
            .oneshot(
                Request::builder()
                    .uri("/health")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn test_bearer_different_length_token_rejected() {
        let resp = app()
            .oneshot(
                Request::builder()
                    .uri("/api/agents")
                    .header("Authorization", "Bearer test-secret-token-12")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::FORBIDDEN);
    }

    #[tokio::test]
    async fn test_bearer_same_length_different_content_rejected() {
        let resp = app()
            .oneshot(
                Request::builder()
                    .uri("/api/agents")
                    .header("Authorization", "Bearer test-secret-token-124")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::FORBIDDEN);
    }

    #[tokio::test]
    async fn test_empty_token_rejects_protected_route() {
        let resp = app_no_token()
            .oneshot(
                Request::builder()
                    .uri("/api/agents")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::INTERNAL_SERVER_ERROR);
    }

    #[tokio::test]
    async fn test_empty_token_allows_public_route() {
        let resp = app_no_token()
            .oneshot(
                Request::builder()
                    .uri("/health")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn test_bearer_no_space_after_prefix() {
        let resp = app()
            .oneshot(
                Request::builder()
                    .uri("/api/agents")
                    .header("Authorization", "Bearertest-secret-token-123")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    async fn test_bearer_empty_token_value() {
        let resp = app()
            .oneshot(
                Request::builder()
                    .uri("/api/agents")
                    .header("Authorization", "Bearer ")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::FORBIDDEN);
    }

    #[tokio::test]
    async fn test_sse_token_with_special_chars() {
        let special_token = "token/with+special=chars~more";
        let app_special = Router::new()
            .route("/api/stream", get(|| async { "sse-ok" }))
            .layer(axum::middleware::from_fn(auth_middleware))
            .layer(axum::extract::Extension(special_token.to_string()));

        let resp = app_special
            .oneshot(
                Request::builder()
                    .uri(format!("/api/stream?token={}", special_token))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn test_multiple_public_routes() {
        let test_app = Router::new()
            .route("/health", get(|| async { "ok" }))
            .route("/api/config", get(|| async { "config-ok" }))
            .route("/api/connect-info", get(|| async { "connect-ok" }))
            .route("/api/stream", get(|| async { "sse-ok" }))
            .route("/api/agents", get(|| async { "agents-ok" }))
            .layer(axum::middleware::from_fn(auth_middleware))
            .layer(axum::extract::Extension(test_token()));

        for path in ["/api/config", "/api/connect-info"] {
            let resp = test_app
                .clone()
                .oneshot(
                    Request::builder()
                        .uri(path)
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::OK, "GET {} should return 200", path);
        }
    }
}
