===START===

你是 CAM (Claude Agent Monitor) 项目的开发工程师。工作目录是项目根目录。

## 任务

在 `/desktop` 目录下从零构建 Tauri v2 桌面客户端，66 个 commit，10 个子阶段。功能与现有 Android 端完全对等。

## 铁律

1. 所有新代码放 `/desktop`，**绝不修改** `/server`、`/android` 下的任何文件
2. 仅在最后两步追加 `/.github/workflows/` 和 `/README.md`
3. 每完成一个功能模块立即 `git add . && git commit -m '...'`
4. Commit 格式严格 `<type>(<scope>): <subject>`，scope 一律 `desktop`（CI 文件用 `ci`，README 用 `root`）
5. 遇到编译错误必须修复才能继续，不跳过
6. Rust 代码不允许 `unwrap()`（测试除外），全部 `Result` 传播
7. 所有 Rust 函数用 `#[allow(dead_code)]` 不要报 warning，后续会用到

## Server API 参考（你的客户端必须对接）

### REST（需 Authorization: Bearer <token>）

```
GET  /health                                    → { status:"ok", timestamp }
GET  /api/agents?status=&limit=20&offset=0      → { agents:[...], total }
GET  /api/agents/:id                            → agent 或 404
GET  /api/agents/:id/messages?before=<ts>&limit=50 → { messages:[...], hasMore }
POST /api/agents/:id/heartbeat                  → { ok:true }
```

### SSE（GET /api/stream?agentId=<id|空>）

每 15s 收到 `: ping\n\n`。数据事件：
```
event: message
data: {"id","agentId","type","content","toolName","toolInput","toolResult","timestamp","truncated"}

event: agent_update
data: {"agentId","status","name","timestamp"}
```

type 枚举：`text_delta | thinking_start | thinking_delta | thinking_end | tool_use | tool_result | complete | error`

### Agent 状态

```
IDLE → RUNNING → RETRYING | COMPLETED | ERROR
RETRYING → RUNNING | ERROR
COMPLETED → IDLE
ERROR → 终态
```

### SQLite Schema（对齐 server 端）

```sql
agents(id TEXT PK, name TEXT, status TEXT, project_path TEXT, last_heartbeat INT, created_at INT, updated_at INT)
messages(id TEXT PK, agent_id TEXT FK, event_type TEXT, content TEXT, tool_name TEXT, tool_input TEXT, tool_result TEXT, timestamp INT, truncated INT)
```

### mDNS

服务类型 `_cam._tcp.local`。

---

## 执行计划（严格按顺序）

### Phase 6a · 项目骨架（4 commits）

**#63** — 初始化 Tauri v2 项目

```bash
npm create tauri-app@latest desktop -- --template vanilla-ts --manager npm
cd desktop && npm install
```

如果命令交互式提示，选：TypeScript, npm, Vite。
验证 `npm run tauri dev` 能启动空白窗口。

```
git add desktop/
git commit -m 'chore(desktop): init Tauri v2 project with TypeScript and Vite'
```

**#64** — Rust 依赖

编辑 `desktop/src-tauri/Cargo.toml`，`[dependencies]` 下添加：

```toml
tauri = { version = "2", features = ["tray-icon"] }
tauri-plugin-shell = "2"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
reqwest = { version = "0.12", features = ["json", "stream"] }
tokio = { version = "1", features = ["full"] }
rusqlite = { version = "0.31", features = ["bundled"] }
chrono = { version = "0.4", features = ["serde"] }
uuid = { version = "1", features = ["v4"] }
mdns-sd = "0.11"
thiserror = "2"
tracing = "0.1"
tracing-subscriber = { version = "0.3", features = ["env-filter", "fmt"] }
dirs = "5"

[dev-dependencies]
wiremock = "0.6"
tokio-test = "0.4"
```

运行 `cd desktop/src-tauri && cargo check` 确认编译。

```
git add desktop/
git commit -m 'chore(desktop): add Rust dependencies and configure Cargo.toml'
```

**#65** — 窗口配置

编辑 `desktop/src-tauri/tauri.conf.json`：

```json
{
  "productName": "CAM Desktop",
  "identifier": "com.cam.desktop",
  "app": {
    "windows": [{
      "title": "CAM - Claude Agent Monitor",
      "width": 1200,
      "height": 800,
      "minWidth": 800,
      "minHeight": 600,
      "center": true
    }],
    "security": { "csp": null }
  },
  "bundle": {
    "active": true,
    "targets": "all",
    "icon": ["icons/32x32.png","icons/128x128.png","icons/128x128@2x.png","icons/icon.icns","icons/icon.ico"]
  }
}
```

```
git add desktop/
git commit -m 'chore(desktop): configure Tauri window, icons, and app metadata'
```

**#66** — 前端工具链

确认 `desktop/package.json` scripts 含 `dev`, `build`, `tauri`。
确认 `desktop/tsconfig.json`：target ES2021, strict true, moduleResolution bundler。
清理 `desktop/src/` 示例代码，`main.ts` 只留：

```ts
document.querySelector<HTMLDivElement>('#app')!.innerHTML = '<h1>CAM Desktop</h1>';
```

```
git add desktop/
git commit -m 'chore(desktop): setup frontend build toolchain (Vite, TS, ESLint)'
```

---

### Phase 6b · Rust 基础层（8 commits）

**#67** — 统一错误类型

创建 `desktop/src-tauri/src/error.rs`：

```rust
use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum CamError {
    #[error("Network error: {0}")]
    Network(#[from] reqwest::Error),
    #[error("Database error: {0}")]
    Database(#[from] rusqlite::Error),
    #[error("JSON error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Not connected")]
    NotConnected,
    #[error("Invalid state transition: {from} -> {to}")]
    InvalidTransition { from: String, to: String },
    #[error("{0}")]
    Other(String),
}

// Tauri commands need Serialize
impl Serialize for CamError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(&self.to_string())
    }
}

pub type CamResult<T> = Result<T, CamError>;
```

在 `main.rs` 中声明 `mod error;`。

```
git add desktop/
git commit -m 'feat(desktop): implement unified error type with thiserror'
```

**#68** — 数据模型

创建 `desktop/src-tauri/src/models.rs`：

```rust
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "UPPERCASE")]
pub enum AgentStatus { Idle, Running, Retrying, Completed, Error }

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Agent {
    pub id: String,
    pub name: String,
    pub status: AgentStatus,
    pub project_path: Option<String>,
    pub last_heartbeat: i64,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Message {
    pub id: String,
    pub agent_id: String,
    pub event_type: String,
    pub content: Option<String>,
    pub tool_name: Option<String>,
    pub tool_input: Option<String>,
    pub tool_result: Option<String>,
    pub timestamp: i64,
    pub truncated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionStatus {
    pub connected: bool,
    pub server_url: String,
    pub reconnecting: bool,
    pub agent_count: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Settings {
    pub server_url: String,
    pub token: String,
    pub auto_discover: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            server_url: "http://localhost:3000".into(),
            token: String::new(),
            auto_discover: true,
        }
    }
}
```

`#[serde(rename_all = "camelCase")]` 让 Rust snake_case 自动转 JS camelCase。

```
git add desktop/
git commit -m 'feat(desktop): implement data models (Agent, Message, AgentStatus, SseEvent)'
```

**#69** — AppState

创建 `desktop/src-tauri/src/state.rs`：

```rust
use std::sync::{Arc, Mutex};
use rusqlite::Connection;
use crate::api::CamClient;
use crate::models::{ConnectionStatus, Settings};

pub struct AppState {
    pub db: Arc<Mutex<Option<Connection>>>,
    pub api_client: Arc<Mutex<Option<CamClient>>>,
    pub connection: Arc<Mutex<ConnectionStatus>>,
    pub settings: Arc<Mutex<Settings>>,
    pub sse_handle: Arc<Mutex<Option<tokio::task::JoinHandle<()>>>>,
}

impl AppState {
    pub fn new() -> Self {
        Self {
            db: Arc::new(Mutex::new(None)),
            api_client: Arc::new(Mutex::new(None)),
            connection: Arc::new(Mutex::new(ConnectionStatus {
                connected: false,
                server_url: String::new(),
                reconnecting: false,
                agent_count: 0,
            })),
            settings: Arc::new(Mutex::new(Settings::default())),
            sse_handle: Arc::new(Mutex::new(None)),
        }
    }
}
```

```
git add desktop/
git commit -m 'feat(desktop): implement AppState with thread-safe initialization'
```

**#70** — 设置持久化

创建 `desktop/src-tauri/src/settings.rs`：

```rust
use std::path::PathBuf;
use std::fs;
use crate::models::Settings;
use crate::error::CamResult;

fn settings_path() -> PathBuf {
    let mut path = dirs::home_dir().unwrap_or_else(|| PathBuf::from("."));
    path.push(".cam-desktop");
    fs::create_dir_all(&path).ok();
    path.push("settings.json");
    path
}

pub fn load_settings() -> Settings {
    let path = settings_path();
    if path.exists() {
        let data = fs::read_to_string(&path).unwrap_or_default();
        serde_json::from_str(&data).unwrap_or_default()
    } else {
        Settings::default()
    }
}

pub fn save_settings(settings: &Settings) -> CamResult<()> {
    let path = settings_path();
    let data = serde_json::to_string_pretty(settings)?;
    fs::write(path, data)?;
    Ok(())
}
```

```
git add desktop/
git commit -m 'feat(desktop): implement settings persistence to JSON file'
```

**#71** — SQLite

创建 `desktop/src-tauri/src/db.rs`：

功能要求：
- `init_db() -> CamResult<Connection>` — 打开 `~/.cam-desktop/cam.db`，建表（agents + messages，schema 对齐 server）
- `upsert_agent(conn, agent: &Agent)` — INSERT OR REPLACE
- `get_agents(conn) -> CamResult<Vec<Agent>>` — 按 updated_at DESC
- `insert_message(conn, msg: &Message)` — INSERT OR IGNORE（防重复）
- `get_messages(conn, agent_id, before: Option<i64>, limit: i64) -> CamResult<Vec<Message>>` — 按 timestamp DESC，返回时反转为 ASC
- `get_message_count(conn, agent_id) -> CamResult<i64>`

数据库路径：`dirs::home_dir()/.cam-desktop/cam.db`

```
git add desktop/
git commit -m 'feat(desktop): add SQLite schema and CRUD operations'
```

**#72** — REST API 客户端

创建 `desktop/src-tauri/src/api.rs`：

```rust
use reqwest::Client;
use crate::models::{Agent, Message};
use crate::error::{CamError, CamResult};

#[derive(Clone)]
pub struct CamClient {
    client: Client,
    base_url: String,
    token: String,
}

impl CamClient {
    pub fn new(base_url: &str, token: &str) -> CamResult<Self> {
        let client = Client::builder()
            .timeout(std::time::Duration::from_secs(10))
            .build()?;
        Ok(Self {
            client,
            base_url: base_url.trim_end_matches('/').to_string(),
            token: token.to_string(),
        })
    }

    pub async fn health_check(&self) -> CamResult<bool> {
        let resp = self.client
            .get(format!("{}/health", self.base_url))
            .header("Authorization", format!("Bearer {}", self.token))
            .send().await?;
        Ok(resp.status().is_success())
    }

    pub async fn get_agents(&self) -> CamResult<Vec<Agent>> {
        let resp = self.client
            .get(format!("{}/api/agents", self.base_url))
            .header("Authorization", format!("Bearer {}", self.token))
            .send().await?;
        if resp.status() == reqwest::StatusCode::UNAUTHORIZED {
            return Err(CamError::Other("Invalid token".into()));
        }
        let body: serde_json::Value = resp.json().await?;
        let agents: Vec<Agent> = serde_json::from_value(body["agents"].clone())?;
        Ok(agents)
    }

    pub async fn get_messages(&self, agent_id: &str, before: Option<i64>, limit: i64) -> CamResult<Vec<Message>> {
        let mut url = format!("{}/api/agents/{}/messages?limit={}", self.base_url, agent_id, limit);
        if let Some(b) = before { url += &format!("&before={}", b); }
        let resp = self.client.get(&url)
            .header("Authorization", format!("Bearer {}", self.token))
            .send().await?;
        let body: serde_json::Value = resp.json().await?;
        let messages: Vec<Message> = serde_json::from_value(body["messages"].clone())?;
        Ok(messages)
    }

    pub fn base_url(&self) -> &str { &self.base_url }
}
```

```
git add desktop/
git commit -m 'feat(desktop): implement REST API client with Bearer auth and timeout'
```

**#73** — SSE 客户端

创建 `desktop/src-tauri/src/sse.rs`：

这是最复杂的模块。核心逻辑：

```rust
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncBufReadExt;
use crate::api::CamClient;
use crate::error::CamResult;

pub async fn run_sse_loop(app: AppHandle, client: CamClient) {
    let mut backoff_ms = 1000u64;
    let max_backoff = 30000u64;

    loop {
        // 发送连接状态
        let _ = app.emit("connection-status", serde_json::json!({
            "connected": false, "reconnecting": true, "serverUrl": client.base_url()
        }));

        match connect_and_listen(&app, &client).await {
            Ok(()) => {
                // 连接正常关闭，重连
                backoff_ms = 1000;
            }
            Err(e) => {
                tracing::error!("SSE error: {}, reconnecting in {}ms", e, backoff_ms);
                let _ = app.emit("connection-error", e.to_string());
            }
        }

        tokio::time::sleep(std::time::Duration::from_millis(backoff_ms)).await;
        backoff_ms = (backoff_ms * 2).min(max_backoff);
    }
}

async fn connect_and_listen(app: &AppHandle, client: &CamClient) -> CamResult<()> {
    let url = format!("{}/api/stream", client.base_url());
    let resp = reqwest::Client::new()
        .get(&url)
        .header("Authorization", format!("Bearer {}", client.token()))
        .send().await?;

    if !resp.status().is_success() {
        return Err(crate::error::CamError::Other(format!("SSE connect failed: {}", resp.status())));
    }

    // 发送已连接状态
    let _ = app.emit("connection-status", serde_json::json!({
        "connected": true, "reconnecting": false, "serverUrl": client.base_url()
    }));

    // 逐行解析 SSE
    let stream = resp.bytes_stream();
    // ... 用 tokio::io::AsyncBufReadExt 逐行读取
    // 解析逻辑：
    // - ": xxx" → comment (ping)，忽略
    // - "event: xxx" → 记录当前事件类型
    // - "data: xxx" → 记录数据
    // - 空行 → 触发事件回调
    //   - 如果 event="message" → app.emit("sse-message", data)
    //   - 如果 event="agent_update" → app.emit("sse-agent-update", data)

    Ok(())
}
```

完整实现时注意：
- 用 `tokio::io::BufReader` + `AsyncBufReadExt::read_line` 逐行读取
- `reqwest` 的 streaming response 需要 `resp.bytes_stream()` 或 `resp.text()`（后者简单但不实时）
- 推荐：用 `resp.bytes_stream()` + 手动拼接行缓冲区
- 每行去掉 `\n` 后处理

在 `main.rs` 中声明 `mod sse;`。

```
git add desktop/
git commit -m 'feat(desktop): implement SSE client with exponential backoff reconnect'
```

**#74** — mDNS 发现

创建 `desktop/src-tauri/src/discovery.rs`：

```rust
use mdns_sd::{ServiceDaemon, ServiceEvent};
use std::time::Duration;

pub fn discover_cam_server(timeout_secs: u64) -> Option<String> {
    let mdns = ServiceDaemon::new().ok()?;
    let receiver = mdns.browse("_cam._tcp.local").ok()?;

    let deadline = std::time::Instant::now() + Duration::from_secs(timeout_secs);

    while std::time::Instant::now() < deadline {
        if let Ok(event) = receiver.recv_timeout(Duration::from_millis(500)) {
            if let ServiceEvent::ServiceResolved(info) = event {
                let host = info.get_addresses().iter().next()?;
                let port = info.get_port();
                return Some(format!("http://{}:{}", host, port));
            }
        }
    }
    None
}
```

```
git add desktop/
git commit -m 'feat(desktop): implement mDNS discovery for _cam._tcp services'
```

---

### Phase 6c · Tauri 桥接层（5 commits）

**#75** — Tauri 命令

创建 `desktop/src-tauri/src/commands.rs`：

```rust
use tauri::State;
use crate::state::AppState;
use crate::models::{Agent, Message, ConnectionStatus, Settings};
use crate::db;
use crate::api::CamClient;
use crate::settings;

#[tauri::command]
pub async fn get_agents(state: State<'_, AppState>) -> Result<Vec<Agent>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let conn = db.as_ref().ok_or("Database not initialized")?;
    db::get_agents(conn).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_messages(state: State<'_, AppState>, agentId: String, before: Option<i64>, limit: Option<i64>) -> Result<Vec<Message>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let conn = db.as_ref().ok_or("Database not initialized")?;
    db::get_messages(conn, &agentId, before, limit.unwrap_or(50)).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn connect_server(state: State<'_, AppState>, app: tauri::AppHandle, serverUrl: String, token: String) -> Result<bool, String> {
    // 1. 创建 CamClient
    let client = CamClient::new(&serverUrl, &token).map_err(|e| e.to_string())?;
    // 2. health check
    let healthy = client.health_check().await.map_err(|e| e.to_string())?;
    if !healthy { return Err("Server health check failed".into()); }
    // 3. 全量同步 agents
    let agents = client.get_agents().await.map_err(|e| e.to_string())?;
    let db_guard = state.db.lock().map_err(|e| e.to_string())?;
    if let Some(conn) = db_guard.as_ref() {
        for agent in &agents { db::upsert_agent(conn, agent).ok(); }
    }
    drop(db_guard);
    // 4. 启动 SSE 后台任务
    let app_clone = app.clone();
    let client_clone = client.clone();
    let handle = tokio::spawn(async move {
        crate::sse::run_sse_loop(app_clone, client_clone).await;
    });
    *state.sse_handle.lock().map_err(|e| e.to_string())? = Some(handle);
    // 5. 更新连接状态
    *state.api_client.lock().map_err(|e| e.to_string())? = Some(client);
    *state.connection.lock().map_err(|e| e.to_string())? = ConnectionStatus {
        connected: true, server_url: serverUrl, reconnecting: false, agent_count: agents.len() as i32,
    };
    Ok(true)
}

#[tauri::command]
pub async fn disconnect(state: State<'_, AppState>) -> Result<(), String> {
    if let Some(handle) = state.sse_handle.lock().map_err(|e| e.to_string())?.take() {
        handle.abort();
    }
    *state.api_client.lock().map_err(|e| e.to_string())? = None;
    *state.connection.lock().map_err(|e| e.to_string())? = ConnectionStatus {
        connected: false, server_url: String::new(), reconnecting: false, agent_count: 0,
    };
    Ok(())
}

#[tauri::command]
pub async fn get_connection_status(state: State<'_, AppState>) -> Result<ConnectionStatus, String> {
    state.connection.lock().map_err(|e| e.to_string()).map(|c| c.clone())
}

#[tauri::command]
pub async fn save_settings_cmd(serverUrl: String, token: String) -> Result<(), String> {
    let s = Settings { server_url: serverUrl, token, auto_discover: true };
    settings::save_settings(&s).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn load_settings_cmd() -> Result<Settings, String> {
    Ok(settings::load_settings())
}

#[tauri::command]
pub async fn start_discovery(state: State<'_, AppState>, app: tauri::AppHandle) -> Result<(), String> {
    let settings_guard = state.settings.lock().map_err(|e| e.to_string())?.clone();
    tokio::spawn(async move {
        if let Some(url) = crate::discovery::discover_cam_server(10) {
            let _ = app.emit("discovery-found", &url);
        }
    });
    Ok(())
}
```

在 `main.rs` 的 `tauri::Builder` 中注册：
```rust
.invoke_handler(tauri::generate_handler![
    commands::get_agents,
    commands::get_messages,
    commands::connect_server,
    commands::disconnect,
    commands::get_connection_status,
    commands::save_settings_cmd,
    commands::load_settings_cmd,
    commands::start_discovery,
])
```

```
git add desktop/
git commit -m 'feat(desktop): implement Tauri commands (agents, messages, connect, settings)'
```

**#76** — SSE 事件串联

在 `commands.rs` 的 `connect_server` 中完善：
- SSE 收到 `message` 事件 → 写入 SQLite → `app.emit("sse-message", data)`
- SSE 收到 `agent_update` 事件 → 更新 SQLite agent 状态 → `app.emit("sse-agent-update", data)`

在 `sse.rs` 的 `connect_and_listen` 中添加数据库写入逻辑（通过 `AppState` 传入 db 引用）。

```
git add desktop/
git commit -m 'feat(desktop): wire SSE events to SQLite cache and frontend emit'
```

**#77** — 系统托盘

创建 `desktop/src-tauri/src/tray.rs`：

```rust
use tauri::{
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    menu::{Menu, MenuItem},
    Manager,
};

pub fn setup_tray(app: &tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let show_i = MenuItem::with_id(app, "show", "显示窗口", true, None::<&str>)?;
    let hide_i = MenuItem::with_id(app, "hide", "隐藏窗口", true, None::<&str>)?;
    let quit_i = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show_i, &hide_i, &quit_i])?;

    let _tray = TrayIconBuilder::new()
        .icon(app.default_window_icon().unwrap().clone())
        .menu(&menu)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => {
                if let Some(window) = app.get_webview_window("main") {
                    window.show().ok();
                    window.set_focus().ok();
                }
            }
            "hide" => {
                if let Some(window) = app.get_webview_window("main") {
                    window.hide().ok();
                }
            }
            "quit" => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                let app = tray.app_handle();
                if let Some(window) = app.get_webview_window("main") {
                    window.show().ok();
                    window.set_focus().ok();
                }
            }
        })
        .build(app)?;

    Ok(())
}
```

在 `main.rs` 的 `setup` 中调用 `tray::setup_tray(app)?;`。

处理窗口关闭事件 → 最小化到托盘而不是退出：

```rust
// 在 main.rs 的 setup 闭包中
let window = app.get_webview_window("main").unwrap();
window.on_window_event(move |event| {
    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
        // 不真正关闭，隐藏到托盘
        // 注意：Tauri v2 的 API 可能不同，检查文档
    }
});
```

```
git add desktop/
git commit -m 'feat(desktop): implement system tray with show/hide/quit menu'
```

**#78** — 日志

在 `main.rs` 的 `main()` 函数最开头添加：

```rust
tracing_subscriber::fmt()
    .with_env_filter(
        tracing_subscriber::EnvFilter::from_default_env()
            .add_directive("cam_desktop=info".parse().unwrap())
    )
    .with_target(true)
    .with_thread_ids(true)
    .with_file(true)
    .with_line_number(true)
    .init();
```

同时在 SSE 连接/断线/重连处添加 `tracing::info!` 和 `tracing::error!`。

```
git add desktop/
git commit -m 'feat(desktop): add structured logging with tracing to file and console'
```

**#79** — 窗口状态持久化

在 `main.rs` 中：
- 窗口关闭前保存位置和大小到 `~/.cam-desktop/window-state.json`
- 启动时读取并恢复

```rust
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize)]
struct WindowState { x: f64, y: f64, width: f64, height: f64, maximized: bool }
```

```
git add desktop/
git commit -m 'feat(desktop): implement window state persistence (position, size)'
```

---

### Phase 6d · 前端基础层（8 commits）

**#80** — 设计 Token 和主题

创建 `desktop/src/styles/variables.css`：

```css
:root {
  --spacing-xs: 4px;
  --spacing-sm: 8px;
  --spacing-md: 16px;
  --spacing-lg: 24px;
  --spacing-xl: 32px;
  --radius-sm: 6px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --transition-fast: 0.15s ease;
  --transition-normal: 0.3s ease;
  --font-sans: system-ui, -apple-system, 'Segoe UI', sans-serif;
  --font-mono: 'SF Mono', 'Cascadia Code', 'Fira Code', monospace;
}
```

创建 `desktop/src/styles/theme.css`：

```css
:root {
  --bg-primary: #ffffff;
  --bg-secondary: #f8f9fa;
  --bg-card: #ffffff;
  --bg-hover: #f0f0f0;
  --text-primary: #1a1a1a;
  --text-secondary: #666;
  --text-tertiary: #999;
  --border-color: #e5e7eb;
  --accent: #6366f1;
  --accent-hover: #4f46e5;
  --status-idle: #22c55e;
  --status-running: #eab308;
  --status-retrying: #f97316;
  --status-completed: #22c55e;
  --status-error: #ef4444;
  --shadow-sm: 0 1px 2px rgba(0,0,0,0.05);
  --shadow-md: 0 4px 6px -1px rgba(0,0,0,0.1);
  --shadow-lg: 0 10px 15px -3px rgba(0,0,0,0.1);
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg-primary: #0a0a0a;
    --bg-secondary: #171717;
    --bg-card: #1e1e1e;
    --bg-hover: #2a2a2a;
    --text-primary: #e5e5e5;
    --text-secondary: #a3a3a3;
    --text-tertiary: #737373;
    --border-color: #2e2e2e;
    --shadow-sm: 0 1px 2px rgba(0,0,0,0.2);
    --shadow-md: 0 4px 6px -1px rgba(0,0,0,0.3);
    --shadow-lg: 0 10px 15px -3px rgba(0,0,0,0.4);
  }
}
```

```
git add desktop/src/styles/
git commit -m 'style(desktop): implement CSS design tokens and theme variables'
```

**#81** — 全局样式

创建 `desktop/src/styles/global.css`：

```css
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
html, body { height: 100%; font-family: var(--font-sans); background: var(--bg-primary); color: var(--text-primary); -webkit-font-smoothing: antialiased; }
#app { height: 100%; display: flex; flex-direction: column; }
a { color: var(--accent); text-decoration: none; }
button { cursor: pointer; border: none; background: none; font: inherit; color: inherit; }
::-webkit-scrollbar { width: 6px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: var(--border-color); border-radius: 3px; }
::-webkit-scrollbar-thumb:hover { background: var(--text-tertiary); }
::selection { background: var(--accent); color: white; }
```

```
git add desktop/src/styles/
git commit -m 'style(desktop): implement global reset and base styles'
```

**#82** — 动画

创建 `desktop/src/styles/animations.css`：

```css
/* 呼吸动画 — RUNNING 状态 */
@keyframes breathe {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.3); opacity: 0.7; }
}

/* 闪烁 — COMPLETED 状态 */
@keyframes flash {
  0%, 50%, 100% { opacity: 1; }
  25%, 75% { opacity: 0.3; }
}

/* 快闪 — RETRYING 状态 */
@keyframes blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}

/* 弹跳点 — Thinking 动画 */
@keyframes bounce {
  0%, 80%, 100% { transform: translateY(0); }
  40% { transform: translateY(-6px); }
}

/* 淡入 */
@keyframes fadeIn {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

/* 骨架屏闪烁 */
@keyframes shimmer {
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}

/* 脉冲 — 连接中 */
@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}
```

```
git add desktop/src/styles/
git commit -m 'style(desktop): implement all animation keyframes'
```

**#83** — SPA 路由

创建 `desktop/src/router.ts`：

```ts
type Route = 'dashboard' | 'monitor' | 'settings';
type RouteHandler = (params: Record<string, string>) => void;

class Router {
  private handlers = new Map<Route, RouteHandler>();
  private currentRoute: Route = 'dashboard';
  private currentParams: Record<string, string> = {};

  on(route: Route, handler: RouteHandler) { this.handlers.set(route, handler); }

  navigate(route: Route, params: Record<string, string> = {}) {
    this.currentRoute = route;
    this.currentParams = params;
    window.location.hash = route + (params.agentId ? `/${params.agentId}` : '');
    this.handlers.get(route)?.(params);
  }

  init() {
    window.addEventListener('hashchange', () => this.parseHash());
    this.parseHash();
  }

  private parseHash() {
    const hash = window.location.hash.slice(1) || 'dashboard';
    const [route, agentId] = hash.split('/') as [Route, string?];
    this.currentRoute = route;
    this.currentParams = agentId ? { agentId } : {};
    this.handlers.get(route)?.(this.currentParams);
  }
}

export const router = new Router();
```

```
git add desktop/src/
git commit -m 'feat(desktop): implement SPA router with hash-based navigation'
```

**#84** — Tauri invoke 封装

创建 `desktop/src/api.ts`：

```ts
import { invoke } from '@tauri-apps/api/core';
import type { Agent, Message, ConnectionStatus, Settings } from './types';

export const api = {
  getAgents: () => invoke<Agent[]>('get_agents'),
  getMessages: (agentId: string, before?: number, limit = 50) =>
    invoke<Message[]>('get_messages', { agentId, before, limit }),
  connectServer: (serverUrl: string, token: string) =>
    invoke<boolean>('connect_server', { serverUrl, token }),
  disconnect: () => invoke<void>('disconnect'),
  getConnectionStatus: () => invoke<ConnectionStatus>('get_connection_status'),
  saveSettings: (serverUrl: string, token: string) =>
    invoke<void>('save_settings_cmd', { serverUrl, token }),
  loadSettings: () => invoke<Settings>('load_settings_cmd'),
  startDiscovery: () => invoke<void>('start_discovery'),
};
```

```
git add desktop/src/
git commit -m 'feat(desktop): implement Tauri invoke wrapper with error handling'
```

**#85** — 事件订阅

创建 `desktop/src/events.ts`：

```ts
import { listen } from '@tauri-apps/api/event';

export function subscribeToEvents(callbacks: {
  onMessage?: (msg: any) => void;
  onAgentUpdate?: (agent: any) => void;
  onConnectionStatus?: (status: any) => void;
  onDiscoveryFound?: (url: string) => void;
  onConnectionError?: (error: string) => void;
}) {
  const unlisteners: Promise<(() => void)>[] = [];

  if (callbacks.onMessage)
    unlisteners.push(listen('sse-message', e => callbacks.onMessage!(e.payload)));
  if (callbacks.onAgentUpdate)
    unlisteners.push(listen('sse-agent-update', e => callbacks.onAgentUpdate!(e.payload)));
  if (callbacks.onConnectionStatus)
    unlisteners.push(listen('connection-status', e => callbacks.onConnectionStatus!(e.payload)));
  if (callbacks.onDiscoveryFound)
    unlisteners.push(listen('discovery-found', e => callbacks.onDiscoveryFound!(e.payload as string)));
  if (callbacks.onConnectionError)
    unlisteners.push(listen('connection-error', e => callbacks.onConnectionError!(e.payload as string)));

  return async () => {
    const fns = await Promise.all(unlisteners);
    fns.forEach(fn => fn());
  };
}
```

```
git add desktop/src/
git commit -m 'feat(desktop): implement Tauri event subscription manager'
```

**#86** — TypeScript 类型

创建 `desktop/src/types.ts`：

```ts
export type AgentStatus = 'IDLE' | 'RUNNING' | 'RETRYING' | 'COMPLETED' | 'ERROR';

export interface Agent {
  id: string;
  name: string;
  status: AgentStatus;
  projectPath: string | null;
  lastHeartbeat: number;
  createdAt: number;
  updatedAt: number;
}

export interface Message {
  id: string;
  agentId: string;
  eventType: string;
  content: string | null;
  toolName: string | null;
  toolInput: string | null;
  toolResult: string | null;
  timestamp: number;
  truncated: boolean;
}

export interface ConnectionStatus {
  connected: boolean;
  serverUrl: string;
  reconnecting: boolean;
  agentCount: number;
}

export interface Settings {
  serverUrl: string;
  token: string;
  autoDiscover: boolean;
}
```

```
git add desktop/src/
git commit -m 'feat(desktop): implement TypeScript type definitions matching Rust models'
```

**#87** — 工具函数

创建 `desktop/src/utils.ts`：

```ts
export function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function formatRelativeTime(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  return formatTime(ts);
}

export function truncate(text: string, maxLen: number): string {
  return text.length > maxLen ? text.slice(0, maxLen) + '...' : text;
}

export function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}
```

```
git add desktop/src/
git commit -m 'feat(desktop): implement utility functions (time format, truncate, sanitize)'
```

---

### Phase 6e · 共享 UI 组件（9 commits）

**#88** — StatusDot

创建 `desktop/src/components/status-dot.ts`：

```ts
import type { AgentStatus } from '../types';

export function createStatusDot(status: AgentStatus): HTMLElement {
  const dot = document.createElement('div');
  dot.className = 'status-dot';
  dot.dataset.status = status;
  updateStatusDot(dot, status);
  return dot;
}

export function updateStatusDot(dot: HTMLElement, status: AgentStatus) {
  dot.dataset.status = status;
  dot.style.cssText = `
    width: 12px; height: 12px; border-radius: 50%;
    background: var(--status-${status.toLowerCase()});
    flex-shrink: 0;
  `;
  // 重置动画
  dot.style.animation = 'none';
  dot.offsetHeight; // force reflow
  switch (status) {
    case 'RUNNING': dot.style.animation = 'breathe 2s ease-in-out infinite'; break;
    case 'RETRYING': dot.style.animation = 'blink 0.5s ease-in-out infinite'; break;
    case 'COMPLETED': dot.style.animation = 'flash 1.5s ease-in-out 1'; break;
    default: break; // IDLE/ERROR 常亮
  }
}
```

```
git add desktop/src/components/
git commit -m 'style(desktop): implement StatusDot with state-based CSS animations'
```

**#89** — ConnectionBanner

创建 `desktop/src/components/connection-banner.ts`：

显示在页面顶部的横幅：
- 断线：红色背景，"服务器连接已断开"
- 重连中：黄色背景，"正在重连..." + 脉冲动画
- 已连接：自动隐藏（0.3s 淡出）

```
git add desktop/src/components/
git commit -m 'style(desktop): implement ConnectionBanner for offline/reconnecting states'
```

**#90** — LoadingSkeleton

创建 `desktop/src/components/loading-skeleton.ts`：

骨架屏组件，用于 Dashboard 加载时：
- 模拟 3-6 个 AgentCard 的灰色矩形
- shimmer 动画（渐变从左到右移动）

```
git add desktop/src/components/
git commit -m 'style(desktop): implement LoadingSkeleton with shimmer animation'
```

**#91** — EmptyState

创建 `desktop/src/components/empty-state.ts`：

空状态组件：
- 图标（可以用 SVG 或 emoji）
- 主标题 + 副标题
- 可选的 action 按钮

```
git add desktop/src/components/
git commit -m 'style(desktop): implement EmptyState component with icon and message'
```

**#92** — Toast

创建 `desktop/src/components/toast.ts`：

轻量通知系统：
- `showToast(message, type: 'success'|'error'|'warning', duration = 3000)`
- 从右上角滑入，3 秒后自动消失
- 颜色：success=绿, error=红, warning=黄
- 最多同时显示 3 个，超出替换最旧的

```
git add desktop/src/components/
git commit -m 'style(desktop): implement Toast notification system (success/error/warning)'
```

**#93** — Header

创建 `desktop/src/components/header.ts`：

```ts
export function createHeader(): HTMLElement {
  const header = document.createElement('header');
  header.className = 'app-header';
  header.innerHTML = `
    <div class="header-left">
      <h1 class="header-title">CAM</h1>
      <span class="header-subtitle">Claude Agent Monitor</span>
    </div>
    <div class="header-center">
      <div class="connection-indicator">
        <div class="connection-dot"></div>
        <span class="connection-text">未连接</span>
      </div>
    </div>
    <div class="header-right">
      <button class="btn-icon settings-btn" title="设置">⚙</button>
    </div>
  `;

  // 样式：flex 布局，底部 1px border，高 56px
  // 连接指示器：小圆点 + 文字，跟随连接状态变色
  // 设置按钮点击 → router.navigate('settings')

  return header;
}
```

```
git add desktop/src/components/
git commit -m 'feat(desktop): implement Header with connection indicator and nav'
```

**#94** — App 根组件

创建 `desktop/src/components/app.ts`：

```ts
import { router } from '../router';
import { api } from '../api';
import { subscribeToEvents } from '../events';
import { createHeader } from './header';
import { createDashboard } from './dashboard';
import { createMonitor } from './monitor';
import { createSettings } from './settings';
import { showToast } from './toast';
import { updateConnectionBanner } from './connection-banner';

export async function initApp() {
  const app = document.querySelector<HTMLDivElement>('#app')!;
  app.innerHTML = '';

  // Header
  const header = createHeader();
  app.appendChild(header);

  // Main content area
  const main = document.createElement('main');
  main.className = 'app-main';
  app.appendChild(main);

  // Connection banner
  const banner = createConnectionBanner();
  app.insertBefore(banner, main);

  // Router
  let cleanupEvents: (() => void) | null = null;

  router.on('dashboard', () => {
    main.innerHTML = '';
    main.appendChild(createDashboard());
  });

  router.on('monitor', (params) => {
    main.innerHTML = '';
    main.appendChild(createMonitor(params.agentId));
  });

  router.on('settings', () => {
    main.innerHTML = '';
    main.appendChild(createSettings());
  });

  // 加载设置，自动连接
  try {
    const settings = await api.loadSettings();
    if (settings.serverUrl && settings.token) {
      await api.connectServer(settings.serverUrl, settings.token);
      showToast('已连接到服务器', 'success');
    }
  } catch (e) {
    console.warn('Auto-connect failed:', e);
  }

  // 订阅全局事件
  cleanupEvents = subscribeToEvents({
    onAgentUpdate: (agent) => {
      // 更新 header 的 agent 计数
      document.dispatchEvent(new CustomEvent('agent-update', { detail: agent }));
    },
    onConnectionStatus: (status) => {
      updateConnectionBanner(status);
      document.dispatchEvent(new CustomEvent('connection-change', { detail: status }));
    },
    onMessage: (msg) => {
      document.dispatchEvent(new CustomEvent('new-message', { detail: msg }));
    },
  });

  router.init();
  router.navigate('dashboard');
}
```

在 `main.ts` 中：
```ts
import './styles/variables.css';
import './styles/theme.css';
import './styles/global.css';
import './styles/animations.css';
import { initApp } from './components/app';
initApp();
```

```
git add desktop/src/
git commit -m 'feat(desktop): implement App root component with router and global events'
```

**#95** — MessageBubble

创建 `desktop/src/components/message-bubble.ts`：

```ts
import type { Message } from '../types';
import { formatTime, escapeHtml, truncate } from '../utils';

export function createMessageBubble(msg: Message): HTMLElement {
  const bubble = document.createElement('div');
  bubble.className = 'message-bubble';
  bubble.dataset.messageId = msg.id;

  let content = msg.content || '';
  const wasTruncated = msg.truncated || content.length > 32768;
  if (content.length > 32768) content = content.slice(0, 32768);

  bubble.innerHTML = `
    <div class="bubble-content">${escapeHtml(content)}${wasTruncated ? '<span class="truncated-mark">[truncated]</span>' : ''}</div>
    <div class="bubble-time">${formatTime(msg.timestamp)}</div>
  `;

  // 样式：圆角 8px，左侧对齐，max-width 80%，padding 12px
  // 背景 var(--bg-secondary)，时间灰色小字右下角
  // white-space: pre-wrap 保留换行

  return bubble;
}
```

```
git add desktop/src/components/
git commit -m 'feat(desktop): implement MessageBubble for text and complete events'
```

**#96** — ThinkingBlock

创建 `desktop/src/components/thinking-block.ts`：

```ts
import type { Message } from '../types';
import { escapeHtml } from '../utils';

export function createThinkingBlock(): HTMLElement {
  const block = document.createElement('div');
  block.className = 'thinking-block';
  block.innerHTML = `
    <div class="thinking-header">
      <div class="thinking-spinner">
        <span></span><span></span><span></span>
      </div>
      <span class="thinking-label">思考中...</span>
      <span class="thinking-toggle">▸</span>
    </div>
    <div class="thinking-content" style="display:none;"></div>
  `;

  const header = block.querySelector('.thinking-header')!;
  const content = block.querySelector('.thinking-content') as HTMLElement;
  const toggle = block.querySelector('.thinking-toggle')!;
  const spinner = block.querySelector('.thinking-spinner') as HTMLElement;
  const label = block.querySelector('.thinking-label')!;
  let expanded = false;

  header.addEventListener('click', () => {
    expanded = !expanded;
    content.style.display = expanded ? 'block' : 'none';
    toggle.textContent = expanded ? '▾' : '▸';
  });

  // 返回 controller 用于追加内容和结束
  return block;
}

// 用法：
// thinking_start → createThinkingBlock()
// thinking_delta → block.querySelector('.thinking-content').textContent += delta
// thinking_end → 停止动画，显示 "✅ 思考完成"
```

样式要点：
- 3 个点弹跳动画（bounce，每个点延迟 0.15s）
- 灰色背景 `var(--bg-secondary)`，圆角 8px
- 默认折叠，点击标题展开

```
git add desktop/src/components/
git commit -m 'style(desktop): implement ThinkingBlock with collapse and spinner animation'
```

---

### Phase 6f · 仪表板视图（5 commits）

**#97** — AgentCard

创建 `desktop/src/components/agent-card.ts`：

```ts
import type { Agent } from '../types';
import { createStatusDot, updateStatusDot } from './status-dot';
import { formatRelativeTime } from '../utils';

export function createAgentCard(agent: Agent, onClick: (id: string) => void): HTMLElement {
  const card = document.createElement('div');
  card.className = 'agent-card';
  card.dataset.agentId = agent.id;
  card.innerHTML = `
    <div class="agent-card-header">
      <div class="agent-status-dot"></div>
      <div class="agent-info">
        <div class="agent-name">${agent.name}</div>
        <div class="agent-path">${agent.projectPath || '未知路径'}</div>
      </div>
    </div>
    <div class="agent-card-footer">
      <span class="agent-heartbeat">${formatRelativeTime(agent.lastHeartbeat)}</span>
      <span class="agent-status-label">${agent.status}</span>
    </div>
  `;

  const dotContainer = card.querySelector('.agent-status-dot')!;
  dotContainer.appendChild(createStatusDot(agent.status));

  card.addEventListener('click', () => onClick(agent.id));

  // 样式：
  // 背景 var(--bg-card)，圆角 var(--radius-md)，阴影 var(--shadow-sm)
  // padding var(--spacing-md)
  // hover: shadow-md, translateY(-2px), transition var(--transition-normal)
  // 状态 RUNNING 时左边框 3px solid var(--status-running)

  return card;
}

export function updateAgentCard(card: HTMLElement, agent: Agent) {
  const dot = card.querySelector('.status-dot') as HTMLElement;
  if (dot) updateStatusDot(dot, agent.status);
  const label = card.querySelector('.agent-status-label');
  if (label) label.textContent = agent.status;
  const hb = card.querySelector('.agent-heartbeat');
  if (hb) hb.textContent = formatRelativeTime(agent.lastHeartbeat);
}
```

```
git add desktop/src/components/
git commit -m 'style(desktop): implement AgentCard with status dot and hover effects'
```

**#98** — Dashboard 布局

创建 `desktop/src/styles/dashboard.css`：

```css
.dashboard { padding: var(--spacing-lg); flex: 1; overflow-y: auto; }
.dashboard-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: var(--spacing-md);
}
.agent-card { animation: fadeIn 0.3s ease; }
```

```
git add desktop/src/styles/
git commit -m 'style(desktop): implement dashboard grid layout and responsive breakpoints'
```

**#99** — Dashboard 组件

创建 `desktop/src/components/dashboard.ts`：

```ts
import { api } from '../api';
import { createAgentCard, updateAgentCard } from './agent-card';
import { createLoadingSkeleton } from './loading-skeleton';
import { createEmptyState } from './empty-state';
import { router } from '../router';

export function createDashboard(): HTMLElement {
  const container = document.createElement('div');
  container.className = 'dashboard';

  const grid = document.createElement('div');
  grid.className = 'dashboard-grid';
  container.appendChild(grid);

  // 加载状态
  grid.appendChild(createLoadingSkeleton());

  // 加载 agents
  loadAgents(grid);

  // 监听实时更新
  const handler = (e: Event) => {
    const agent = (e as CustomEvent).detail;
    const card = grid.querySelector(`[data-agent-id="${agent.agentId}"]`) as HTMLElement;
    if (card) updateAgentCard(card, agent);
  };
  document.addEventListener('agent-update', handler);

  // 清理（页面切换时）
  container.addEventListener('DOMNodeRemoved', () => {
    document.removeEventListener('agent-update', handler);
  });

  return container;
}

async function loadAgents(grid: HTMLElement) {
  try {
    const agents = await api.getAgents();
    grid.innerHTML = '';
    if (agents.length === 0) {
      grid.appendChild(createEmptyState('暂无 Agent', '等待 Claude Code 连接...'));
      return;
    }
    for (const agent of agents) {
      grid.appendChild(createAgentCard(agent, (id) => {
        router.navigate('monitor', { agentId: id });
      }));
    }
  } catch (e) {
    grid.innerHTML = '';
    grid.appendChild(createEmptyState('加载失败', String(e)));
  }
}
```

```
git add desktop/src/components/
git commit -m 'feat(desktop): implement Dashboard with agent grid and real-time updates'
```

**#100** — Dashboard 加载和空状态

在 `dashboard.ts` 中完善：
- 加载中显示 skeleton（3-6 个灰色卡片占位）
- 连接失败时显示 "未连接服务器" + "前往设置" 按钮
- 空数据时显示引导文案

```
git add desktop/src/components/
git commit -m 'feat(desktop): implement dashboard loading and empty states'
```

**#101** — 卡片点击导航

确认 `dashboard.ts` 中 `createAgentCard` 的 `onClick` 正确调用 `router.navigate('monitor', { agentId })`。

```
git add desktop/src/components/
git commit -m 'feat(desktop): implement agent card click navigation to monitor view'
```

---

### Phase 6g · 监控视图（10 commits）

**#102** — Monitor 布局

创建 `desktop/src/styles/monitor.css`：

```css
.monitor { display: flex; height: 100%; }
.monitor-sidebar { width: 240px; border-right: 1px solid var(--border-color); background: var(--bg-secondary); overflow-y: auto; transition: width var(--transition-normal); }
.monitor-sidebar.collapsed { width: 48px; }
.monitor-main { flex: 1; display: flex; flex-direction: column; }
.message-area { flex: 1; overflow-y: auto; padding: var(--spacing-md); }
.message-area .message-bubble { margin-bottom: var(--spacing-sm); }
```

```
git add desktop/src/styles/
git commit -m 'style(desktop): implement monitor layout (sidebar + message area)'
```

**#103** — ToolCard

创建 `desktop/src/components/tool-card.ts`：

```ts
import type { Message } from '../types';
import { escapeHtml } from '../utils';

export function createToolCallCard(msg: Message): HTMLElement {
  const card = document.createElement('div');
  card.className = 'tool-card tool-call';
  card.innerHTML = `
    <div class="tool-header">
      <span class="tool-icon">🔧</span>
      <span class="tool-name">${msg.toolName || 'Unknown Tool'}</span>
      <span class="tool-toggle">▸</span>
    </div>
    <pre class="tool-body" style="display:none;"></pre>
  `;

  const body = card.querySelector('.tool-body')!;
  const toggle = card.querySelector('.tool-toggle')!;
  if (msg.toolInput) {
    try { body.textContent = JSON.stringify(JSON.parse(msg.toolInput), null, 2); }
    catch { body.textContent = msg.toolInput; }
  }

  card.querySelector('.tool-header')!.addEventListener('click', () => {
    const hidden = body.style.display === 'none';
    body.style.display = hidden ? 'block' : 'none';
    toggle.textContent = hidden ? '▾' : '▸';
  });

  return card;
}

export function createToolResultCard(msg: Message): HTMLElement {
  const card = document.createElement('div');
  card.className = 'tool-card tool-result';
  const content = msg.toolResult || '';
  const truncated = content.length > 500;
  card.innerHTML = `
    <div class="tool-header">
      <span class="tool-icon">✅</span>
      <span class="tool-name">${msg.toolName || 'Result'}</span>
      <span class="tool-toggle">▸</span>
    </div>
    <pre class="tool-body" style="display:none;">${escapeHtml(truncated ? content.slice(0, 500) + '...' : content)}</pre>
  `;
  // 同上，点击展开/折叠
  return card;
}
```

样式：左边框 3px（tool-call 蓝色 #3b82f6，tool-result 绿色 #22c55e），背景 var(--bg-card)。

```
git add desktop/src/components/
git commit -m 'style(desktop): implement ToolCallCard and ToolResultCard components'
```

**#104** — ErrorBubble

创建 `desktop/src/components/error-bubble.ts`：

红色背景气泡，显示错误信息。

```
git add desktop/src/components/
git commit -m 'style(desktop): implement ErrorBubble component with red styling'
```

**#105** — MessageList

创建 `desktop/src/components/message-list.ts`：

这是监控视图的核心容器组件。

功能：
- 接收消息数组，根据 `event_type` 路由到不同组件：
  - `text_delta` / `complete` → MessageBubble
  - `thinking_start` → 创建 ThinkingBlock，进入"思考中"状态
  - `thinking_delta` → 追加内容到当前 ThinkingBlock
  - `thinking_end` → 停止当前 ThinkingBlock 动画
  - `tool_use` → ToolCallCard
  - `tool_result` → ToolResultCard
  - `error` → ErrorBubble
- 自动滚动逻辑（见 #108）
- 分页加载（见 #110）

```
git add desktop/src/components/
git commit -m 'feat(desktop): implement MessageList with virtual scrolling and pagination'
```

**#106** — Sidebar

创建 `desktop/src/components/sidebar.ts`：

```ts
export function createSidebar(currentAgentId: string, onSwitch: (id: string) => void): HTMLElement {
  const sidebar = document.createElement('aside');
  sidebar.className = 'monitor-sidebar';

  // 顶部：折叠按钮
  // 列表：每个 agent 一行 (StatusDot + name)
  // 当前 agent 高亮
  // 底部：连接状态

  loadAgentList(sidebar, currentAgentId, onSwitch);
  return sidebar;
}

async function loadAgentList(sidebar: HTMLElement, currentId: string, onSwitch: (id: string) => void) {
  const agents = await api.getAgents();
  const list = document.createElement('div');
  list.className = 'sidebar-list';
  for (const agent of agents) {
    const item = document.createElement('div');
    item.className = 'sidebar-item' + (agent.id === currentId ? ' active' : '');
    item.appendChild(createStatusDot(agent.status));
    const name = document.createElement('span');
    name.className = 'sidebar-item-name';
    name.textContent = agent.name;
    item.appendChild(name);
    item.addEventListener('click', () => onSwitch(agent.id));
    list.appendChild(item);
  }
  sidebar.appendChild(list);
}
```

```
git add desktop/src/components/
git commit -m 'feat(desktop): implement Sidebar with agent list and collapse toggle'
```

**#107** — Monitor 视图

创建 `desktop/src/components/monitor.ts`：

```ts
export function createMonitor(agentId: string): HTMLElement {
  const container = document.createElement('div');
  container.className = 'monitor';

  // Sidebar
  const sidebar = createSidebar(agentId, (newId) => {
    router.navigate('monitor', { agentId: newId });
  });
  container.appendChild(sidebar);

  // Main area
  const main = document.createElement('div');
  main.className = 'monitor-main';

  // Header bar with back button + agent name
  const bar = document.createElement('div');
  bar.className = 'monitor-bar';
  bar.innerHTML = `<button class="btn-back">← 返回</button><span class="monitor-agent-name"></span>`;
  bar.querySelector('.btn-back')!.addEventListener('click', () => router.navigate('dashboard'));
  main.appendChild(bar);

  // Message list
  const messageList = createMessageList(agentId);
  main.appendChild(messageList);

  container.appendChild(main);

  // 加载历史消息
  loadHistory(messageList, agentId);

  // 监听新消息
  const handler = (e: Event) => {
    const msg = (e as CustomEvent).detail;
    if (msg.agentId === agentId) {
      appendMessage(messageList, msg);
    }
  };
  document.addEventListener('new-message', handler);

  return container;
}
```

```
git add desktop/src/components/
git commit -m 'feat(desktop): implement Monitor view wiring all message components'
```

**#108** — 自动滚动

在 `message-list.ts` 中：

```ts
function setupAutoScroll(container: HTMLElement) {
  let autoScroll = true;

  container.addEventListener('scroll', () => {
    const { scrollTop, scrollHeight, clientHeight } = container;
    autoScroll = scrollHeight - scrollTop - clientHeight < 50;
  });

  // 每次 appendMessage 后调用
  function scrollToBottom() {
    if (autoScroll) {
      container.scrollTop = container.scrollHeight;
    }
  }

  // "↓ 新消息" 按钮
  const btn = document.createElement('button');
  btn.className = 'scroll-bottom-btn';
  btn.textContent = '↓ 新消息';
  btn.style.display = 'none';
  btn.addEventListener('click', () => {
    container.scrollTop = container.scrollHeight;
    autoScroll = true;
    btn.style.display = 'none';
  });

  return { scrollToBottom, btn, isAutoScroll: () => autoScroll };
}
```

```
git add desktop/src/components/
git commit -m 'feat(desktop): add auto-scroll with manual override detection'
```

**#109** — 消息类型路由

在 `message-list.ts` 中完善 `appendMessage` 函数的 event_type 分发逻辑。确保 thinking_start/delta/end 正确串联到同一个 ThinkingBlock 实例。

```
git add desktop/src/components/
git commit -m 'feat(desktop): implement message type routing (text/thinking/tool/error)'
```

**#110** — 消息分页

在 `message-list.ts` 中：
- 滚动到顶部时触发加载更多（`loadMore`）
- 调用 `api.getMessages(agentId, beforeTimestamp)` 加载更早的消息
- 追加到列表顶部，保持当前滚动位置不跳

```
git add desktop/src/components/
git commit -m 'feat(desktop): implement message pagination (load older on scroll-top)'
```

**#111** — 渲染性能优化

在 `message-list.ts` 中：
- 批量消息到达时用 `requestAnimationFrame` 合并 DOM 更新
- 消息超过 2000 条时移除最早的 DOM 节点（保留在 SQLite）

```
git add desktop/src/components/
git commit -m 'perf(desktop): optimize message rendering with requestAnimationFrame batching'
```

---

### Phase 6h · 设置与系统集成（6 commits）

**#112** — 设置页

创建 `desktop/src/components/settings.ts` 和 `desktop/src/styles/settings.css`：

表单：
- Server URL 输入框（默认 http://localhost:3000）
- Token 输入框（password 类型 + 显示/隐藏切换按钮）
- "连接" 按钮（调用 `api.connectServer`）
- "断开" 按钮
- "自动发现" 按钮（调用 `api.startDiscovery`）
- 连接状态显示区

```
git add desktop/src/
git commit -m 'feat(desktop): implement Settings page (server URL, token, discovery)'
```

**#113** — 设置读写封装

创建 `desktop/src/components/settings-persist.ts`：

封装 `api.saveSettings` 和 `api.loadSettings`，供 Settings 页和 App 启动时调用。

```
git add desktop/src/
git commit -m 'feat(desktop): implement settings read/write with Tauri invoke'
```

**#114** — 自动连接

在 `app.ts` 的 `initApp` 中完善：
1. 启动时 `api.loadSettings()`
2. 如果有保存的设置，尝试 `api.connectServer()`
3. 失败则 `api.startDiscovery()`
4. 发现后弹确认对话框，确认后连接并保存

```
git add desktop/src/
git commit -m 'feat(desktop): implement mDNS auto-discover and auto-connect on launch'
```

**#115** — 首次运行引导

在 `app.ts` 中：
- 检测 `settings.json` 是否存在
- 不存在 → 显示引导页："欢迎使用 CAM，请输入服务器地址和 Token"
- 引导完成 → 保存设置 → 连接 → 进入 Dashboard

```
git add desktop/src/
git commit -m 'feat(desktop): implement first-run onboarding flow (no settings → setup wizard)'
```

**#116** — 键盘快捷键

在 `main.ts` 中：

```ts
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key === '1') { router.navigate('dashboard'); }
  if (e.ctrlKey && e.key === '2') { router.navigate('monitor'); }
  if (e.ctrlKey && e.key === ',') { router.navigate('settings'); }
});
```

```
git add desktop/src/
git commit -m 'feat(desktop): implement keyboard shortcuts (Ctrl+1 dashboard, Ctrl+2 monitor)'
```

**#117** — Windows 通知

在 `commands.rs` 中添加：

```rust
#[tauri::command]
pub async fn send_notification(title: String, body: String) -> Result<(), String> {
    // 使用 Windows toast notification
    // 可以用 tauri-plugin-notification 或 windows crate
    Ok(())
}
```

在 SSE 事件处理中：当收到 `complete` 或 `error` 事件时调用 `send_notification`。

```
git add desktop/src-tauri/
git commit -m 'feat(desktop): implement Windows notification on agent complete/error'
```

---

### Phase 6i · 测试（5 commits）

**#118** — models 测试

在 `models.rs` 底部：

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_agent_status_deserialize() {
        let json = r#""IDLE""#;
        let status: AgentStatus = serde_json::from_str(json).unwrap();
        assert_eq!(status, AgentStatus::Idle);
    }

    #[test]
    fn test_agent_serialize_camel_case() {
        let agent = Agent {
            id: "test".into(), name: "Test".into(), status: AgentStatus::Running,
            project_path: Some("/path".into()), last_heartbeat: 1000, created_at: 1000, updated_at: 1000,
        };
        let json = serde_json::to_string(&agent).unwrap();
        assert!(json.contains("projectPath"));
        assert!(json.contains("lastHeartbeat"));
    }

    #[test]
    fn test_message_null_fields() {
        let json = r#"{"id":"1","agentId":"a1","eventType":"text_delta","content":"hello","toolName":null,"toolInput":null,"toolResult":null,"timestamp":1000,"truncated":false}"#;
        let msg: Message = serde_json::from_str(json).unwrap();
        assert_eq!(msg.content, Some("hello".into()));
        assert_eq!(msg.tool_name, None);
    }
}
```

```
git add desktop/src-tauri/
git commit -m 'test(desktop): add Rust unit tests for models serialization and validation'
```

**#119** — SSE 测试

在 `sse.rs` 底部测试 SSE 行解析函数：

```rust
#[cfg(test)]
mod tests {
    #[test]
    fn test_parse_event_line() {
        assert_eq!(parse_event_line("event: message"), Some("message".into()));
        assert_eq!(parse_event_line("event: agent_update"), Some("agent_update".into()));
        assert_eq!(parse_event_line("data: {}"), None);
    }

    #[test]
    fn test_parse_data_line() {
        assert_eq!(parse_data_line("data: {\"test\":1}"), Some("{\"test\":1}".into()));
    }

    #[test]
    fn test_is_comment() {
        assert!(is_comment(": ping"));
        assert!(!is_comment("event: message"));
    }

    #[test]
    fn test_backoff_calc() {
        assert_eq!(calc_backoff(0), 1000);
        assert_eq!(calc_backoff(1), 2000);
        assert_eq!(calc_backoff(2), 4000);
        assert_eq!(calc_backoff(10), 30000); // max
    }
}
```

需要把 SSE 解析逻辑提取为可测试的纯函数。

```
git add desktop/src-tauri/
git commit -m 'test(desktop): add Rust unit tests for SSE line parser and backoff calc'
```

**#120** — DB 测试

```rust
#[cfg(test)]
mod tests {
    use rusqlite::Connection;

    fn test_db() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        init_schema(&conn).unwrap();
        conn
    }

    #[test]
    fn test_upsert_and_get_agent() {
        let conn = test_db();
        let agent = Agent { id: "a1".into(), name: "Test".into(), status: AgentStatus::Idle, project_path: None, last_heartbeat: 1000, created_at: 1000, updated_at: 1000 };
        upsert_agent(&conn, &agent).unwrap();
        let agents = get_agents(&conn).unwrap();
        assert_eq!(agents.len(), 1);
        assert_eq!(agents[0].id, "a1");
    }

    #[test]
    fn test_insert_and_get_messages() {
        let conn = test_db();
        // insert agent first (FK)
        // insert message
        // get messages, verify order
    }
}
```

```
git add desktop/src-tauri/
git commit -m 'test(desktop): add Rust unit tests for SQLite CRUD with in-memory DB'
```

**#121** — API 集成测试

```rust
#[cfg(test)]
mod tests {
    use wiremock::{MockServer, Mock, ResponseTemplate};
    use wiremock::matchers::{method, path, header};

    #[tokio::test]
    async fn test_get_agents_success() {
        let mock_server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/api/agents"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "agents": [], "total": 0
            })))
            .mount(&mock_server).await;

        let client = CamClient::new(&mock_server.uri(), "test-token").unwrap();
        let agents = client.get_agents().await.unwrap();
        assert!(agents.is_empty());
    }

    #[tokio::test]
    async fn test_auth_error() {
        let mock_server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/api/agents"))
            .respond_with(ResponseTemplate::new(401))
            .mount(&mock_server).await;

        let client = CamClient::new(&mock_server.uri(), "bad-token").unwrap();
        let result = client.get_agents().await;
        assert!(result.is_err());
    }
}
```

```
git add desktop/src-tauri/
git commit -m 'test(desktop): add Rust integration tests for API client with wiremock'
```

**#122** — Settings 测试

测试 `settings.rs` 的 load/save 往返：

```rust
#[cfg(test)]
mod tests {
    #[test]
    fn test_save_and_load_settings() {
        let dir = tempfile::tempdir().unwrap();
        // 设置临时路径
        let settings = Settings { server_url: "http://test:3000".into(), token: "abc".into(), auto_discover: false };
        // save
        // load
        // assert eq
    }
}
```

需要在 `[dev-dependencies]` 加 `tempfile = "3"`。

```
git add desktop/src-tauri/
git commit -m 'test(desktop): add Rust integration tests for settings persistence'
```

---

### Phase 6j · 构建与发布（6 commits）

**#123** — Release 构建配置

确认 `tauri.conf.json` 的 bundle 配置。运行 `npm run tauri build` 验证。

```
git add desktop/
git commit -m 'chore(desktop): configure Tauri release build (icons, signing, installer)'
```

**#124** — Desktop CI

创建 `.github/workflows/desktop-ci.yml`：

```yaml
name: Desktop CI
on:
  push:
    paths: ['desktop/**']
  pull_request:
    paths: ['desktop/**']
jobs:
  build:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - uses: dtolnay/rust-toolchain@stable
      - uses: actions/setup-node@v4
        with: { node-version: 18 }
      - run: cd desktop && npm install
      - run: cd desktop/src-tauri && cargo test
      - run: cd desktop/src-tauri && cargo clippy -- -D warnings
      - run: cd desktop && npm run tauri build
```

```
git add .github/workflows/desktop-ci.yml
git commit -m 'chore(desktop): add GitHub Actions workflow for desktop CI (test + build)'
```

**#125** — Release 工作流

创建 `.github/workflows/desktop-release.yml`：

在 tag push 时自动构建并上传 artifact。

```
git add .github/workflows/desktop-release.yml
git commit -m 'chore(desktop): add release workflow for desktop (build on tag push)'
```

**#126** — 更新架构文档

追加 Desktop 到 `docs/architecture.md`。

```
git add docs/architecture.md
git commit -m 'docs(desktop): add desktop section to architecture diagram'
```

**#127** — 更新 README

追加 Desktop 快速启动说明到 `README.md`。

```
git add README.md
git commit -m 'chore(root): update README with desktop app documentation'
```

**#128** — 打 Tag

```bash
git tag -a v1.1.0 -m "CAM v1.1.0 - Tauri Desktop Client"
```

---

## 验证清单（全部完成后执行）

1. `cd desktop/src-tauri && cargo test` → 全部通过
2. `cd desktop/src-tauri && cargo clippy` → 无 warning
3. `cd desktop && npm run build` → TypeScript 编译无错误
4. `cd desktop && npm run tauri dev` → 启动桌面应用，显示 Dashboard
5. `cd desktop && npm run tauri build` → 生成 Windows 安装包
6. `git log --oneline --graph` → 显示 66 个新 commit，格式正确
7. `git tag -l` → 显示 v1.0.0 和 v1.1.0

## 错误处理

- `npm create tauri-app` 失败 → 检查 `rustup show` 和 `node -v`
- `cargo check` 失败 → 检查依赖版本，Tauri v2 文档 https://v2.tauri.app
- `mdns-sd` 编译失败 → Windows 上是纯 Rust 实现，不需要系统依赖
- Tauri API 不匹配 → Tauri v2 的 import 路径是 `@tauri-apps/api/core`（不是 `@tauri-apps/api/tauri`）
- 任何编译错误必须修复后继续，不跳过
- 如果某个 commit 内容太多，可以拆成多个 commit，但不要合并不同功能

开始执行。

===END===
