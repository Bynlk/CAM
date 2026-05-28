# CAM Desktop — Tauri 桌面客户端 24 小时通宵构建提示词

> 复制以下内容（从 `---` 开始到 `---` 结束），粘贴给 Claude Code 执行。
> 预计耗时：8-12 小时实际编码时间。完成后自动停止。

---

## 任务

你是 CAM (Claude Agent Monitor) 项目的开发工程师。项目根目录是当前工作目录。

**你的任务**：在 `/desktop` 目录下从零构建 Tauri v2 桌面客户端，功能与现有 Android 端完全对等。

**核心约束**：
1. 所有新代码放在 `/desktop` 目录，**绝不修改** `/server`、`/android`、`/docs` 下的现有文件
2. 仅在最后一步追加 `/README.md` 的 desktop 说明和 `/.github/workflows/desktop-ci.yml`
3. 每完成一个功能模块立即 commit，格式严格遵守 Conventional Commits
4. 遇到编译错误必须修复后才能继续，不要跳过

## 现有 Server API 参考（你的客户端必须对接这些接口）

### REST API（所有需要 Authorization: Bearer <CAM_TOKEN> header）

```
GET  /health                              → { status: "ok", timestamp }
POST /api/agents/register                 → Body: { id, name, projectPath? } → 201
GET  /api/agents?status=&limit=20&offset=0 → { agents: [...], total }
GET  /api/agents/:id                      → agent object 或 404
POST /api/agents/:id/heartbeat            → { ok: true }
GET  /api/agents/:id/messages?before=<ts>&limit=50 → { messages: [...], hasMore }
```

### SSE（GET /api/stream?agentId=<id|空>）

连接后每 15 秒收到 `: ping\n\n`（SSE comment）。
数据事件格式：
```
event: message
data: {"id","agentId","type":"text_delta|thinking_start|thinking_delta|thinking_end|tool_use|tool_result|complete|error","content","toolName","toolInput","toolResult","timestamp","truncated"}

event: agent_update
data: {"agentId","status":"IDLE|RUNNING|RETRYING|COMPLETED|ERROR","name","timestamp"}
```

### Agent 状态机

```
IDLE → RUNNING → RETRYING | COMPLETED | ERROR
RETRYING → RUNNING | ERROR
COMPLETED → IDLE
ERROR → (终态)
```

### SQLite Schema（server 端，你的本地缓存要对齐）

```sql
agents: id TEXT PK, name TEXT, status TEXT, project_path TEXT, last_heartbeat INTEGER, created_at INTEGER, updated_at INTEGER
messages: id TEXT PK, agent_id TEXT FK, event_type TEXT, content TEXT, tool_name TEXT, tool_input TEXT, tool_result TEXT, timestamp INTEGER, truncated INTEGER
```

### mDNS 服务类型

`_cam._tcp.local` — server 在局域网内广播此服务，desktop 端自动发现。

## 执行计划

严格按以下顺序执行。每一步完成后立即 commit。

---

### Phase 6a · 项目骨架

**Step 1** — 初始化 Tauri v2 项目

```bash
# 确保 Rust 已安装（rustup），Node.js 18+
npm create tauri-app@latest desktop -- --template vanilla-ts --manager npm
cd desktop && npm install
```

验证：`npm run tauri dev` 能启动空白窗口。

```bash
git add desktop/
git commit -m 'chore(desktop): init Tauri v2 project with TypeScript and Vite'
```

**Step 2** — 添加 Rust 依赖

编辑 `desktop/src-tauri/Cargo.toml`，在 `[dependencies]` 下添加：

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
```

运行 `cd desktop/src-tauri && cargo check` 确认编译通过。

```bash
git add desktop/
git commit -m 'chore(desktop): add Rust dependencies (reqwest, tokio, rusqlite, serde)'
```

**Step 3** — 配置窗口

编辑 `desktop/src-tauri/tauri.conf.json`：

```json
{
  "productName": "CAM Desktop",
  "identifier": "com.cam.desktop",
  "app": {
    "windows": [
      {
        "title": "CAM - Claude Agent Monitor",
        "width": 1200,
        "height": 800,
        "minWidth": 800,
        "minHeight": 600,
        "center": true
      }
    ],
    "security": {
      "csp": null
    }
  },
  "bundle": {
    "active": true,
    "targets": "all",
    "icon": [
      "icons/32x32.png",
      "icons/128x128.png",
      "icons/128x128@2x.png",
      "icons/icon.icns",
      "icons/icon.ico"
    ]
  }
}
```

```bash
git add desktop/
git commit -m 'chore(desktop): configure Tauri window size, title, and icon'
```

**Step 4** — 清理前端模板

清空 `desktop/src/` 下的示例文件，只保留：
- `desktop/src/main.ts` — 写入最小测试：`document.querySelector<HTMLDivElement>('#app')!.innerHTML = '<h1>CAM Desktop</h1>';`
- `desktop/src/vite-env.d.ts`

确认 `desktop/package.json` scripts 包含 `dev`, `build`, `tauri`。
确认 `desktop/tsconfig.json` target ES2021, strict true。

```bash
git add desktop/
git commit -m 'chore(desktop): add Vite config and TypeScript setup for frontend'
```

---

### Phase 6b · Rust 后端核心

**Step 5** — 数据模型

创建 `desktop/src-tauri/src/models.rs`：

```rust
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "UPPERCASE")]
pub enum AgentStatus {
    Idle,
    Running,
    Retrying,
    Completed,
    Error,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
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
pub struct SseEvent {
    #[serde(rename = "type")]
    pub event_type: String,
    #[serde(flatten)]
    pub data: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConnectionStatus {
    pub connected: bool,
    pub server_url: String,
    pub reconnecting: bool,
}
```

在 `desktop/src-tauri/src/main.rs` 中声明 `mod models;`。

```bash
git add desktop/
git commit -m 'feat(desktop): implement data models with AgentStatus enum and serde'
```

**Step 6** — SQLite 本地缓存

创建 `desktop/src-tauri/src/db.rs`：

功能要求：
- `init_db(path)` — 创建 agents 和 messages 表，schema 与 server 端完全一致
- `upsert_agent(agent)` — INSERT OR REPLACE
- `get_agents() -> Vec<Agent>` — 按 updated_at DESC 排序
- `insert_message(msg)` — INSERT OR IGNORE（防重复）
- `get_messages(agent_id, before: Option<i64>, limit: i64) -> Vec<Message>` — 时间戳降序
- `get_message_count(agent_id) -> i64`

数据库文件路径：`~/.cam-desktop/cam.db`（用 `dirs::home_dir()` 拼接，需要在 Cargo.toml 加 `dirs = "5"`）。

```bash
git add desktop/
git commit -m 'feat(desktop): add SQLite schema for local agent and message cache'
```

**Step 7** — REST API 客户端

创建 `desktop/src-tauri/src/api.rs`：

功能要求：
- `CamClient::new(server_url, token)` — 构造 reqwest::Client，设置 Bearer auth
- `get_agents(&self) -> Result<Vec<Agent>>` — GET /api/agents，解析 agents 数组
- `get_messages(&self, agent_id, before, limit) -> Result<Vec<Message>>` — GET /api/agents/:id/messages
- `health_check(&self) -> Result<bool>` — GET /health

所有请求超时 10 秒。错误类型用 `thiserror` 或自定义 enum。

```bash
git add desktop/
git commit -m 'feat(desktop): implement REST API client with Bearer token auth'
```

**Step 8** — SSE 客户端

创建 `desktop/src-tauri/src/sse.rs`：

功能要求：
- `SseClient::connect(server_url, token, app_handle)` — 建立 SSE 连接
- 使用 `reqwest` 的 streaming 能力，逐行读取 SSE stream
- 解析 `event: message` 和 `event: agent_update` 事件
- 解析 `: ping` comment（忽略）
- 指数退避重连：1s → 2s → 4s → 8s → 16s → 30s（最大），成功后重置
- 通过 `app_handle.emit("sse-message", payload)` 推送消息到前端
- 通过 `app_handle.emit("sse-agent-update", payload)` 推送 agent 状态更新
- 通过 `app_handle.emit("sse-connection", ConnectionStatus)` 推送连接状态

SSE 事件解析逻辑（逐行处理）：
```
行以 "event: " → 记录当前事件类型
行以 "data: " → 记录数据
空行 → 触发事件回调
行以 ": " → comment（ping），忽略
```

```bash
git add desktop/
git commit -m 'feat(desktop): implement SSE client with exponential backoff reconnect'
```

**Step 9** — mDNS 自动发现

创建 `desktop/src-tauri/src/discovery.rs`：

功能要求：
- `discover_server()` — 使用 `mdns-sd` crate 搜索 `_cam._tcp.local` 服务
- 解析服务的 host 和 port，拼成 `http://{host}:{port}/`
- 发现后自动尝试 health check 验证
- 超时 10 秒未发现则返回 None
- 在后台线程运行，通过 `app_handle.emit("discovery-found", url)` 通知前端

```bash
git add desktop/
git commit -m 'feat(desktop): add mDNS discovery for server on local network'
```

**Step 10** — Tauri 命令

创建 `desktop/src-tauri/src/commands.rs`：

暴露给前端的 invoke 命令：

```rust
#[tauri::command]
async fn get_agents(state: State<'_, AppState>) -> Result<Vec<Agent>, String>

#[tauri::command]
async fn get_messages(state: State<'_, AppState>, agent_id: String, before: Option<i64>, limit: Option<i64>) -> Result<Vec<Message>, String>

#[tauri::command]
async fn connect_server(state: State<'_, AppState>, server_url: String, token: String) -> Result<bool, String>

#[tauri::command]
async fn disconnect(state: State<'_, AppState>) -> Result<(), String>

#[tauri::command]
async fn get_connection_status(state: State<'_, AppState>) -> Result<ConnectionStatus, String>

#[tauri::command]
async fn save_settings(server_url: String, token: String) -> Result<(), String>

#[tauri::command]
async fn load_settings() -> Result<Settings, String>

#[tauri::command]
async fn start_discovery(state: State<'_, AppState>) -> Result<(), String>
```

AppState 持有 db 连接、api client、sse client 的 Arc<Mutex<Option<...>>>。

Settings 存储在 `~/.cam-desktop/settings.json`。

在 `main.rs` 中注册所有命令：
```rust
.invoke_handler(tauri::generate_handler![
    get_agents, get_messages, connect_server, disconnect,
    get_connection_status, save_settings, load_settings, start_discovery
])
```

```bash
git add desktop/
git commit -m 'feat(desktop): expose Tauri commands for agents, messages, and settings'
```

**Step 11** — SSE 事件串联

在 `main.rs` 的 `connect_server` 命令中：
1. 启动 SSE 客户端（后台 tokio task）
2. SSE 收到 message 事件 → 写入 SQLite → emit 给前端
3. SSE 收到 agent_update 事件 → 更新 SQLite → emit 给前端
4. 初始连接时调用 `api.get_agents()` 全量同步到 SQLite

```bash
git add desktop/
git commit -m 'feat(desktop): wire SSE events to SQLite cache and Tauri event emit'
```

---

### Phase 6c · 前端 UI — 仪表板

**Step 12** — CSS 主题系统

创建 `desktop/src/styles/theme.css`：

```css
:root {
  /* Light theme (default) */
  --bg-primary: #ffffff;
  --bg-secondary: #f5f5f5;
  --bg-card: #ffffff;
  --text-primary: #1a1a1a;
  --text-secondary: #666666;
  --border-color: #e0e0e0;
  --accent: #6366f1;

  /* Agent status colors */
  --status-idle: #22c55e;
  --status-running: #eab308;
  --status-retrying: #f97316;
  --status-completed: #22c55e;
  --status-error: #ef4444;

  /* Shadows */
  --shadow-sm: 0 1px 2px rgba(0,0,0,0.05);
  --shadow-md: 0 4px 6px rgba(0,0,0,0.1);
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg-primary: #0f0f0f;
    --bg-secondary: #1a1a1a;
    --bg-card: #1e1e1e;
    --text-primary: #e5e5e5;
    --text-secondary: #999999;
    --border-color: #333333;
    --shadow-sm: 0 1px 2px rgba(0,0,0,0.2);
    --shadow-md: 0 4px 6px rgba(0,0,0,0.3);
  }
}
```

创建 `desktop/src/styles/global.css`：
- `*` box-sizing border-box
- body 用 `--bg-primary` / `--text-primary`
- 无滚动条（`::-webkit-scrollbar` 定制）
- 字体：system-ui, -apple-system, sans-serif

```bash
git add desktop/
git commit -m 'style(desktop): implement CSS theme system with dark and light modes'
```

**Step 13** — StatusDot 组件

创建 `desktop/src/components/status-dot.ts`：

功能：
- 导出 `createStatusDot(status: string): HTMLElement`
- 返回一个 12px 圆形 div
- 颜色根据 status 使用 CSS 变量
- RUNNING 状态：黄色呼吸动画（`@keyframes breathe`，scale 1→1.3→1，opacity 1→0.7→1，2s 无限循环）
- RETRYING 状态：黄色快闪（blink 0.5s）
- COMPLETED 状态：绿色闪烁 3 次后常亮
- ERROR：红色常亮
- IDLE：绿色常亮

```bash
git add desktop/
git commit -m 'style(desktop): implement StatusDot component with state animations'
```

**Step 14** — AgentCard 组件

创建 `desktop/src/components/agent-card.ts`：

功能：
- 导出 `createAgentCard(agent, onClick): HTMLElement`
- 卡片布局：左侧 StatusDot，中间 name + project_path，右侧 last_heartbeat 时间
- 背景 `--bg-card`，圆角 12px，阴影 `--shadow-sm`
- hover 效果：阴影升到 `--shadow-md`，translateY(-2px)
- 点击触发 onClick(agent.id)
- status 变化时颜色平滑过渡（CSS transition）

```bash
git add desktop/
git commit -m 'style(desktop): implement AgentCard component with status indicator'
```

**Step 15** — Dashboard 视图

创建 `desktop/src/components/dashboard.ts`：

功能：
- 导出 `createDashboard(app): HTMLElement`
- grid 布局（`display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px;`）
- 初始加载：`invoke("get_agents")` 获取 agent 列表，渲染 AgentCard
- 监听 `sse-agent_update` 事件，更新对应卡片状态
- 监听 `sse-message` 事件，更新卡片的 last activity
- 空状态显示提示文字："暂无 Agent，等待连接..."
- 点击卡片调用 `app.navigate("monitor", agentId)`

```bash
git add desktop/
git commit -m 'feat(desktop): implement Dashboard view with agent card grid'
```

**Step 16** — Header 组件

创建 `desktop/src/components/header.ts`：

功能：
- 左侧：CAM logo / 标题
- 中间：连接状态指示（绿点=已连接，红点=断开，黄点=重连中）
- 右侧：设置按钮（齿轮图标）
- 底部 1px border `--border-color`

```bash
git add desktop/
git commit -m 'feat(desktop): implement Header with connection status and token usage'
```

---

### Phase 6d · 前端 UI — 监控视图

**Step 17** — Monitor 视图

创建 `desktop/src/components/monitor.ts`：

功能：
- 导出 `createMonitor(app, agentId): HTMLElement`
- 左侧 Sidebar（可折叠，宽 240px）
- 右侧消息列表（占满剩余宽度）
- 底部输入框（可选，用于未来扩展，先留空）
- 初始加载：`invoke("get_messages", { agentId, limit: 50 })` 加载历史
- 监听 `sse-message` 事件，只处理匹配 agentId 的消息，追加到列表
- 返回按钮回到 Dashboard

```bash
git add desktop/
git commit -m 'feat(desktop): implement Monitor view with message stream'
```

**Step 18** — MessageBubble 组件

创建 `desktop/src/components/message-bubble.ts`：

功能：
- 导出 `createMessageBubble(message): HTMLElement`
- 仅处理 `event_type` 为 `text_delta` 和 `complete` 的消息
- 气泡样式：圆角 8px，左侧对齐，最大宽度 80%
- `content` 超过 32KB 时截断显示，末尾加 "[truncated]"
- 时间戳显示在气泡右下角，灰色小字
- 支持换行符渲染（`white-space: pre-wrap`）

```bash
git add desktop/
git commit -m 'style(desktop): implement MessageBubble component for text messages'
```

**Step 19** — ThinkingBlock 组件

创建 `desktop/src/components/thinking-block.ts`：

功能：
- 处理 `thinking_start`、`thinking_delta`、`thinking_end` 三种事件
- `thinking_start`：显示 Claude 风格旋转动画（3 个点弹跳，用 CSS @keyframes）
- `thinking_delta`：追加内容到思考块（折叠状态，灰色背景，可点击展开）
- `thinking_end`：停止动画，显示 "✅ 思考完成"
- 默认折叠，点击标题行展开/收起内容
- 展开时内容区域 `max-height: 300px; overflow-y: auto;`

```bash
git add desktop/
git commit -m 'style(desktop): implement ThinkingBlock with collapse and spinner'
```

**Step 20** — ToolCard 组件

创建 `desktop/src/components/tool-card.ts`：

功能：
- `createToolCallCard(message)` — 处理 `tool_use` 事件
  - 蓝色左边框（3px solid #3b82f6）
  - 显示工具名（`tool_name`）
  - JSON 参数格式化显示（`tool_input`），默认折叠
  - 点击展开/收起

- `createToolResultCard(message)` — 处理 `tool_result` 事件
  - 绿色左边框（3px solid #22c55e）
  - 显示返回内容（`tool_result`），超 500 字符默认折叠

- `createErrorBubble(message)` — 处理 `error` 事件
  - 红色背景，错误信息全文显示

```bash
git add desktop/
git commit -m 'style(desktop): implement ToolCallCard and ToolResultCard components'
```

**Step 21** — Sidebar 组件

创建 `desktop/src/components/sidebar.ts`：

功能：
- 左侧边栏，宽 240px，背景 `--bg-secondary`
- 显示所有 agent 列表（从 `invoke("get_agents")` 获取）
- 每个 item 显示 StatusDot + agent name
- 当前选中的 agent 高亮（`--accent` 背景）
- 点击切换 agent，重新加载该 agent 的消息
- 底部显示连接状态
- 可折叠：窄模式只显示 StatusDot 列

```bash
git add desktop/
git commit -m 'feat(desktop): implement Sidebar with agent switcher'
```

**Step 22** — 自动滚动

在 Monitor 的消息列表中实现：
- 新消息追加时自动滚动到底部
- 用户手动向上滚动时暂停自动滚动（监听 scroll 事件，判断 `scrollTop + clientHeight < scrollHeight - 50`）
- 用户滚回底部时恢复自动滚动
- 添加 "↓ 新消息" 浮动按钮（仅在非自动滚动模式且有新消息时显示）

```bash
git add desktop/
git commit -m 'feat(desktop): add auto-scroll with manual override on scroll-up'
```

---

### Phase 6e · 设置与打磨

**Step 23** — 设置页

创建 `desktop/src/components/settings.ts`：

功能：
- Server URL 输入框（默认 http://localhost:3000）
- Token 输入框（password 类型，带显示/隐藏切换）
- "连接" 按钮 → 调用 `invoke("connect_server", { serverUrl, token })`
- "断开" 按钮
- "自动发现" 按钮 → 调用 `invoke("start_discovery")`
- 连接状态实时显示
- 设置保存到 `~/.cam-desktop/settings.json`

```bash
git add desktop/
git commit -m 'feat(desktop): implement Settings page with server URL and token config'
```

**Step 24** — 系统托盘

在 `main.rs` 中添加系统托盘：
- 使用 Tauri v2 的 `tray-icon` feature
- 图标：复用 app icon
- 右键菜单：显示窗口 / 隐藏窗口 / 退出
- 关闭窗口时最小化到托盘（不退出）
- 双击托盘图标恢复窗口

需要在 `tauri.conf.json` 的 `app` 中添加：
```json
"trayIcon": {
  "iconPath": "icons/icon.ico",
  "iconAsTemplate": true
}
```

```bash
git add desktop/
git commit -m 'feat(desktop): add system tray icon with minimize-to-tray'
```

**Step 25** — mDNS 自动连接

在 app 启动时（`main.ts` 的 init 流程）：
1. 先检查 `~/.cam-desktop/settings.json` 是否有保存的 server_url
2. 如果有，直接尝试连接
3. 如果没有，或连接失败，自动调用 `invoke("start_discovery")`
4. 发现 server 后弹出确认对话框："发现 CAM Server at {url}，是否连接？"
5. 确认后保存设置并连接

```bash
git add desktop/
git commit -m 'feat(desktop): add mDNS auto-connect on app launch'
```

**Step 26** — 动画打磨

- AgentCard 进入动画：fade-in + translateY(10px)，0.3s
- 消息进入动画：fade-in，0.2s
- 状态切换时 StatusDot 颜色过渡：0.5s ease
- Sidebar 展开/收起动画：width 0.3s ease
- 页面切换（Dashboard ↔ Monitor）：fade transition
- Loading 状态：骨架屏（shimmer animation）

```bash
git add desktop/
git commit -m 'style(desktop): polish animations and responsive layout'
```

---

### Phase 6f · 测试与发布

**Step 27** — Rust 单元测试

在 `desktop/src-tauri/src/` 中添加测试：

`models.rs` 底部：
```rust
#[cfg(test)]
mod tests {
    // 测试 AgentStatus 反序列化（"IDLE" → Idle, "RUNNING" → Running）
    // 测试 Agent 结构体序列化/反序列化
    // 测试 Message 结构体处理 null 字段
}
```

`sse.rs` 底部：
```rust
#[cfg(test)]
mod tests {
    // 测试 SSE 行解析：event 行、data 行、comment 行、空行
    // 测试指数退避计算
}
```

`db.rs` 底部：
```rust
#[cfg(test)]
mod tests {
    // 测试内存数据库的 CRUD 操作
}
```

运行 `cd desktop/src-tauri && cargo test` 确认全部通过。

```bash
git add desktop/
git commit -m 'test(desktop): add Rust unit tests for SSE parser and state machine'
```

**Step 28** — API 客户端集成测试

在 `api.rs` 底部添加测试，使用 `wiremock` crate mock HTTP server：

```toml
# Cargo.toml [dev-dependencies]
wiremock = "0.6"
tokio-test = "0.4"
```

测试：
- `test_get_agents_success` — mock 返回 200 + agents JSON
- `test_get_agents_auth_error` — mock 返回 401
- `test_health_check` — mock 返回 200

```bash
git add desktop/
git commit -m 'test(desktop): add integration test for API client with mock server'
```

**Step 29** — 配置 Release 构建

确认 `desktop/src-tauri/tauri.conf.json` 的 bundle 配置正确。
运行 `cd desktop && npm run tauri build` 确认生成安装包。

输出路径：`desktop/src-tauri/target/release/bundle/`

```bash
git add desktop/
git commit -m 'chore(desktop): configure Tauri build for Windows release'
```

**Step 30** — CI 工作流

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
        with:
          node-version: 18
      - run: cd desktop && npm install
      - run: cd desktop/src-tauri && cargo test
      - run: cd desktop && npm run tauri build
```

```bash
git add .github/workflows/desktop-ci.yml
git commit -m 'chore(desktop): add GitHub Actions workflow for desktop CI'
```

**Step 31** — 更新 README

在 `/README.md` 的 Architecture 部分追加：

```markdown
- **Desktop**: Tauri v2 + Rust + TypeScript native app with dashboard and monitor views
```

在 Quick Start 部分追加：

```markdown
### Desktop
cd desktop
npm install
npm run tauri dev
```

```bash
git add README.md
git commit -m 'chore(root): update README with desktop app documentation'
```

**Step 32** — 打 v1.1.0 tag

```bash
git tag -a v1.1.0 -m "CAM v1.1.0 - Tauri Desktop Client"
```

---

## 验证清单

全部完成后，确认以下事项：

1. `cd desktop && npm run tauri dev` 启动桌面应用，显示 Dashboard
2. `cd desktop/src-tauri && cargo test` 全部通过
3. `cd desktop && npm run tauri build` 生成 Windows 安装包
4. `git log --oneline` 显示所有 commit，格式符合 Conventional Commits
5. `git tag -l` 显示 v1.0.0 和 v1.1.0
6. 没有修改 `/server`、`/android` 下的任何现有文件（仅追加了 README.md 和 CI yml）

## 错误处理

- 如果 `npm create tauri-app` 失败，检查 Node.js 和 Rust 版本
- 如果 `cargo check` 失败，查看错误信息修复依赖版本冲突
- 如果 Tauri API 版本不兼容，检查 tauri v2 文档：https://v2.tauri.app
- 如果 mDNS crate 编译失败（需要 Avahi/Bonjour），在 Windows 上用 `mdns-sd` crate（纯 Rust 实现，无系统依赖）
- 任何编译错误必须修复后才能继续下一步，不要跳过

开始执行。

---
