use axum::{
    extract::Request,
    http::{StatusCode, header},
    middleware::Next,
    response::Response,
};

/// Bearer token auth middleware. Checks Authorization header against stored token.
/// Public routes (health, config, connect-info) skip auth.
pub async fn auth_middleware(
    req: Request,
    next: Next,
) -> Result<Response, StatusCode> {
    let path = req.uri().path().to_string();

    // Public routes that skip auth
    // /api/stream is public because EventSource can't send custom headers
    let public_paths = ["/health", "/api/config", "/api/connect-info", "/api/stream"];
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
        // No token configured, allow all
        return Ok(next.run(req).await);
    }

    let auth_header = req
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok());

    match auth_header {
        Some(header) if header.starts_with("Bearer ") => {
            let provided = &header[7..];
            if provided == expected_token {
                Ok(next.run(req).await)
            } else {
                Err(StatusCode::FORBIDDEN)
            }
        }
        _ => Err(StatusCode::UNAUTHORIZED),
    }
}
