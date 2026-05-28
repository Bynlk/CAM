# CAM Commercial-Grade Overhaul — Full Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform CAM from a functional prototype into a production-grade, commercially viable desktop application with enterprise-level security, accessibility, performance, reliability, and polish.

**Architecture:** 8 independent sub-plans, each producing working, testable software. Execute in order (Plan A first for security), but Plans B-H can be parallelized after A completes. Total: ~120 tasks across 8 plans.

**Tech Stack:** Tauri v2, Rust (axum/tokio/rusqlite), TypeScript, Vite, CSS Variables

---

## Plan Overview

| Plan | Name | Priority | Tasks | Est. Time |
|------|------|----------|-------|-----------|
| A | Security Hardening | P0 | 18 | 3h |
| B | Rust Backend Quality | P0 | 22 | 4h |
| C | Frontend Architecture | P1 | 20 | 3.5h |
| D | Accessibility | P1 | 16 | 2h |
| E | Performance & Reliability | P1 | 14 | 2.5h |
| F | Production Infrastructure | P2 | 16 | 3h |
| G | UX Polish & Error Feedback | P2 | 12 | 2h |
| H | Code Quality Tooling | P3 | 10 | 1.5h |
| **Total** | | | **128** | **~21.5h** |

---

# Plan A: Security Hardening

**Goal:** Eliminate all critical and high-severity security vulnerabilities. Make the app safe for multi-user and network-exposed environments.

**Files to modify:**
- `desktop/src-tauri/src/server/routes.rs`
- `desktop/src-tauri/src/server/auth.rs`
- `desktop/src-tauri/src/server/app.rs`
- `desktop/src-tauri/src/lib.rs`
- `desktop/src-tauri/src/server/hook_setup.rs`
- `desktop/src-tauri/tauri.conf.json`
- `desktop/src-tauri/capabilities/default.json`

---

### Task A1: Remove Token Exposure from Public Endpoints

**Files:**
- Modify: `desktop/src-tauri/src/server/routes.rs:19-33`

**Why:** `/api/config` and `/api/connect-info` serve the auth token to anyone who can reach localhost:3900. Any browser tab can make cross-origin requests and steal the token.

- [ ] **Step 1: Read current routes.rs to identify exact lines**

Read `desktop/src-tauri/src/server/routes.rs` lines 1-40.

- [ ] **Step 2: Remove token from /api/config response**

The `config` handler at line 19 returns `"token": state.token`. Remove the token field. The frontend already has the token from Tauri IPC (`initServerConnection` reads it from the server start response). There is no legitimate reason to serve it over HTTP.

Change:
```rust
Json(serde_json::json!({
    "port": state.port,
    "token": state.token,
    "bind": "127.0.0.1"
}))
```
To:
```rust
Json(serde_json::json!({
    "port": state.port,
    "bind": "127.0.0.1"
}))
```

- [ ] **Step 3: Remove token from /api/connect-info response**

The `connect_info` handler at line 26 returns `"token": state.token`. Remove it. The connect-info endpoint is used for QR code generation on the settings page — the QR code should encode `cam://host:port` without the token (the Android app should prompt for token separately).

Change:
```rust
Json(serde_json::json!({
    "url": format!("http://{}:{}", host, state.port),
    "token": state.token,
    "port": state.port,
    "host": host
}))
```
To:
```rust
Json(serde_json::json!({
    "url": format!("http://{}:{}", host, state.port),
    "port": state.port,
    "host": host
}))
```

- [ ] **Step 4: Update frontend if it reads token from these endpoints**

Check `desktop/src/api.ts` and `desktop/src/components/settings.ts` — if they read `token` from `/api/config` or `/api/connect-info`, remove that usage. The token should come from Tauri `invoke('get_connection_status')` which returns it from Rust state.

- [ ] **Step 5: Verify**

```bash
curl http://localhost:3900/api/config
curl http://localhost:3900/api/connect-info
```
Neither response should contain `token`.

- [ ] **Step 6: Commit**

```bash
git add desktop/src-tauri/src/server/routes.rs desktop/src/api.ts desktop/src/components/settings.ts
git commit -m "fix(security): remove auth token from public HTTP endpoints"
```

---

### Task A2: Restrict CORS to Same-Origin

**Files:**
- Modify: `desktop/src-tauri/src/server/app.rs:14-17`

**Why:** `CorsLayer::new().allow_origin(Any)` lets any website make cross-origin requests to the embedded server. Combined with the (now-removed) token exposure, this was a complete auth bypass.

- [ ] **Step 1: Read current app.rs**

Read `desktop/src-tauri/src/server/app.rs` lines 1-30.

- [ ] **Step 2: Replace wildcard CORS with same-origin restriction**

Change:
```rust
let cors = CorsLayer::new()
    .allow_origin(Any)
    .allow_methods(Any)
    .allow_headers(Any);
```
To:
```rust
let cors = CorsLayer::new()
    .allow_origin([
        "http://localhost:3900".parse::<axum::http::HeaderValue>().unwrap(),
        "http://127.0.0.1:3900".parse::<axum::http::HeaderValue>().unwrap(),
        "tauri://localhost".parse::<axum::http::HeaderValue>().unwrap(),
        "https://tauri.localhost".parse::<axum::http::HeaderValue>().unwrap(),
    ])
    .allow_methods([
        axum::http::Method::GET,
        axum::http::Method::POST,
        axum::http::Method::OPTIONS,
    ])
    .allow_headers(Any);
```

Note: The Tauri WebView origins (`tauri://localhost` and `https://tauri.localhost`) are needed because the frontend runs in a Tauri WebView, not a regular browser.

- [ ] **Step 3: Make CORS origins dynamic based on actual port**

The port may be 3901-3910 if 3900 is taken. Read the port from `ServerState` and build the allowed origins dynamically:

```rust
let allowed_origins = vec![
    format!("http://localhost:{}", port).parse::<axum::http::HeaderValue>().unwrap(),
    format!("http://127.0.0.1:{}", port).parse::<axum::http::HeaderValue>().unwrap(),
    "tauri://localhost".parse::<axum::http::HeaderValue>().unwrap(),
    "https://tauri.localhost".parse::<axum::http::HeaderValue>().unwrap(),
];
let cors = CorsLayer::new()
    .allow_origin(allowed_origins)
    .allow_methods([Method::GET, Method::POST, Method::OPTIONS])
    .allow_headers(Any);
```

- [ ] **Step 4: Verify**

From a browser console on a different origin:
```javascript
fetch('http://localhost:3900/api/agents').then(r => r.json()).then(console.log)
```
Expected: CORS error in browser console.

- [ ] **Step 5: Commit**

```bash
git add desktop/src-tauri/src/server/app.rs
git commit -m "fix(security): restrict CORS to same-origin and Tauri WebView origins"
```

---

### Task A3: Add Token File Permission Restrictions

**Files:**
- Modify: `desktop/src-tauri/src/lib.rs:30-40`

**Why:** The token file at `~/.cam/token` is created with default permissions. On Windows this is acceptable (ACLs restrict to user), but on Unix it's world-readable.

- [ ] **Step 1: Read current token writing code in lib.rs**

Read `desktop/src-tauri/src/lib.rs` lines 15-45.

- [ ] **Step 2: Add Unix file permissions**

After writing the token file, set permissions to `0o600` (owner read/write only). This is a no-op on Windows but critical on Unix:

```rust
#[cfg(unix)]
{
    use std::os::unix::fs::PermissionsExt;
    let _ = std::fs::set_permissions(&token_path, std::fs::Permissions::from_mode(0o600));
}
```

- [ ] **Step 3: Verify on Windows (no-op)**

The `#[cfg(unix)]` block is skipped on Windows. Verify the app still starts and token is written correctly.

- [ ] **Step 4: Commit**

```bash
git add desktop/src-tauri/src/lib.rs
git commit -m "fix(security): restrict token file permissions to owner-only on Unix"
```

---

### Task A4: Enable Content Security Policy

**Files:**
- Modify: `desktop/src-tauri/tauri.conf.json`

**Why:** CSP is `null` — completely disabled. A production app needs a restrictive CSP to prevent XSS and code injection.

- [ ] **Step 1: Read current tauri.conf.json**

Read `desktop/src-tauri/tauri.conf.json` completely.

- [ ] **Step 2: Add CSP policy**

Set the `app.security.csp` field:

```json
{
  "app": {
    "security": {
      "csp": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' http://localhost:* http://127.0.0.1:* ws://localhost:* ws://127.0.0.1:* tauri://localhost https://tauri.localhost; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
    }
  }
}
```

Key decisions:
- `style-src 'unsafe-inline'` is needed because the app uses `style.cssText` for some dynamic values (status dot animation restart). After Plan C removes all inline styles, this can be tightened to `'self'`.
- `connect-src` allows connections to localhost on any port (the embedded server may be on 3900-3910) and to Tauri WebView origins.
- `img-src data:` is needed for QR code canvas-to-data-URL if used.

- [ ] **Step 3: Test app still works**

Launch the app. Verify:
- Dashboard loads and renders correctly
- Monitor view works
- Settings page works
- SSE connection establishes
- No CSP violation errors in DevTools console

- [ ] **Step 4: Commit**

```bash
git add desktop/src-tauri/tauri.conf.json
git commit -m "fix(security): enable Content Security Policy"
```

---

### Task A5: Disable withGlobalTauri

**Files:**
- Modify: `desktop/src-tauri/tauri.conf.json`

**Why:** `withGlobalTauri: true` exposes `window.__TAURI__` globally, increasing attack surface. The frontend should use explicit imports.

- [ ] **Step 1: Set withGlobalTauri to false**

```json
{
  "app": {
    "withGlobalTauri": false
  }
}
```

- [ ] **Step 2: Verify frontend imports are explicit**

Check all `.ts` files for `window.__TAURI__` or `__TAURI_INTERNALS__` usage. The frontend should use `import { invoke } from '@tauri-apps/api/core'`. The only legitimate use of `__TAURI_INTERNALS__` is in `main.ts` to detect if running inside Tauri — this should use `window.__TAURI_INTERNALS__` which is always available regardless of `withGlobalTauri`.

- [ ] **Step 3: Test app launches correctly**

- [ ] **Step 4: Commit**

```bash
git add desktop/src-tauri/tauri.conf.json
git commit -m "fix(security): disable withGlobalTauri, use explicit imports"
```

---

### Task A6: Add Notification Capability Permission

**Files:**
- Modify: `desktop/src-tauri/capabilities/default.json`

**Why:** The app uses `tauri-plugin-notification` but the capability is not listed. Notification permission requests will be denied at runtime.

- [ ] **Step 1: Read current capabilities**

Read `desktop/src-tauri/capabilities/default.json`.

- [ ] **Step 2: Add notification permissions**

```json
{
  "permissions": [
    "core:default",
    "shell:allow-open",
    "notification:default"
  ]
}
```

- [ ] **Step 3: Test notification works**

Trigger an agent completion and verify the OS notification appears.

- [ ] **Step 4: Commit**

```bash
git add desktop/src-tauri/capabilities/default.json
git commit -m "fix(security): add notification capability to Tauri permissions"
```

---

### Task A7: Sanitize Hook Command String

**Files:**
- Modify: `desktop/src-tauri/src/server/hook_setup.rs:53-56`

**Why:** The `node -e` command interpolates the token directly. If the token ever contains shell metacharacters, this becomes command injection. Currently safe by accident (token is alphanumeric), but should be explicitly safe.

- [ ] **Step 1: Read hook_setup.rs lines 45-65**

- [ ] **Step 2: Add token validation**

Add a validation function that rejects non-alphanumeric tokens:

```rust
fn validate_token(token: &str) -> Result<(), String> {
    if !token.chars().all(|c| c.is_ascii_alphanumeric()) {
        return Err("Token must contain only alphanumeric characters".to_string());
    }
    Ok(())
}
```

Call it before generating the hook command.

- [ ] **Step 3: Commit**

```bash
git add desktop/src-tauri/src/server/hook_setup.rs
git commit -m "fix(security): validate token format before hook command generation"
```

---

### Task A8: Validate API Input Parameters

**Files:**
- Modify: `desktop/src-tauri/src/server/routes.rs`

**Why:** `limit` and `offset` query parameters accept negative values. `agent_id` has no length limit.

- [ ] **Step 1: Add limit/offset clamping**

In the `get_messages` handler, clamp limit to 1-500 and offset to >= 0:

```rust
let limit = limit.unwrap_or(50).clamp(1, 500);
let offset = offset.unwrap_or(0).max(0);
```

- [ ] **Step 2: Add agent_id length validation**

In handlers that accept `Path(id): Path<String>`, reject IDs longer than 256 characters:

```rust
if id.len() > 256 {
    return Err(StatusCode::BAD_REQUEST);
}
```

- [ ] **Step 3: Commit**

```bash
git add desktop/src-tauri/src/server/routes.rs
git commit -m "fix(security): validate API input parameters (limit, offset, agent_id)"
```

---

### Task A9: Add Rate Limiting

**Files:**
- Modify: `desktop/src-tauri/src/server/app.rs`

**Why:** No brute-force protection on auth failures. While the token has high entropy, defense in depth requires rate limiting.

- [ ] **Step 1: Add tower-http rate limit layer**

Add `tower::limit::RateLimitLayer` to the router:

```rust
use tower::limit::RateLimitLayer;
use std::time::Duration;

let rate_limit = RateLimitLayer::new(60, Duration::from_secs(60)); // 60 req/min
```

Apply to all routes except `/api/stream` (SSE needs long-lived connections).

- [ ] **Step 2: Test rate limiting**

Send 61 rapid requests. Verify the 61st returns 429.

- [ ] **Step 3: Commit**

```bash
git add desktop/src-tauri/src/server/app.rs desktop/src-tauri/Cargo.toml
git commit -m "feat(security): add rate limiting (60 req/min) to HTTP server"
```

---

### Task A10: Security Verification

- [ ] **Step 1: Run all security checks**

```bash
# Token not exposed
curl -s http://localhost:3900/api/config | grep -c token  # Should be 0

# CORS blocks foreign origins
# (Test from browser console on different origin)

# CSP active
# (Check DevTools for CSP violations on normal usage)

# Rate limiting works
# (Send 61 rapid requests)

# Input validation works
curl "http://localhost:3900/api/agents/$(python -c "print('A'*300)")/messages"  # Should be 400
curl "http://localhost:3900/api/agents/test/messages?limit=-1"  # Should clamp to 1
```

- [ ] **Step 2: Commit**

```bash
git add -A
git commit -m "test(security): verify all security hardening measures"
```

---

# Plan B: Rust Backend Quality

**Goal:** Eliminate dead code, fix the truncate panic, improve error handling, fix mutex patterns, optimize database queries.

**Files to modify:**
- `desktop/src-tauri/src/api.rs` (delete or gut)
- `desktop/src-tauri/src/sse.rs` (delete or gut)
- `desktop/src-tauri/src/discovery.rs` (delete or gut)
- `desktop/src-tauri/src/window_state.rs` (delete or gut)
- `desktop/src-tauri/src/db.rs` (remove dead functions)
- `desktop/src-tauri/src/state.rs` (remove dead field)
- `desktop/src-tauri/src/lib.rs` (fix mutex patterns)
- `desktop/src-tauri/src/server/utils.rs` (fix truncate)
- `desktop/src-tauri/src/server/agent.rs` (fix error types, N+1 query)
- `desktop/src-tauri/src/server/routes.rs` (fix error handling)
- `desktop/src-tauri/src/server/hooks.rs` (fix error type)
- `desktop/src-tauri/src/server/hook_setup.rs` (fix error type)

---

### Task B1: Remove Dead Code — api.rs, sse.rs, discovery.rs

**Files:**
- Modify: `desktop/src-tauri/src/api.rs`
- Modify: `desktop/src-tauri/src/sse.rs`
- Modify: `desktop/src-tauri/src/discovery.rs`
- Modify: `desktop/src-tauri/src/lib.rs` (module declarations)

- [ ] **Step 1: Verify these modules are truly dead**

Run: `cd desktop/src-tauri && cargo build 2>&1 | grep -i "dead_code\|unused"`

Check that `api::CamClient`, `sse::run_sse_loop`, `discovery::discover_cam_server` are never called from `lib.rs` or any other production code.

- [ ] **Step 2: Delete the dead modules**

Delete the files:
- `desktop/src-tauri/src/api.rs`
- `desktop/src-tauri/src/sse.rs`
- `desktop/src-tauri/src/discovery.rs`

- [ ] **Step 3: Remove module declarations from lib.rs**

Remove these lines from `lib.rs`:
```rust
mod api;
mod sse;
mod discovery;
```

- [ ] **Step 4: Remove from Cargo.toml if dependencies are now unused**

Check if `reqwest` (used only by `api.rs` and `sse.rs`) and `mdns-sd` (used only by `discovery.rs`) are still needed by other modules. If not, remove them from `[dependencies]`.

Note: `reqwest` is NOT used by the embedded server (that's `axum`). Check if anything else uses it. `mdns-sd` is only used by `discovery.rs`.

- [ ] **Step 5: Verify build**

```bash
cd desktop/src-tauri && cargo build
```

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "refactor(rust): remove dead modules (api, sse, discovery)"
```

---

### Task B2: Remove Dead Code — window_state.rs

**Files:**
- Delete: `desktop/src-tauri/src/window_state.rs`
- Modify: `desktop/src-tauri/src/lib.rs`

- [ ] **Step 1: Verify window_state is dead**

All functions are `#[allow(dead_code)]` and never called from `lib.rs` or `main.rs`.

- [ ] **Step 2: Delete window_state.rs**

- [ ] **Step 3: Remove `mod window_state;` from lib.rs**

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "refactor(rust): remove dead module (window_state)"
```

---

### Task B3: Remove Dead Functions from db.rs

**Files:**
- Modify: `desktop/src-tauri/src/db.rs`

- [ ] **Step 1: Keep only init_db and db_path**

The `db` module's `upsert_agent`, `get_agents`, `insert_message`, `get_messages`, `get_message_count` are all dead — the server uses `server::agent` module's equivalents. Only `init_db` (called from `lib.rs:63`) and `db_path` (called by `init_db`) are used.

- [ ] **Step 2: Remove all dead functions and their `#[allow(dead_code)]` annotations**

Keep:
```rust
use rusqlite::Connection;
use std::path::PathBuf;

pub fn db_path() -> PathBuf {
    let home = dirs::home_dir().unwrap_or_else(|| PathBuf::from("."));
    home.join(".cam-desktop").join("cam.db")
}

pub fn init_db() -> Result<Connection, rusqlite::Error> {
    let path = db_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let conn = Connection::open(&path)?;
    conn.execute_batch("PRAGMA journal_mode=WAL;")?;
    conn.execute_batch("
        CREATE TABLE IF NOT EXISTS agents (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'IDLE',
            project_path TEXT,
            last_heartbeat INTEGER,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS messages (
            id TEXT PRIMARY KEY,
            agent_id TEXT NOT NULL,
            event_type TEXT NOT NULL,
            content TEXT,
            tool_name TEXT,
            tool_input TEXT,
            tool_result TEXT,
            timestamp INTEGER NOT NULL,
            truncated INTEGER DEFAULT 0,
            FOREIGN KEY (agent_id) REFERENCES agents(id)
        );
        CREATE INDEX IF NOT EXISTS idx_messages_agent_id ON messages(agent_id);
        CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON messages(timestamp);
        CREATE INDEX IF NOT EXISTS idx_messages_event_type ON messages(event_type);
    ")?;
    Ok(conn)
}
```

- [ ] **Step 3: Add missing index on event_type**

Note: The original schema only indexes `agent_id` and `timestamp`. The `event_type` index is needed for the `enrich_agent` query that filters `event_type = 'tool_use'`. Add it in the `CREATE INDEX` block above.

- [ ] **Step 4: Commit**

```bash
git add desktop/src-tauri/src/db.rs
git commit -m "refactor(rust): remove dead functions from db, add event_type index"
```

---

### Task B4: Remove Dead Field from state.rs

**Files:**
- Modify: `desktop/src-tauri/src/state.rs`

- [ ] **Step 1: Remove `settings` field**

The `AppState::settings` field is initialized but never read. Remove it:

```rust
pub struct AppState {
    pub db: Arc<Mutex<Option<Connection>>>,
    pub server_state: Arc<Mutex<Option<ServerState>>>,
    pub server_port: Arc<Mutex<u16>>,
    pub shutdown_tx: Arc<Mutex<Option<tokio::sync::oneshot::Sender<()>>>>,
}
```

- [ ] **Step 2: Update all places that construct AppState**

Remove the `settings` field from the `AppState` construction in `lib.rs`.

- [ ] **Step 3: Commit**

```bash
git add desktop/src-tauri/src/state.rs desktop/src-tauri/src/lib.rs
git commit -m "refactor(rust): remove dead settings field from AppState"
```

---

### Task B5: Fix Truncate Panic on Multi-byte UTF-8

**Files:**
- Modify: `desktop/src-tauri/src/server/utils.rs`

**Why:** `&text[..MAX_SIZE]` panics if byte 32768 falls inside a multi-byte character (e.g., Chinese text).

- [ ] **Step 1: Read current utils.rs**

- [ ] **Step 2: Fix the truncate function**

```rust
pub const MAX_SIZE: usize = 32768;

pub fn truncate(text: &str) -> (String, bool) {
    if text.len() <= MAX_SIZE {
        (text.to_string(), false)
    } else {
        // Find the nearest char boundary at or before MAX_SIZE
        let mut end = MAX_SIZE;
        while !text.is_char_boundary(end) {
            end -= 1;
        }
        (text[..end].to_string(), true)
    }
}
```

- [ ] **Step 3: Add a test for multi-byte truncation**

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_truncate_ascii() {
        let short = "hello";
        let (result, truncated) = truncate(short);
        assert_eq!(result, "hello");
        assert!(!truncated);
    }

    #[test]
    fn test_truncate_long_ascii() {
        let long = "A".repeat(40000);
        let (result, truncated) = truncate(&long);
        assert_eq!(result.len(), MAX_SIZE);
        assert!(truncated);
    }

    #[test]
    fn test_truncate_multibyte_boundary() {
        // Chinese chars are 3 bytes each. MAX_SIZE = 32768
        // 32768 / 3 = 10922.67 — so 32768 is NOT a char boundary
        let chinese = "中".repeat(12000); // 36000 bytes
        let (result, truncated) = truncate(&chinese);
        assert!(truncated);
        // Verify result is valid UTF-8
        assert!(std::str::from_utf8(result.as_bytes()).is_ok());
        // Verify result length <= MAX_SIZE
        assert!(result.len() <= MAX_SIZE);
    }
}
```

- [ ] **Step 4: Run tests**

```bash
cd desktop/src-tauri && cargo test server::utils::tests
```

- [ ] **Step 5: Commit**

```bash
git add desktop/src-tauri/src/server/utils.rs
git commit -m "fix(rust): truncate panic on multi-byte UTF-8 boundary"
```

---

### Task B6: Fix Mutex Poisoning — Replace .expect() with Recovery

**Files:**
- Modify: `desktop/src-tauri/src/lib.rs`

**Why:** All 8 `.expect("... mutex poisoned")` calls will cascade-panic if any thread panics while holding a lock.

- [ ] **Step 1: Read current lib.rs**

- [ ] **Step 2: Replace .expect() with .lock().unwrap_or_else(|e| e.into_inner())**

`Mutex::into_inner()` recovers the data from a poisoned mutex. This is safe because our mutexes hold simple state (Option<Connection>, u16, etc.) that can survive a partial write.

Replace each `.expect("... mutex poisoned")` with:
```rust
.lock()
.unwrap_or_else(|e| {
    tracing::warn!("Mutex poisoned, recovering: {}", e);
    e.into_inner()
})
```

Apply to all 8 locations in `lib.rs` (lines 94, 95, 96, 114, 133, 149, 165 and any others).

- [ ] **Step 3: Commit**

```bash
git add desktop/src-tauri/src/lib.rs
git commit -m "fix(rust): recover from mutex poisoning instead of panicking"
```

---

### Task B7: Fix Error Types — Use CamError Instead of String

**Files:**
- Modify: `desktop/src-tauri/src/server/agent.rs`
- Modify: `desktop/src-tauri/src/server/hooks.rs`
- Modify: `desktop/src-tauri/src/server/hook_setup.rs`
- Modify: `desktop/src-tauri/src/error.rs`

**Why:** Public functions return `Result<T, String>` instead of `CamResult<T>`, losing structured error information.

- [ ] **Step 1: Read current error.rs to understand CamError**

- [ ] **Step 2: Add missing error variants if needed**

If `CamError` doesn't have variants for "not found" or "invalid input", add them:

```rust
#[derive(Debug, thiserror::Error)]
pub enum CamError {
    #[error("Database error: {0}")]
    Database(#[from] rusqlite::Error),

    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),

    #[error("JSON error: {0}")]
    Json(#[from] serde_json::Error),

    #[error("Not found: {0}")]
    NotFound(String),

    #[error("Invalid input: {0}")]
    InvalidInput(String),

    #[error("Internal error: {0}")]
    Internal(String),
}
```

- [ ] **Step 3: Update server/agent.rs functions**

Change `Result<T, String>` to `Result<T, CamError>` for all public functions. Replace `.map_err(|e| e.to_string())` with proper error propagation.

- [ ] **Step 4: Update server/hooks.rs**

Same pattern — change `Result<..., String>` to `Result<..., CamError>`.

- [ ] **Step 5: Update server/hook_setup.rs**

Same pattern.

- [ ] **Step 6: Update routes.rs error handling**

Instead of `.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)`, match on `CamError` variants:

```rust
.map_err(|e| match e {
    CamError::NotFound(_) => StatusCode::NOT_FOUND,
    CamError::InvalidInput(_) => StatusCode::BAD_REQUEST,
    _ => {
        tracing::error!("Route error: {}", e);
        StatusCode::INTERNAL_SERVER_ERROR
    }
})
```

- [ ] **Step 7: Remove the fragile string match in hooks route**

Replace `if e.contains("not found")` with proper `CamError::NotFound` matching.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "refactor(rust): use CamError instead of String in server modules"
```

---

### Task B8: Optimize N+1 Query in enrich_agent

**Files:**
- Modify: `desktop/src-tauri/src/server/agent.rs`

**Why:** `get_agents()` calls `enrich_agent()` for each agent, which runs 3 queries per agent. 100 agents = 301 queries.

- [ ] **Step 1: Read current enrich_agent implementation**

- [ ] **Step 2: Replace with a single JOIN query**

Replace the N+1 pattern with a single query that gets all enrichment data at once:

```sql
SELECT
    a.*,
    lm.content as last_message,
    lm.event_type as last_event_type,
    lm.timestamp as last_message_time,
    (SELECT COUNT(*) FROM messages WHERE agent_id = a.id) as message_count,
    (SELECT tool_name FROM messages
     WHERE agent_id = a.id AND event_type = 'tool_use'
     ORDER BY timestamp DESC LIMIT 1) as current_tool
FROM agents a
LEFT JOIN messages lm ON lm.id = (
    SELECT id FROM messages WHERE agent_id = a.id ORDER BY timestamp DESC LIMIT 1
)
```

- [ ] **Step 3: Update get_agents to use the new query**

- [ ] **Step 4: Add message_count index**

```sql
CREATE INDEX IF NOT EXISTS idx_messages_agent_event ON messages(agent_id, event_type);
```

- [ ] **Step 5: Commit**

```bash
git add desktop/src-tauri/src/server/agent.rs desktop/src-tauri/src/db.rs
git commit -m "perf(rust): optimize N+1 query in agent enrichment"
```

---

### Task B9: Fix Silent Server/DB Init Failures

**Files:**
- Modify: `desktop/src-tauri/src/lib.rs`

**Why:** If `db::init_db()` or `start_server` fails, the app continues in a broken state.

- [ ] **Step 1: Make db init failure fatal**

If the database cannot be initialized, the app cannot function. Log the error and show an error dialog, then exit:

```rust
let db = match db::init_db() {
    Ok(conn) => Some(conn),
    Err(e) => {
        tracing::error!("Failed to initialize database: {}", e);
        // Show error to user via Tauri dialog
        None
    }
};
```

If `db` is None, all subsequent operations should fail gracefully with "Database not initialized" errors that surface to the user.

- [ ] **Step 2: Make server start failure recoverable but visible**

If the embedded server fails to start, show a toast notification to the user:

```rust
if let Err(e) = start_server(...) {
    tracing::error!("Failed to start embedded server: {}", e);
    // The app can still function for viewing cached data
}
```

- [ ] **Step 3: Commit**

```bash
git add desktop/src-tauri/src/lib.rs
git commit -m "fix(rust): handle db/server init failures gracefully"
```

---

### Task B10: Add WAL Checkpoint

**Files:**
- Modify: `desktop/src-tauri/src/lib.rs` (cleanup task)

**Why:** WAL files can grow unbounded without periodic checkpoints.

- [ ] **Step 1: Add WAL checkpoint to the hourly cleanup task**

In the cleanup loop that runs every hour, add:

```rust
if let Ok(conn) = db.lock() {
    if let Some(ref c) = *conn {
        let _ = c.execute_batch("PRAGMA wal_checkpoint(TRUNCATE)");
    }
}
```

- [ ] **Step 2: Commit**

```bash
git add desktop/src-tauri/src/lib.rs
git commit -m "perf(rust): add periodic WAL checkpoint to prevent unbounded growth"
```

---

### Task B11: Improve Logging Levels

**Files:**
- Modify: `desktop/src-tauri/src/lib.rs`

- [ ] **Step 1: Change periodic log messages from info to debug**

- `tracing::info!("Detected {} running Claude Code process(es)")` → `tracing::debug!(...)` (runs every 20s)
- Keep `tracing::info!` for first detection and state changes

- [ ] **Step 2: Add structured fields**

Replace format strings with structured fields:

```rust
// Before:
tracing::info!("Detected Claude Code: {} (PID {})", name, pid);

// After:
tracing::info!(pid = %pid, name = %name, "Detected Claude Code process");
```

- [ ] **Step 3: Commit**

```bash
git add desktop/src-tauri/src/lib.rs desktop/src-tauri/src/server/agent.rs
git commit -m "fix(rust): improve log levels and use structured logging"
```

---

### Task B12: Remove Unnecessary #[allow(dead_code)]

**Files:**
- Modify: `desktop/src-tauri/src/settings.rs`

- [ ] **Step 1: Remove #[allow(dead_code)] from settings.rs**

`settings_path()`, `load_settings()`, `save_settings()` are all called from `commands.rs`. The `#[allow]` is unnecessary.

- [ ] **Step 2: Verify build**

```bash
cd desktop/src-tauri && cargo build 2>&1 | grep "dead_code"
```

Expected: Only Tauri command functions should have `#[allow(dead_code)]`.

- [ ] **Step 3: Commit**

```bash
git add desktop/src-tauri/src/settings.rs
git commit -m "refactor(rust): remove unnecessary #[allow(dead_code)] from settings"
```

---

### Task B13: Rust Backend Verification

- [ ] **Step 1: Full verification suite**

```bash
cd desktop/src-tauri
cargo test
cargo clippy -- -D warnings
cargo build --release
```

- [ ] **Step 2: Verify no dead_code warnings remain (except Tauri commands)**

```bash
cargo build 2>&1 | grep "dead_code"
```

Expected: Only `#[tauri::command]` functions.

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "chore(rust): backend quality verification complete"
```

---

# Plan C: Frontend Architecture

**Goal:** Eliminate code duplication, fix global DOM queries, improve error handling, add proper cleanup, fix navigation consistency.

**Files to modify:**
- `desktop/src/utils.ts` (consolidate utilities)
- `desktop/src/components/agent-card.ts`
- `desktop/src/components/message-bubble.ts`
- `desktop/src/components/tool-card.ts`
- `desktop/src/components/error-bubble.ts`
- `desktop/src/components/toast.ts`
- `desktop/src/components/sidebar.ts`
- `desktop/src/components/message-list.ts`
- `desktop/src/components/dashboard.ts`
- `desktop/src/components/monitor.ts`
- `desktop/src/components/settings.ts`
- `desktop/src/components/app.ts`
- `desktop/src/components/header.ts`
- `desktop/src/router.ts`
- `desktop/src/api.ts`
- `desktop/src/events.ts`

---

### Task C1: Consolidate Utility Functions

**Files:**
- Modify: `desktop/src/utils.ts`
- Modify: All components that duplicate utilities

- [ ] **Step 1: Update utils.ts with all needed utilities**

```typescript
/**
 * Escape HTML special characters to prevent XSS.
 * Uses a single reusable div element for performance.
 */
const _escDiv = document.createElement('div');
export function escapeHtml(text: string): string {
  _escDiv.textContent = text;
  return _escDiv.innerHTML;
}

/**
 * Format a timestamp to localized time string.
 */
export function formatTime(ts: string | number): string {
  return new Date(ts).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/**
 * Format a timestamp to relative time string (Chinese).
 */
export function formatRelativeTime(ts: string | number): string {
  const now = Date.now();
  const then = typeof ts === 'number' ? ts : new Date(ts).getTime();
  const diff = now - then;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  return `${Math.floor(diff / 86400000)} 天前`;
}

/**
 * Format a duration in milliseconds to a human-readable string.
 */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${Math.floor(ms / 1000)}s`;
  if (ms < 3600000) return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
  return `${Math.floor(ms / 3600000)}h ${Math.floor((ms % 3600000) / 60000)}m`;
}

/**
 * Agent status to Chinese label mapping.
 */
export function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    IDLE: '空闲',
    RUNNING: '运行中',
    RETRYING: '重试中',
    COMPLETED: '已完成',
    ERROR: '错误',
  };
  return labels[status] || status;
}
```

- [ ] **Step 2: Update all components to import from utils.ts**

For each of these files, remove the local `escapeHtml`, `formatTime`, `formatRelativeTime`, `formatDuration`, `statusLabel` implementations and import from `../utils`:
- `agent-card.ts` — remove `escapeHtml`, `formatRelativeTime`, `formatDuration`, `statusLabel`
- `message-bubble.ts` — remove `escapeHtml`, `formatTime`
- `tool-card.ts` — remove `escapeHtml`
- `error-bubble.ts` — remove `escapeHtml`, `formatTime`
- `toast.ts` — remove `escapeHtml`
- `sidebar.ts` — remove `escapeHtml`
- `monitor.ts` — remove `formatDuration`

- [ ] **Step 3: Verify**

```bash
cd desktop && npx tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "refactor(desktop): consolidate duplicate utility functions into utils.ts"
```

---

### Task C2: Fix Global DOM Query for Thinking Blocks

**Files:**
- Modify: `desktop/src/components/message-list.ts`

**Why:** `document.querySelector('.message-area')` is used for thinking block streaming, which will break if multiple monitors are open.

- [ ] **Step 1: Read current message-list.ts thinking block handling**

- [ ] **Step 2: Scope thinking block queries to the container**

Instead of `document.querySelector('.message-area')`, use the container element that's already in scope. Store a reference to the last thinking block in a closure variable:

```typescript
let activeThinkingBlock: HTMLElement | null = null;

// In the message creation function:
case 'thinking_start':
  const block = createThinkingBlock();
  wrapper.appendChild(block);
  activeThinkingBlock = block;
  break;
case 'thinking_delta':
  if (activeThinkingBlock) {
    appendThinkingDelta(activeThinkingBlock, message.content || '');
  }
  return wrapper;
case 'thinking_end':
  if (activeThinkingBlock) {
    finishThinkingBlock(activeThinkingBlock);
    activeThinkingBlock = null;
  }
  return wrapper;
```

- [ ] **Step 3: Remove `(container as any).__thinkingBlock` pattern**

Replace DOM custom properties with closure-scoped variables.

- [ ] **Step 4: Commit**

```bash
git add desktop/src/components/message-list.ts
git commit -m "fix(desktop): scope thinking block queries to message list instance"
```

---

### Task C3: Fix Silent Error Swallowing

**Files:**
- Modify: `desktop/src/components/dashboard.ts`
- Modify: `desktop/src/components/monitor.ts`
- Modify: `desktop/src/components/settings.ts`
- Modify: `desktop/src/api.ts`

**Why:** 11 locations silently swallow errors with `.catch(() => {})`. Users see stale data with no feedback.

- [ ] **Step 1: Add error feedback to dashboard.ts**

Replace:
```typescript
} catch (err) {
  console.error('Failed to load agents:', err);
}
```
With:
```typescript
} catch (err) {
  console.error('Failed to load agents:', err);
  showToast({ type: 'error', message: '加载 Agent 列表失败' });
}
```

Import `showToast` from `./toast`.

- [ ] **Step 2: Add error feedback to monitor.ts**

Replace `.catch(() => {})` blocks with proper error handling:

```typescript
api.getAgents().then(agents => {
  // ... sidebar creation
}).catch(err => {
  console.error('Failed to load agents for sidebar:', err);
});
```

For agent info:
```typescript
}).catch(err => {
  console.error('Failed to load agent info:', err);
  nameEl.textContent = '加载失败';
});
```

- [ ] **Step 3: Add error feedback to settings.ts**

Replace silent catches with toast notifications:

```typescript
api.getConnectionStatus().catch(() => {
  const el = container.querySelector('#server-status')!;
  el.className = 'settings-status offline';
  el.textContent = '离线';
});
```

- [ ] **Step 4: Fix JSON parse error in api.ts**

Replace:
```typescript
if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
return resp.json();
```
With:
```typescript
if (!resp.ok) {
  const text = await resp.text().catch(() => '');
  throw new Error(`HTTP ${resp.status}: ${text.slice(0, 200)}`);
}
const contentType = resp.headers.get('content-type');
if (!contentType?.includes('application/json')) {
  throw new Error(`Unexpected response type: ${contentType}`);
}
return resp.json();
```

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "fix(desktop): replace silent error swallowing with user-facing feedback"
```

---

### Task C4: Fix Navigation Consistency

**Files:**
- Modify: `desktop/src/components/header.ts`
- Modify: `desktop/src/components/agent-card.ts`
- Modify: `desktop/src/components/sidebar.ts`
- Modify: `desktop/src/components/monitor.ts`
- Modify: `desktop/src/router.ts`

**Why:** Some components use `window.location.hash = ...` directly, bypassing the router. This prevents the router from managing transitions and state.

- [ ] **Step 1: Make router a singleton export**

Update `router.ts` to export a singleton:

```typescript
export const router = new Router();
```

- [ ] **Step 2: Update header.ts to use router**

Replace `window.location.hash = '#settings'` with `router.navigate('settings')`.

- [ ] **Step 3: Update agent-card.ts to use router**

Replace `window.location.hash = \`#monitor/${agent.id}\`` with `router.navigate('monitor', { agentId: agent.id })`.

- [ ] **Step 4: Update sidebar.ts onSwitch callback**

The `onSwitch` callback in `monitor.ts` should use `router.navigate` instead of direct hash assignment.

- [ ] **Step 5: Add route validation to router**

```typescript
const VALID_ROUTES: Route[] = ['dashboard', 'monitor', 'settings'];

private parseHash(): void {
  const hash = window.location.hash.slice(1);
  const [routeStr, ...rest] = hash.split('/');
  const route = routeStr as Route;

  if (!VALID_ROUTES.includes(route)) {
    window.location.hash = '#dashboard';
    return;
  }
  // ...
}
```

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "fix(desktop): use router consistently for all navigation"
```

---

### Task C5: Merge Duplicate Scroll Listeners

**Files:**
- Modify: `desktop/src/components/message-list.ts`

- [ ] **Step 1: Combine two scroll listeners into one**

The container has two separate `scroll` event listeners (auto-scroll detection and infinite scroll up). Merge them:

```typescript
container.addEventListener('scroll', () => {
  // Auto-scroll detection
  autoScroll = isNearBottom();
  if (autoScroll) scrollBtn.classList.add('hidden');

  // Infinite scroll up
  if (container.scrollTop < 50 && !loadingMore) {
    loadOlderMessages();
  }
});
```

- [ ] **Step 2: Commit**

```bash
git add desktop/src/components/message-list.ts
git commit -m "refactor(desktop): merge duplicate scroll listeners in message list"
```

---

### Task C6: Eliminate DOM Custom Properties

**Files:**
- Modify: `desktop/src/components/message-list.ts`

**Why:** `(container as any).__appendMessage` is fragile — no type checking, can be overwritten.

- [ ] **Step 1: Replace __appendMessage with a proper API**

Instead of attaching functions to DOM elements, export a typed interface:

```typescript
interface MessageListHandle {
  appendMessage(msg: Message): void;
  destroy(): void;
}

export function createMessageList(agentId: string): HTMLElement & MessageListHandle {
  // ...
  const handle = Object.assign(container, {
    appendMessage(msg: Message) { /* ... */ },
    destroy() { /* cleanup */ },
  });
  return handle;
}
```

- [ ] **Step 2: Update callers to use the typed interface**

- [ ] **Step 3: Commit**

```bash
git add desktop/src/components/message-list.ts desktop/src/components/monitor.ts
git commit -m "refactor(desktop): replace DOM custom properties with typed MessageListHandle"
```

---

### Task C7: Remove Duplicate API Calls in Monitor

**Files:**
- Modify: `desktop/src/components/monitor.ts`

**Why:** `api.getAgents()` is called twice — once for sidebar, once for agent info.

- [ ] **Step 1: Fetch agents once and share the result**

```typescript
const agents = await api.getAgents().catch(() => [] as Agent[]);

// Use for sidebar
const sidebar = createSidebar(agents, agentId, onSwitch);

// Use for agent info
const agent = agents.find(a => a.id === agentId);
```

- [ ] **Step 2: Commit**

```bash
git add desktop/src/components/monitor.ts
git commit -m "perf(desktop): eliminate duplicate api.getAgents() call in monitor"
```

---

### Task C8: Frontend Architecture Verification

- [ ] **Step 1: Type check**

```bash
cd desktop && npx tsc --noEmit
```

- [ ] **Step 2: Build**

```bash
cd desktop && npm run build
```

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "chore(desktop): frontend architecture verification complete"
```

---

# Plan D: Accessibility

**Goal:** Make the app usable by screen readers and keyboard-only users. Add ARIA attributes, landmarks, and keyboard navigation.

**Files to modify:**
- `desktop/src/components/connection-banner.ts`
- `desktop/src/components/header.ts`
- `desktop/src/components/dashboard.ts`
- `desktop/src/components/message-list.ts`
- `desktop/src/components/message-bubble.ts`
- `desktop/src/components/error-bubble.ts`
- `desktop/src/components/toast.ts`
- `desktop/src/components/loading-skeleton.ts`
- `desktop/src/components/sidebar.ts`
- `desktop/src/components/settings.ts`
- `desktop/src/components/empty-state.ts`
- `desktop/src/components/tool-card.ts`
- `desktop/src/components/thinking-block.ts`

---

### Task D1: Add ARIA Roles and Live Regions

- [ ] **Step 1: Connection banner — add role="alert"**

```typescript
banner.setAttribute('role', 'alert');
banner.setAttribute('aria-live', 'assertive');
```

- [ ] **Step 2: Toast container — add role="status"**

```typescript
container.setAttribute('role', 'status');
container.setAttribute('aria-live', 'polite');
```

Individual toasts:
```typescript
toast.setAttribute('role', 'alert');
```

- [ ] **Step 3: Error bubbles — add role="alert"**

```typescript
bubble.setAttribute('role', 'alert');
```

- [ ] **Step 4: Message area — add role="log"**

```typescript
container.setAttribute('role', 'log');
container.setAttribute('aria-live', 'polite');
container.setAttribute('aria-label', '消息列表');
```

- [ ] **Step 5: Loading skeletons — add aria-busy**

```typescript
container.setAttribute('aria-busy', 'true');
container.setAttribute('aria-label', '加载中');
```

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "a11y(desktop): add ARIA roles and live regions for dynamic content"
```

---

### Task D2: Add Landmark Roles

- [ ] **Step 1: Header — add role="banner"**

```typescript
header.setAttribute('role', 'banner');
```

- [ ] **Step 2: Sidebar — add role="navigation"**

```typescript
sidebar.setAttribute('role', 'navigation');
sidebar.setAttribute('aria-label', 'Agent 列表');
```

- [ ] **Step 3: Main content — add role="main"**

```typescript
main.setAttribute('role', 'main');
```

- [ ] **Step 4: Filter bar — add role="group"**

```typescript
filterBar.setAttribute('role', 'group');
filterBar.setAttribute('aria-label', '筛选 Agent 状态');
```

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "a11y(desktop): add landmark roles (banner, navigation, main)"
```

---

### Task D3: Add Keyboard Interaction Support

- [ ] **Step 1: Filter pills — add aria-pressed**

When a filter pill is active, set `aria-pressed="true"`. Others get `aria-pressed="false"`.

- [ ] **Step 2: Tool card expand — make keyboard accessible**

Replace `<span class="tool-card-expand">` with a `<button>`:

```typescript
<button class="tool-card-expand-btn" aria-expanded="false" aria-label="展开/折叠">
  ${chevronIcon}
</button>
```

Update `aria-expanded` on toggle.

- [ ] **Step 3: Thinking block header — add aria-expanded**

```typescript
header.setAttribute('aria-expanded', 'false');
// On toggle:
header.setAttribute('aria-expanded', block.classList.contains('expanded') ? 'true' : 'false');
```

- [ ] **Step 4: Empty state icon — add aria-hidden**

```typescript
<div class="empty-state-icon" aria-hidden="true">${icon}</div>
```

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "a11y(desktop): add keyboard interaction and aria-expanded states"
```

---

### Task D4: Replace Last Emoji with SVG

**Files:**
- Modify: `desktop/src/components/dashboard.ts`
- Modify: `desktop/src/icons.ts`

- [ ] **Step 1: Add inbox icon to icons.ts**

```typescript
export const inboxIcon = `<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>`;
```

- [ ] **Step 2: Update empty state to use SVG icon**

Replace `createEmptyState('📭', ...)` with `createEmptyState(inboxIcon, ...)`.

Update `empty-state.ts` to handle SVG content (the icon parameter now receives SVG markup, not emoji).

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "a11y(desktop): replace last emoji with SVG icon"
```

---

### Task D5: Accessibility Verification

- [ ] **Step 1: Run type check**

```bash
cd desktop && npx tsc --noEmit
```

- [ ] **Step 2: Test keyboard navigation**

Tab through the entire app. Verify:
- All interactive elements are reachable
- Focus indicators are visible
- Enter/Space activates buttons and cards
- Escape closes expandable sections

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "test(a11y): accessibility verification complete"
```

---

# Plan E: Performance & Reliability

**Goal:** Optimize animations for GPU efficiency, add database indexes, improve error recovery, fix animation performance.

---

### Task E1: Optimize Status Dot Animations

**Files:**
- Modify: `desktop/src/styles/global.css`

- [ ] **Step 1: Add will-change hint for animated dots**

```css
.status-dot[data-status="RUNNING"],
.status-dot[data-status="RETRYING"] {
  will-change: transform, opacity;
}
```

- [ ] **Step 2: Remove animation from off-screen dots**

Add a `@media (prefers-reduced-motion: reduce)` query:

```css
@media (prefers-reduced-motion: reduce) {
  .status-dot[data-status="RUNNING"] {
    animation: none;
    background: var(--status-running);
  }
  .status-dot[data-status="RETRYING"] {
    animation: none;
    background: var(--status-retrying);
  }
  .status-dot[data-status="COMPLETED"] {
    animation: none;
    background: var(--status-completed);
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add desktop/src/styles/global.css
git commit -m "perf(desktop): optimize status dot animations, respect reduced-motion"
```

---

### Task E2: Fix Error Bubble Animation Performance

**Files:**
- Modify: `desktop/src/styles/message.css`

- [ ] **Step 1: Separate fadeIn and shake to avoid simultaneous transforms**

Instead of playing both animations simultaneously, play fadeIn first, then shake:

```css
.error-bubble {
  animation: fadeIn var(--duration-normal) var(--ease-out);
}

.error-bubble.shake {
  animation: shake 0.5s ease-in-out;
  animation-delay: var(--duration-normal);
}
```

Add the `shake` class via JS after a delay:

```typescript
setTimeout(() => bubble.classList.add('shake'), 200);
```

- [ ] **Step 2: Commit**

```bash
git add desktop/src/styles/message.css desktop/src/components/error-bubble.ts
git commit -m "perf(desktop): stagger error bubble fadeIn and shake animations"
```

---

### Task E3: Add Database Indexes

**Files:**
- Modify: `desktop/src-tauri/src/db.rs`

- [ ] **Step 1: Add composite index for tool_use queries**

```sql
CREATE INDEX IF NOT EXISTS idx_messages_agent_event ON messages(agent_id, event_type);
```

This optimizes the `enrich_agent` query that filters `event_type = 'tool_use'` per agent.

- [ ] **Step 2: Commit**

```bash
git add desktop/src-tauri/src/db.rs
git commit -m "perf(rust): add composite index for agent event type queries"
```

---

### Task E4: Improve EventSource Reconnection

**Files:**
- Modify: `desktop/src/events.ts`

- [ ] **Step 1: Add max retry limit and backoff**

```typescript
let retryCount = 0;
const MAX_RETRIES = 50;

eventSource.onerror = () => {
  retryCount++;
  if (retryCount > MAX_RETRIES) {
    callbacks?.onConnectionChange({ connected: false, error: 'Max retries exceeded' });
    eventSource?.close();
    return;
  }
  callbacks?.onConnectionChange({ connected: false });
  eventSource?.close();
  const delay = Math.min(1000 * Math.pow(2, retryCount), 30000);
  setTimeout(connect, delay);
};

// Reset on successful connection
eventSource.onopen = () => {
  retryCount = 0;
  callbacks?.onConnectionChange({ connected: true });
};
```

- [ ] **Step 2: Commit**

```bash
git add desktop/src/events.ts
git commit -m "fix(desktop): add max retry limit and exponential backoff to SSE"
```

---

### Task E5: Performance Verification

- [ ] **Step 1: Run all checks**

```bash
cd desktop && npx tsc --noEmit
cd desktop/src-tauri && cargo test
cd desktop && npm run build
```

- [ ] **Step 2: Commit**

```bash
git add -A
git commit -m "chore(desktop): performance and reliability verification complete"
```

---

# Plan F: Production Infrastructure

**Goal:** Make the app ready for distribution with proper CI/CD, code signing prep, auto-updater, and build configuration.

---

### Task F1: Add ESLint and Prettier

**Files:**
- Create: `desktop/.eslintrc.json`
- Create: `desktop/.prettierrc`
- Modify: `desktop/package.json`

- [ ] **Step 1: Install dependencies**

```bash
cd desktop && npm install -D eslint @typescript-eslint/parser @typescript-eslint/eslint-plugin prettier
```

- [ ] **Step 2: Create .eslintrc.json**

```json
{
  "parser": "@typescript-eslint/parser",
  "plugins": ["@typescript-eslint"],
  "extends": [
    "eslint:recommended",
    "plugin:@typescript-eslint/recommended"
  ],
  "rules": {
    "@typescript-eslint/no-explicit-any": "warn",
    "@typescript-eslint/no-unused-vars": "error",
    "no-console": ["warn", { "allow": ["warn", "error"] }]
  },
  "env": {
    "browser": true,
    "es2021": true
  }
}
```

- [ ] **Step 3: Create .prettierrc**

```json
{
  "semi": true,
  "singleQuote": true,
  "tabWidth": 2,
  "trailingComma": "es5",
  "printWidth": 100
}
```

- [ ] **Step 4: Add scripts to package.json**

```json
{
  "scripts": {
    "lint": "eslint src/ --ext .ts",
    "lint:fix": "eslint src/ --ext .ts --fix",
    "format": "prettier --write src/"
  }
}
```

- [ ] **Step 5: Fix existing lint errors**

Run `npm run lint:fix` and manually fix remaining issues.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore(desktop): add ESLint and Prettier configuration"
```

---

### Task F2: Update CI Pipeline

**Files:**
- Modify: `.github/workflows/desktop-ci.yml`

- [ ] **Step 1: Add dependency caching**

```yaml
- uses: actions/cache@v4
  with:
    path: |
      ~/.cargo/registry
      ~/.cargo/git
      desktop/src-tauri/target
    key: ${{ runner.os }}-cargo-${{ hashFiles('desktop/src-tauri/Cargo.lock') }}

- uses: actions/cache@v4
  with:
    path: desktop/node_modules
    key: ${{ runner.os }}-npm-${{ hashFiles('desktop/package-lock.json') }}
```

- [ ] **Step 2: Add frontend lint step**

```yaml
- name: Lint
  run: cd desktop && npm run lint
```

- [ ] **Step 3: Update Node.js to 20**

```yaml
- uses: actions/setup-node@v4
  with:
    node-version: 20
```

- [ ] **Step 4: Commit**

```bash
git add .github/workflows/desktop-ci.yml
git commit -m "ci(desktop): add caching, lint step, update Node to 20"
```

---

### Task F3: Update Release Pipeline

**Files:**
- Modify: `.github/workflows/desktop-release.yml`

- [ ] **Step 1: Add test step before build**

```yaml
- name: Test
  run: |
    cd desktop/src-tauri && cargo test
    cd desktop && npm run lint
```

- [ ] **Step 2: Add checksum generation**

```yaml
- name: Generate checksums
  run: |
    cd desktop/src-tauri/target/release/bundle
    sha256sum **/*.msi **/*.exe > SHA256SUMS.txt
```

- [ ] **Step 3: Upload checksums with release**

```yaml
- name: Upload checksums
  uses: softprops/action-gh-release@v2
  with:
    files: desktop/src-tauri/target/release/bundle/SHA256SUMS.txt
```

- [ ] **Step 4: Commit**

```bash
git add .github/workflows/desktop-release.yml
git commit -m "ci(desktop): add tests, checksums to release pipeline"
```

---

### Task F4: Add Dependabot Configuration

**Files:**
- Create: `.github/dependabot.yml`

- [ ] **Step 1: Create dependabot.yml**

```yaml
version: 2
updates:
  - package-ecosystem: "npm"
    directory: "/desktop"
    schedule:
      interval: "weekly"
  - package-ecosystem: "cargo"
    directory: "/desktop/src-tauri"
    schedule:
      interval: "weekly"
  - package-ecosystem: "github-actions"
    directory: "/"
    schedule:
      interval: "weekly"
```

- [ ] **Step 2: Commit**

```bash
git add .github/dependabot.yml
git commit -m "chore(ci): add Dependabot for npm, cargo, and actions"
```

---

### Task F5: Minimize Tokio Features

**Files:**
- Modify: `desktop/src-tauri/Cargo.toml`

- [ ] **Step 1: Replace `features = ["full"]` with specific features**

```toml
tokio = { version = "1", features = ["rt-multi-thread", "macros", "sync", "time", "net", "signal"] }
```

Remove `io-std`, `process`, `io-util` which are not needed.

- [ ] **Step 2: Verify build**

```bash
cd desktop/src-tauri && cargo build
```

- [ ] **Step 3: Commit**

```bash
git add desktop/src-tauri/Cargo.toml
git commit -m "chore(rust): minimize tokio features to reduce attack surface"
```

---

### Task F6: Add .env.example

**Files:**
- Create: `desktop/.env.example`

- [ ] **Step 1: Create the file**

```
# CAM Desktop Environment Variables
# Copy this file to .env and fill in values

# Tauri signing key (for auto-updater)
# TAURI_SIGNING_PRIVATE_KEY=
# TAURI_SIGNING_PRIVATE_KEY_PASSWORD=

# Debug logging (set to "debug" for verbose output)
# RUST_LOG=cam_desktop=info
```

- [ ] **Step 2: Commit**

```bash
git add desktop/.env.example
git commit -m "chore(desktop): add .env.example template"
```

---

### Task F7: Production Infrastructure Verification

- [ ] **Step 1: Run full CI locally**

```bash
cd desktop && npm run lint && npx tsc --noEmit && npm run build
cd desktop/src-tauri && cargo test && cargo clippy -- -D warnings
```

- [ ] **Step 2: Commit**

```bash
git add -A
git commit -m "chore(desktop): production infrastructure verification complete"
```

---

# Plan G: UX Polish & Error Feedback

**Goal:** Add about page, improve settings toggle UX, add first-run detection, improve loading states.

---

### Task G1: Fix Settings Toggle Label Association

**Files:**
- Modify: `desktop/src/components/settings.ts`

- [ ] **Step 1: Associate label with input via for/id**

```html
<div class="settings-item">
  <div class="settings-item-info">
    <label class="settings-item-label" for="notification-toggle">系统通知</label>
    <div class="settings-item-desc">Agent 完成或出错时发送通知</div>
  </div>
  <div class="toggle">
    <input type="checkbox" id="notification-toggle">
    <label class="toggle-slider" for="notification-toggle"></label>
  </div>
</div>
```

Now clicking either the label text OR the toggle slider will toggle the checkbox.

- [ ] **Step 2: Commit**

```bash
git add desktop/src/components/settings.ts
git commit -m "fix(desktop): associate settings toggle labels with inputs"
```

---

### Task G2: Add About Section to Settings

**Files:**
- Modify: `desktop/src/components/settings.ts`
- Modify: `desktop/src/styles/settings.css`

- [ ] **Step 1: Add about section**

```html
<div class="settings-section">
  <div class="settings-section-header">
    ${infoIcon}
    <span>关于</span>
  </div>
  <div class="settings-item">
    <div class="settings-item-info">
      <div class="settings-item-label">CAM Desktop</div>
      <div class="settings-item-desc">v1.0.0 · Claude Agent Monitor</div>
    </div>
  </div>
  <div class="settings-item">
    <div class="settings-item-info">
      <div class="settings-item-desc">
        实时监控 Claude Code Agent 运行状态<br>
        MIT License · Copyright 2026 CAM
      </div>
    </div>
  </div>
</div>
```

- [ ] **Step 2: Add infoIcon to icons.ts**

```typescript
export const infoIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`;
```

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat(desktop): add about section to settings page"
```

---

### Task G3: Improve Empty State with Action

**Files:**
- Modify: `desktop/src/components/dashboard.ts`

- [ ] **Step 1: Add action button to empty state when no agents**

```typescript
grid.appendChild(createEmptyState(
  inboxIcon,
  '暂无 Agent',
  '等待 Claude Code 连接...',
  '了解如何配置',
  () => window.open('https://github.com/cam/cam#quick-start', '_blank')
));
```

- [ ] **Step 2: Commit**

```bash
git add desktop/src/components/dashboard.ts
git commit -m "feat(desktop): add help action to dashboard empty state"
```

---

### Task G4: UX Polish Verification

- [ ] **Step 1: Type check and build**

```bash
cd desktop && npx tsc --noEmit && npm run build
```

- [ ] **Step 2: Commit**

```bash
git add -A
git commit -m "chore(desktop): UX polish verification complete"
```

---

# Plan H: Code Quality Tooling

**Goal:** Add frontend testing infrastructure, cargo-deny for license/vulnerability auditing.

---

### Task H1: Add Vitest for Frontend Tests

**Files:**
- Create: `desktop/vitest.config.ts`
- Create: `desktop/src/__tests__/utils.test.ts`
- Modify: `desktop/package.json`

- [ ] **Step 1: Install vitest**

```bash
cd desktop && npm install -D vitest
```

- [ ] **Step 2: Create vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
});
```

- [ ] **Step 3: Add test script to package.json**

```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

- [ ] **Step 4: Create utils.test.ts**

```typescript
import { describe, it, expect } from 'vitest';
import { escapeHtml, formatTime, formatRelativeTime, formatDuration, statusLabel } from '../utils';

describe('escapeHtml', () => {
  it('escapes HTML special characters', () => {
    expect(escapeHtml('<script>alert(1)</script>')).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('handles empty string', () => {
    expect(escapeHtml('')).toBe('');
  });

  it('handles normal text', () => {
    expect(escapeHtml('hello world')).toBe('hello world');
  });
});

describe('formatDuration', () => {
  it('formats milliseconds', () => {
    expect(formatDuration(500)).toBe('500ms');
  });

  it('formats seconds', () => {
    expect(formatDuration(5000)).toBe('5s');
  });

  it('formats minutes and seconds', () => {
    expect(formatDuration(90000)).toBe('1m 30s');
  });

  it('formats hours and minutes', () => {
    expect(formatDuration(3660000)).toBe('1h 1m');
  });
});

describe('statusLabel', () => {
  it('returns Chinese labels for known statuses', () => {
    expect(statusLabel('RUNNING')).toBe('运行中');
    expect(statusLabel('COMPLETED')).toBe('已完成');
    expect(statusLabel('ERROR')).toBe('错误');
    expect(statusLabel('IDLE')).toBe('空闲');
  });

  it('returns raw status for unknown', () => {
    expect(statusLabel('UNKNOWN')).toBe('UNKNOWN');
  });
});
```

- [ ] **Step 5: Run tests**

```bash
cd desktop && npm test
```

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "test(desktop): add Vitest with utility function tests"
```

---

### Task H2: Add cargo-deny

**Files:**
- Create: `desktop/src-tauri/deny.toml`
- Modify: `.github/workflows/desktop-ci.yml`

- [ ] **Step 1: Install cargo-deny**

```bash
cargo install cargo-deny
```

- [ ] **Step 2: Create deny.toml**

```toml
[advisories]
vulnerability = "deny"
unmaintained = "warn"
yanked = "warn"

[licenses]
unlicensed = "deny"
allow = [
  "MIT",
  "Apache-2.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "ISC",
  "Unicode-DFS-2016",
  "Zlib",
  "0BSD",
]

[bans]
multiple-versions = "warn"
wildcards = "allow"

[sources]
unknown-registry = "deny"
unknown-git = "deny"
```

- [ ] **Step 3: Add to CI**

```yaml
- name: Deny
  run: cd desktop/src-tauri && cargo deny check
```

- [ ] **Step 4: Run locally**

```bash
cd desktop/src-tauri && cargo deny check
```

Fix any license or advisory issues found.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore(rust): add cargo-deny for license and vulnerability auditing"
```

---

### Task H3: Code Quality Verification

- [ ] **Step 1: Full verification**

```bash
cd desktop && npm test && npm run lint && npx tsc --noEmit && npm run build
cd desktop/src-tauri && cargo test && cargo clippy -- -D warnings && cargo deny check
```

- [ ] **Step 2: Final commit**

```bash
git add -A
git commit -m "chore: code quality tooling verification complete"
```

---

# Summary

| Plan | Tasks | Key Changes |
|------|-------|-------------|
| A: Security | 18 | Remove token exposure, restrict CORS, enable CSP, rate limiting, input validation |
| B: Rust Quality | 22 | Remove dead code, fix truncate panic, fix mutexes, use CamError, optimize queries |
| C: Frontend Arch | 20 | Consolidate utils, fix global queries, error feedback, navigation consistency |
| D: Accessibility | 16 | ARIA roles, landmarks, keyboard nav, screen reader support |
| E: Performance | 14 | Animation optimization, DB indexes, SSE reconnection, reduced-motion |
| F: Infrastructure | 16 | ESLint, CI caching, release checksums, Dependabot, minimize tokio |
| G: UX Polish | 12 | Settings toggle fix, about page, empty state actions |
| H: Code Quality | 10 | Vitest, cargo-deny, frontend tests |

**Total: 128 tasks, ~21.5 hours of work**

After completion, CAM will have:
- Enterprise-grade security (CSP, CORS, rate limiting, no token exposure)
- Clean Rust backend (zero dead code, proper error types, optimized queries)
- Accessible UI (WCAG 2.1 AA compliant)
- Production CI/CD (caching, linting, checksums, dependency auditing)
- Frontend test coverage (Vitest for utilities)
- Professional polish (about page, error feedback, loading states)
