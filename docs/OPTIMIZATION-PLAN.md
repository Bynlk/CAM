# CAM v1.3.x 优化计划 — 用户体验全面升级

## 背景

CAM v1.2.0 已完成基础功能（Server + Desktop + Android），但用户体验仍有明显短板：

- Agent 卡片信息密度低，只显示名称和状态，无法一眼判断进展
- Desktop 最小化到托盘后无系统通知，容易错过关键事件
- 手机连接需要手动输入 IP + Token，门槛高
- 没有消息预览，必须点进 Monitor 才能看到 Agent 在干什么
- 头部栏只有连接状态灯，缺少全局概览信息

本计划目标：**让用户打开 App 3 秒内掌握所有 Agent 状态，关键事件零遗漏。**

---

## Phase A — Agent 卡片信息密度提升

> 目标：Dashboard 卡片从"能看"变成"够用"，一眼看出每个 Agent 在干什么、跑了多久、进展如何。

### A1. Server 端：Agent 数据增加统计字段

**文件**：`server/src/agent-manager.js`

Agent 返回数据新增以下字段（前端聚合，不需要新表）：

```javascript
// 在 getAgent() 和 getAgents() 中增加统计
function enrichAgent(agent) {
  if (!agent) return agent;
  const db = getDb();

  // 最后一条消息预览
  const lastMsg = db.prepare(
    'SELECT content, tool_name, event_type FROM messages WHERE agent_id = ? ORDER BY timestamp DESC LIMIT 1'
  ).get(agent.id);

  // 消息总数
  const { count: messageCount } = db.prepare(
    'SELECT COUNT(*) as count FROM messages WHERE agent_id = ?'
  ).get(agent.id);

  // 当前工具名（最后一条 tool_use 事件的工具名）
  const currentTool = db.prepare(
    "SELECT tool_name FROM messages WHERE agent_id = ? AND event_type = 'tool_use' ORDER BY timestamp DESC LIMIT 1"
  ).get(agent.id);

  // 运行时长（从 status 变为 RUNNING 的时间算起，用 created_at 近似）
  const runningSince = agent.status === 'RUNNING' ? agent.updatedAt : null;

  return {
    ...agent,
    lastMessage: lastMsg ? {
      content: lastMsg.content?.slice(0, 80) || null,
      toolName: lastMsg.tool_name,
      eventType: lastMsg.event_type,
    } : null,
    messageCount,
    currentTool: currentTool?.tool_name || null,
    runningSince,
  };
}
```

**修改 `getAgent()`**：返回 `enrichAgent(toCamelCase(row))`
**修改 `getAgents()`**：返回 `agents.map(a => enrichAgent(toCamelCase(a)))`

**新增 SSE 事件字段**：`agent_update` 事件增加 `currentTool` 和 `messageCount`

```javascript
// hook-parser.js 中 broadcast agent_update 时
broadcast('agent_update', {
  agentId,
  status: updatedAgent.status,
  name: updatedAgent.name,
  currentTool: toolName || null,  // 新增
  messageCount: getMessageCount(agentId),  // 新增
  timestamp: Date.now(),
});
```

**新增辅助函数**：
```javascript
function getMessageCount(agentId) {
  const db = getDb();
  const { count } = db.prepare('SELECT COUNT(*) as count FROM messages WHERE agent_id = ?').get(agentId);
  return count;
}
```

### A2. Server 端：API 响应更新

**文件**：`server/src/routes/agents.js`

无需修改路由，`getAgent()` 和 `getAgents()` 返回值自动包含新字段。

### A3. Desktop 端：Agent 数据模型扩展

**文件**：`desktop/src-tauri/src/models.rs`

```rust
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
    // 新增字段
    pub last_message: Option<LastMessage>,
    pub message_count: Option<i32>,
    pub current_tool: Option<String>,
    pub running_since: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LastMessage {
    pub content: Option<String>,
    pub tool_name: Option<String>,
    pub event_type: String,
}
```

**文件**：`desktop/src/types.ts`

```typescript
export interface LastMessage {
  content: string | null;
  toolName: string | null;
  eventType: string;
}

export interface Agent {
  id: string;
  name: string;
  status: AgentStatus;
  projectPath: string | null;
  lastHeartbeat: number;
  createdAt: number;
  updatedAt: number;
  // 新增字段
  lastMessage: LastMessage | null;
  messageCount: number;
  currentTool: string | null;
  runningSince: number | null;
}
```

### A4. Desktop 端：Agent 卡片 UI 重构

**文件**：`desktop/src/components/agent-card.ts`

卡片布局从两行升级为四行信息区：

```
┌─────────────────────────────────────────┐
│ 🟢 agent-name                    RUNNING │  ← 状态点 + 名称 + 状态标签
│ /path/to/project                        │  ← 项目路径
│ 🔧 Bash: git status                     │  ← 当前工具名 + 工具输入预览
│ 12 messages · 3m ago · running 2m 30s   │  ← 消息数 + 最后心跳 + 运行时长
└─────────────────────────────────────────┘
```

**实现细节**：

```typescript
export function createAgentCard(agent: Agent, onClick: (id: string) => void): HTMLElement {
  const card = document.createElement('div');
  card.className = 'agent-card';
  card.dataset.agentId = agent.id;

  // 运行时长计算
  const runningTime = agent.runningSince ? formatDuration(Date.now() - agent.runningSince) : '';

  // 当前工具信息
  const toolInfo = agent.currentTool
    ? `<div class="agent-tool" style="display:flex;align-items:center;gap:4px;font-size:12px;color:var(--accent);margin-top:4px;">
        <span class="tool-icon">🔧</span>
        <span class="tool-name">${escapeHtml(agent.currentTool)}</span>
        ${agent.lastMessage?.content ? `<span class="tool-preview" style="color:var(--text-tertiary);max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">· ${escapeHtml(agent.lastMessage.content)}</span>` : ''}
       </div>`
    : '';

  // 底部统计行
  const stats = [
    agent.messageCount ? `${agent.messageCount} messages` : '',
    formatRelativeTime(agent.lastHeartbeat),
    runningTime ? `running ${runningTime}` : '',
  ].filter(Boolean).join(' · ');

  card.innerHTML = `
    <div class="agent-card-header" style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
      <div class="agent-status-dot"></div>
      <div class="agent-info" style="flex:1;min-width:0;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span class="agent-name" style="font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(agent.name)}</span>
          <span class="agent-status-label" style="font-size:11px;padding:2px 8px;border-radius:10px;font-weight:500;">${agent.status}</span>
        </div>
        <div class="agent-path" style="font-size:12px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">${escapeHtml(agent.projectPath || '未知路径')}</div>
      </div>
    </div>
    ${toolInfo}
    <div class="agent-card-footer" style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;padding-top:6px;border-top:1px solid var(--border-color);">
      <span class="agent-stats" style="font-size:11px;color:var(--text-tertiary);">${stats}</span>
    </div>
  `;

  // 状态标签颜色
  const statusLabel = card.querySelector('.agent-status-label') as HTMLElement;
  statusLabel.style.background = `var(--status-${agent.status.toLowerCase()})20`;
  statusLabel.style.color = `var(--status-${agent.status.toLowerCase()})`;

  // ... hover 事件、click 事件保持不变
}
```

**新增 `updateAgentCard()` 增量更新**：

```typescript
export function updateAgentCard(card: HTMLElement, agent: Agent) {
  // 更新状态点
  const dot = card.querySelector('.status-dot') as HTMLElement;
  if (dot) updateStatusDot(dot, agent.status);

  // 更新状态标签
  const label = card.querySelector('.agent-status-label');
  if (label) {
    label.textContent = agent.status;
    (label as HTMLElement).style.background = `var(--status-${agent.status.toLowerCase()})20`;
    (label as HTMLElement).style.color = `var(--status-${agent.status.toLowerCase()})`;
  }

  // 更新当前工具
  const toolEl = card.querySelector('.agent-tool');
  if (agent.currentTool) {
    if (toolEl) {
      toolEl.querySelector('.tool-name')!.textContent = agent.currentTool;
      const preview = toolEl.querySelector('.tool-preview');
      if (preview && agent.lastMessage?.content) {
        preview.textContent = `· ${agent.lastMessage.content.slice(0, 40)}`;
      }
    }
  }

  // 更新统计行
  const statsEl = card.querySelector('.agent-stats');
  if (statsEl) {
    const runningTime = agent.runningSince ? formatDuration(Date.now() - agent.runningSince) : '';
    statsEl.textContent = [
      agent.messageCount ? `${agent.messageCount} messages` : '',
      formatRelativeTime(agent.lastHeartbeat),
      runningTime ? `running ${runningTime}` : '',
    ].filter(Boolean).join(' · ');
  }

  // 更新左侧边框
  card.style.borderLeft = agent.status === 'RUNNING' ? '3px solid var(--status-running)' : '';
}
```

### A5. 新增工具函数

**文件**：`desktop/src/utils.ts`

```typescript
export function formatDuration(ms: number): string {
  if (ms < 1000) return '< 1s';
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainSeconds = seconds % 60;
  if (minutes < 60) return `${minutes}m ${remainSeconds}s`;
  const hours = Math.floor(minutes / 60);
  const remainMinutes = minutes % 60;
  return `${hours}h ${remainMinutes}m`;
}
```

### A6. Dashboard 运行时长实时刷新

**文件**：`desktop/src/components/dashboard.ts`

RUNNING 状态的卡片需要每秒更新运行时长显示：

```typescript
// 在 createDashboard() 中添加定时器
let refreshTimer: ReturnType<typeof setInterval> | null = null;

refreshTimer = setInterval(() => {
  const runningCards = grid.querySelectorAll('.agent-card[data-agent-id]');
  // 运行时长由 CSS 或 JS 每秒更新
  // 实际上只需要重新触发 agent-update 事件即可
}, 10000); // 每 10 秒刷新一次，不需要每秒

// 组件销毁时清除
// 在 router 切换时 clearInterval
```

---

## Phase B — Windows 系统通知

> 目标：Agent 完成或出错时，即使窗口最小化到托盘，也能弹出 Windows Toast 通知。

### B1. Rust 端：Windows 通知集成

**文件**：`desktop/src-tauri/Cargo.toml`

新增依赖：
```toml
[dependencies]
# ... existing deps
tauri-plugin-notification = "2"
```

**文件**：`desktop/src-tauri/src/main.rs`

```rust
fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())  // 新增
        // ... rest of setup
}
```

**文件**：`desktop/src-tauri/tauri.conf.json`

```json
{
  "plugins": {
    "notification": {
      "enabled": true
    }
  }
}
```

### B2. Rust 端：SSE 事件触发通知

**文件**：`desktop/src-tauri/src/sse.rs`

在 `connect_and_listen()` 中，解析 `agent_update` 事件时检测状态变更：

```rust
// 在 agent_update 处理逻辑中
if event_name == "agent_update" {
    let _ = app.emit("sse-agent-update", &data);

    // 检测终态，触发系统通知
    if let Ok(update) = serde_json::from_str::<serde_json::Value>(&data) {
        let status = update["status"].as_str().unwrap_or("");
        let name = update["agentId"].as_str().unwrap_or("Agent");
        if status == "COMPLETED" || status == "ERROR" {
            let title = if status == "COMPLETED" {
                format!("{} 完成", name)
            } else {
                format!("{} 出错", name)
            };
            let _ = app.emit("show-notification", serde_json::json!({
                "title": title,
                "body": if status == "COMPLETED" { "任务已完成" } else { "任务执行出错，请检查" }
            }));
        }
    }
}
```

### B3. Frontend：监听通知事件

**文件**：`desktop/src/events.ts`

```typescript
// 在 subscribeToEvents 中新增
if (callbacks.onNotification)
    unlisteners.push(listen('show-notification', e => callbacks.onNotification!(e.payload)));
```

**文件**：`desktop/src/components/app.ts`

```typescript
import { sendNotification } from '@tauri-apps/plugin-notification';

// 在 subscribeToEvents 中
subscribeToEvents({
  // ... existing callbacks
  onNotification: (payload: any) => {
    sendNotification({
      title: payload.title,
      body: payload.body,
    });
  },
});
```

### B4. 通知权限与设置

**文件**：`desktop/src/components/settings.ts`

在设置页新增通知开关：

```html
<div style="margin-top:var(--spacing-lg);">
  <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
    <input type="checkbox" id="notify-enabled" checked>
    <span style="font-size:13px;font-weight:600;">启用系统通知</span>
  </label>
  <p style="font-size:12px;color:var(--text-tertiary);margin-top:4px;">Agent 完成或出错时弹出 Windows 通知</p>
</div>
```

**文件**：`desktop/src-tauri/src/commands.rs`

```rust
#[tauri::command]
pub async fn set_notification_enabled(enabled: bool) -> Result<(), String> {
    // 保存到 settings
    let mut s = settings::load_settings();
    s.notifications_enabled = enabled;
    settings::save_settings(&s).map_err(|e| e.to_string())
}
```

---

## Phase C — 扫码连接

> 目标：手机连接从"手动输入 IP + Token"变成"扫一扫"。

### C1. Server 端：生成连接二维码数据

**文件**：`server/src/routes/agents.js`（或新建 `server/src/routes/qrcode.js`）

新增 API 端点：

```javascript
// GET /api/connect-info
// 返回用于生成二维码的 JSON 数据
router.get('/api/connect-info', (req, res) => {
  const os = require('os');
  const interfaces = os.networkInterfaces();

  // 获取局域网 IP
  let lanIp = '127.0.0.1';
  for (const [name, addrs] of Object.entries(interfaces)) {
    for (const addr of addrs) {
      if (addr.family === 'IPv4' && !addr.internal) {
        lanIp = addr.address;
        break;
      }
    }
  }

  res.json({
    url: `http://${lanIp}:${PORT}`,
    token: CAM_TOKEN,
    version: '1.0',
  });
});
```

### C2. Desktop 端：设置页显示二维码

**文件**：`desktop/package.json`

新增依赖：
```json
{
  "dependencies": {
    "qrcode": "^1.5.3"
  }
}
```

**文件**：`desktop/src/components/settings.ts`

```typescript
import QRCode from 'qrcode';

// 在连接成功后，获取 connect-info 并生成二维码
async function showPhoneQRCode(phoneConfig: HTMLElement, serverUrl: string) {
  try {
    const resp = await fetch(`${serverUrl}/api/connect-info`);
    const info = await resp.json();

    phoneConfig.style.display = 'block';

    // 生成二维码 canvas
    const qrContainer = phoneConfig.querySelector('.qr-container') as HTMLElement;
    qrContainer.innerHTML = '';
    const canvas = document.createElement('canvas');
    await QRCode.toCanvas(canvas, JSON.stringify(info), {
      width: 200,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' }
    });
    qrContainer.appendChild(canvas);

    // 同时显示文字版（备用）
    const phoneUrl = phoneConfig.querySelector('#phone-url') as HTMLElement;
    const phoneToken = phoneConfig.querySelector('#phone-token') as HTMLElement;
    phoneUrl.textContent = info.url;
    phoneToken.textContent = info.token;
  } catch (e) {
    console.warn('Failed to generate QR code:', e);
  }
}
```

**设置页 HTML 新增二维码区域**：

```html
<div id="phone-config" style="display:none;">
  <div style="font-size:13px;font-weight:600;margin-bottom:8px;">手机连接</div>
  <div style="text-align:center;margin-bottom:12px;">
    <div class="qr-container" style="display:inline-block;padding:8px;background:white;border-radius:8px;"></div>
    <p style="font-size:12px;color:var(--text-tertiary);margin-top:8px;">用 Android App 扫描二维码自动连接</p>
  </div>
  <details style="font-size:12px;">
    <summary style="cursor:pointer;color:var(--text-secondary);">手动连接信息</summary>
    <!-- 原有的 phone-url 和 phone-token -->
  </details>
</div>
```

### C3. Android 端：扫码连接

**文件**：`android/app/build.gradle`

```groovy
dependencies {
    // 新增
    implementation 'com.google.mlkit:barcode-scanning:17.2.0'
    implementation 'androidx.camera:camera-camera2:1.3.0'
    implementation 'androidx.camera:camera-lifecycle:1.3.0'
    implementation 'androidx.camera:camera-view:1.3.0'
}
```

**新建文件**：`android/app/src/main/java/com/cam/app/ui/ScanScreen.kt`

```kotlin
@Composable
fun ScanScreen(onConnect: (String, String) -> Unit, onBack: () -> Unit) {
    // 1. 请求相机权限
    // 2. 打开 CameraX 预览
    // 3. 用 ML Kit BarcodeScanning 扫描二维码
    // 4. 解析 JSON { url, token, version }
    // 5. 调用 onConnect(url, token)
}
```

**文件**：`android/app/src/main/java/com/cam/app/ui/SettingsScreen.kt`

在设置页新增"扫码连接"按钮：

```kotlin
Button(onClick = { navController.navigate("scan") }) {
    Text("扫码连接")
}
```

---

## Phase D — Dashboard 全局概览增强

> 目标：头部栏从"连接灯"升级为"控制台"，一眼看到全局状态。

### D1. Header 信息增强

**文件**：`desktop/src/components/header.ts`

头部栏布局升级：

```
┌──────────────────────────────────────────────────────────────────┐
│ CAM  Claude Agent Monitor    ● 已连接    🟢3 🟡1 🔴1    ⚙      │
└──────────────────────────────────────────────────────────────────┘
```

```typescript
export function createHeader(): HTMLElement {
  // ... existing code

  header.innerHTML = `
    <div class="header-left" style="display:flex;align-items:center;gap:8px;">
      <h1 class="header-title" style="font-size:18px;font-weight:700;">CAM</h1>
      <span class="header-subtitle" style="font-size:13px;color:var(--text-secondary);">Claude Agent Monitor</span>
    </div>
    <div class="header-center" style="display:flex;align-items:center;gap:12px;">
      <div class="connection-indicator" style="display:flex;align-items:center;gap:6px;">
        <div class="connection-dot" style="width:8px;height:8px;border-radius:50%;background:var(--text-tertiary);"></div>
        <span class="connection-text" style="font-size:13px;color:var(--text-secondary);">未连接</span>
      </div>
      <div class="header-stats" style="display:flex;align-items:center;gap:8px;font-size:12px;">
        <span class="stat-running" style="display:none;">
          <span style="color:var(--status-running);">●</span>
          <span class="stat-running-count">0</span>
        </span>
        <span class="stat-completed" style="display:none;">
          <span style="color:var(--status-completed);">●</span>
          <span class="stat-completed-count">0</span>
        </span>
        <span class="stat-error" style="display:none;">
          <span style="color:var(--status-error);">●</span>
          <span class="stat-error-count">0</span>
        </span>
      </div>
    </div>
    <div class="header-right" style="display:flex;align-items:center;gap:8px;">
      <button class="btn-icon settings-btn" title="设置" style="font-size:20px;padding:4px 8px;border-radius:var(--radius-sm);">⚙</button>
    </div>
  `;

  // 监听 agent-update 事件，更新统计
  document.addEventListener('agent-update', ((e: CustomEvent) => {
    updateHeaderStats(header);
  }) as EventListener);

  return header;
}

function updateHeaderStats(header: HTMLElement) {
  // 从 DOM 中统计各状态的 Agent 数量
  const cards = document.querySelectorAll('.agent-card');
  let running = 0, completed = 0, error = 0;
  cards.forEach(card => {
    const label = card.querySelector('.agent-status-label');
    if (label) {
      const status = label.textContent?.trim();
      if (status === 'RUNNING') running++;
      else if (status === 'COMPLETED') completed++;
      else if (status === 'ERROR') error++;
    }
  });

  const updateStat = (cls: string, count: number) => {
    const el = header.querySelector(cls) as HTMLElement;
    if (el) {
      el.style.display = count > 0 ? 'inline-flex' : 'none';
      el.querySelector('span:last-child')!.textContent = String(count);
    }
  };
  updateStat('.stat-running', running);
  updateStat('.stat-completed', completed);
  updateStat('.stat-error', error);
}
```

### D2. Dashboard 状态筛选

**文件**：`desktop/src/components/dashboard.ts`

在卡片网格上方增加状态筛选栏：

```
[ 全部(5) ] [ 运行中(2) ] [ 完成(2) ] [ 出错(1) ] [ 空闲(0) ]
```

```typescript
function createFilterBar(grid: HTMLElement): HTMLElement {
  const bar = document.createElement('div');
  bar.className = 'filter-bar';
  bar.style.cssText = 'display:flex;gap:8px;padding:0 var(--spacing-md) var(--spacing-md);';

  const filters = [
    { label: '全部', status: null },
    { label: '运行中', status: 'RUNNING' },
    { label: '完成', status: 'COMPLETED' },
    { label: '出错', status: 'ERROR' },
    { label: '空闲', status: 'IDLE' },
  ];

  let activeFilter: string | null = null;

  for (const f of filters) {
    const btn = document.createElement('button');
    btn.className = 'filter-btn' + (f.status === null ? ' active' : '');
    btn.style.cssText = `
      padding:4px 12px;border-radius:12px;font-size:12px;font-weight:500;
      border:1px solid var(--border-color);background:transparent;color:var(--text-secondary);
      cursor:pointer;transition:all 0.2s;
    `;
    btn.textContent = f.label;
    btn.dataset.status = f.status || 'all';

    btn.addEventListener('click', () => {
      activeFilter = f.status;
      bar.querySelectorAll('.filter-btn').forEach(b => {
        (b as HTMLElement).style.background = 'transparent';
        (b as HTMLElement).style.color = 'var(--text-secondary)';
      });
      btn.style.background = 'var(--accent)';
      btn.style.color = 'white';

      // 筛选卡片
      grid.querySelectorAll('.agent-card').forEach(card => {
        const status = (card as HTMLElement).querySelector('.agent-status-label')?.textContent?.trim();
        (card as HTMLElement).style.display = (!f.status || status === f.status) ? '' : 'none';
      });
    });

    bar.appendChild(btn);
  }

  return bar;
}
```

### D3. Dashboard 排序

Agent 卡片默认按优先级排序：RUNNING > ERROR > COMPLETED > IDLE

```typescript
async function loadAgents(grid: HTMLElement) {
  const result = await api.getAgents();
  const agents = result.agents || result; // 兼容新旧格式

  // 按状态优先级排序
  const priority: Record<string, number> = { RUNNING: 0, RETRYING: 1, ERROR: 2, COMPLETED: 3, IDLE: 4 };
  agents.sort((a: Agent, b: Agent) => (priority[a.status] ?? 5) - (priority[b.status] ?? 5));

  grid.innerHTML = '';
  // ...
}
```

---

## Phase E — Monitor 视图增强

> 目标：消息流更易读，关键信息更突出。

### E1. 消息计数与类型统计

**文件**：`desktop/src/components/monitor.ts`

Monitor 顶部栏增加统计信息：

```
← 返回  agent-name          42 messages  📝12 🔧8 💭5 ❌2
```

```typescript
// 在 monitor-bar 中增加统计区域
const statsEl = document.createElement('div');
statsEl.className = 'monitor-stats';
statsEl.style.cssText = 'margin-left:auto;display:flex;gap:8px;font-size:12px;color:var(--text-tertiary);';
bar.appendChild(statsEl);

// 监听新消息，更新统计
let stats = { total: 0, text: 0, tool: 0, thinking: 0, error: 0 };
document.addEventListener('new-message', ((e: CustomEvent) => {
  const msg = e.detail as Message;
  if (msg.agentId !== agentId) return;
  stats.total++;
  if (msg.eventType === 'text_delta' || msg.eventType === 'complete') stats.text++;
  else if (msg.eventType === 'tool_use' || msg.eventType === 'tool_result') stats.tool++;
  else if (msg.eventType.startsWith('thinking')) stats.thinking++;
  else if (msg.eventType === 'error') stats.error++;

  statsEl.textContent = `${stats.total} messages  📝${stats.text} 🔧${stats.tool} 💭${stats.thinking} ❌${stats.error}`;
}) as EventListener);
```

### E2. 消息时间戳显示

**文件**：`desktop/src/components/message-bubble.ts`

每条消息增加时间戳：

```typescript
export function createMessageBubble(msg: Message): HTMLElement {
  const bubble = document.createElement('div');
  // ... existing code

  const time = document.createElement('span');
  time.className = 'message-time';
  time.style.cssText = 'font-size:10px;color:var(--text-tertiary);margin-top:2px;';
  time.textContent = formatTime(msg.timestamp);
  bubble.appendChild(time);

  return bubble;
}
```

### E3. 错误消息样式增强

**文件**：`desktop/src/components/error-bubble.ts`

错误消息增加醒目样式：

```typescript
export function createErrorBubble(msg: Message): HTMLElement {
  const bubble = document.createElement('div');
  bubble.className = 'message-bubble error-bubble';
  bubble.style.cssText = `
    background: #fef2f2;
    border: 1px solid #fecaca;
    border-left: 3px solid #ef4444;
    border-radius: var(--radius-sm);
    padding: 8px 12px;
    margin: 4px 0;
    animation: shake 0.3s ease-in-out;
  `;
  // ... content rendering
}
```

新增 CSS 动画：

```css
@keyframes shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-4px); }
  75% { transform: translateX(4px); }
}
```

---

## Phase F — 连接体验优化

> 目标：连接更稳定，重连更智能，断线提示更清晰。

### F1. 连接状态 Banner 增强

**文件**：`desktop/src/components/connection-banner.ts`

当前 Banner 只显示文字，增加操作按钮：

```typescript
export function updateConnectionBanner(banner: HTMLElement, status: ConnectionStatus) {
  if (status.connected) {
    banner.style.display = 'none';
    return;
  }

  banner.style.display = 'flex';
  banner.innerHTML = `
    <div style="flex:1;">
      <strong>${status.reconnecting ? '连接中断' : '未连接'}</strong>
      <span style="margin-left:8px;font-size:13px;color:var(--text-secondary);">
        ${status.reconnecting ? '正在重新连接...' : '请检查服务器状态'}
      </span>
    </div>
    <button class="banner-action" style="padding:4px 12px;border-radius:var(--radius-sm);font-size:12px;background:var(--accent);color:white;">
      ${status.reconnecting ? '取消重连' : '重新连接'}
    </button>
  `;

  banner.querySelector('.banner-action')!.addEventListener('click', () => {
    if (status.reconnecting) {
      // 取消重连逻辑
    } else {
      // 重新连接逻辑
      api.loadSettings().then(s => {
        if (s.serverUrl && s.token) api.connectServer(s.serverUrl, s.token);
      });
    }
  });
}
```

### F2. 自动重连时显示重连次数和倒计时

**文件**：`desktop/src-tauri/src/sse.rs`

SSE 重连时，emit 更详细的状态：

```rust
let _ = app.emit("connection-status", serde_json::json!({
    "connected": false,
    "reconnecting": true,
    "serverUrl": client.base_url(),
    "retryIn": backoff_ms / 1000,
    "attempt": attempt,
}));
```

**Frontend** 显示："正在重连 (第 3 次，5s 后重试)..."

### F3. 首次连接超时提示

**文件**：`desktop/src/components/app.ts`

自动连接增加超时检测：

```typescript
async function tryAutoConnect(main: HTMLElement) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000); // 5 秒超时

  try {
    const config = await fetch('http://localhost:3900/api/config', {
      signal: controller.signal
    }).then(r => r.json());
    clearTimeout(timeout);

    if (config.token) {
      await doConnect(`http://localhost:${config.port}`, config.token);
      showToast('自动连接成功', 'success');
      return true;
    }
  } catch (_) {
    clearTimeout(timeout);
  }
  return false;
}
```

---

## Phase G — 数据与性能

> 目标：大数据量下依然流畅，内存占用可控。

### G1. Server 端：消息清理策略

**文件**：`server/src/agent-manager.js`

新增定时清理，保留每个 Agent 最近 7 天的消息：

```javascript
function cleanupOldMessages() {
  const db = getDb();
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const result = db.prepare('DELETE FROM messages WHERE timestamp < ?').run(sevenDaysAgo);
  if (result.changes > 0) {
    console.log(`Cleaned up ${result.changes} old messages`);
  }
}

// 在 startHeartbeatMonitor 中一起启动
function startHeartbeatMonitor() {
  // ... existing heartbeat timer
  // 每小时清理一次
  setInterval(cleanupOldMessages, 3600000);
}
```

### G2. Desktop 端：SQLite 自动清理

**文件**：`desktop/src-tauri/src/db.rs`

```rust
pub fn cleanup_old_messages(conn: &Connection, days: i64) -> CamResult<usize> {
    let cutoff = chrono::Utc::now().timestamp_millis() - days * 24 * 60 * 60 * 1000;
    let count = conn.execute(
        "DELETE FROM messages WHERE timestamp < ?1",
        params![cutoff],
    )?;
    Ok(count)
}
```

在连接成功后自动执行一次清理。

### G3. Server 端：Agent 列表分页优化

**文件**：`server/src/routes/agents.js`

当前 `getAgents()` 返回 `{ agents, total }`，但前端 `api.getAgents()` 没有处理分页格式。统一为：

```javascript
// 返回格式
{
  agents: [...],
  total: 5,
  hasMore: false
}
```

前端兼容：
```typescript
getAgents: async () => {
  const result = await invoke<any>('get_agents');
  return Array.isArray(result) ? result : result.agents || [];
}
```

---

## Phase H — 收尾与测试

### H1. Server 测试更新

**文件**：`server/tests/` 目录

- 更新 agent 相关测试，验证新字段（lastMessage, messageCount, currentTool）
- 新增 `/api/connect-info` 端点测试
- 新增消息清理功能测试

### H2. Desktop Rust 测试更新

**文件**：`desktop/src-tauri/src/db.rs`

- 新增 `cleanup_old_messages()` 测试
- 更新 `get_agents()` 测试验证新字段

### H3. CSS 动画与主题

**文件**：`desktop/src/styles/global.css`

```css
/* 错误抖动动画 */
@keyframes shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-4px); }
  75% { transform: translateX(4px); }
}

/* 状态标签样式 */
.agent-status-label {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 10px;
  font-weight: 500;
}

/* 筛选按钮激活态 */
.filter-btn.active {
  background: var(--accent);
  color: white;
  border-color: var(--accent);
}

/* 深色主题下错误气泡 */
[data-theme="dark"] .error-bubble {
  background: #2d1b1b;
  border-color: #5c2b2b;
}
```

---

## Phase I — Hooks 生命周期管理

> 目标：仅在 CAM Desktop 运行时才 hook Claude Code，关闭后自动移除，避免永久污染用户配置。

### 问题分析

当前 `server/src/app.js` 启动时调用 `autoSetupHooks()`，把 hooks 写入 `~/.claude/settings.json` 后永久生效。即使 CAM 已关闭，Claude Code 仍会尝试向已停止的 Server 发送事件，造成不必要的错误。

### I1. Server 端：移除启动时自动 hook

**文件**：`server/src/app.js`

- 删除第 88 行的 `autoSetupHooks()` 调用
- 保留 `autoSetupHooks()` 函数定义，改为由 API 触发

### I2. Server 端：新增 Hooks 生命周期 API

**文件**：`server/src/routes/hooks.js`

新增两个端点：

```javascript
// POST /api/hooks/setup — 写入 CAM hooks 到 ~/.claude/settings.json
router.post('/api/hooks/setup', (req, res) => {
  try {
    autoSetupHooks();
    res.json({ ok: true, message: 'Hooks configured' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/hooks/cleanup — 移除 CAM hooks
router.post('/api/hooks/cleanup', (req, res) => {
  try {
    removeCamHooks();
    res.json({ ok: true, message: 'Hooks removed' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
```

**新增 `removeCamHooks()` 函数**（在 `app.js` 中）：

```javascript
function removeCamHooks() {
  const claudeSettingsPath = path.join(require('os').homedir(), '.claude', 'settings.json');
  try {
    if (!fs.existsSync(claudeSettingsPath)) return;
    const settings = JSON.parse(fs.readFileSync(claudeSettingsPath, 'utf8'));
    if (!settings.hooks) return;

    const camMarker = 'cam-auto-hook';

    // 遍历所有事件，过滤掉包含 cam-auto-hook 标记的 hook
    for (const eventName of ['PreToolUse', 'PostToolUse', 'Stop']) {
      if (!settings.hooks[eventName]) continue;
      settings.hooks[eventName] = settings.hooks[eventName].filter(h => {
        // 保留不包含 CAM 标记的 hook（如 Prettier）
        return !(h.hooks && h.hooks.some(hh => hh[camMarker]));
      });
      // 如果过滤后为空，删除该事件键
      if (settings.hooks[eventName].length === 0) {
        delete settings.hooks[eventName];
      }
    }

    fs.writeFileSync(claudeSettingsPath, JSON.stringify(settings, null, 2));
    console.log('CAM hooks removed from Claude Code settings');
  } catch (e) {
    console.warn('Could not remove CAM hooks:', e.message);
  }
}
```

### I3. Desktop 端：Tauri 命令

**文件**：`desktop/src-tauri/src/commands.rs`

```rust
#[tauri::command]
pub async fn setup_hooks(state: State<'_, AppState>) -> Result<(), String> {
    let client_guard = state.api_client.lock().map_err(|e| e.to_string())?;
    let client = client_guard.as_ref().ok_or("Not connected")?;
    let url = format!("{}/api/hooks/setup", client.base_url());
    let resp = reqwest::Client::new()
        .post(&url)
        .header("Authorization", format!("Bearer {}", client.token()))
        .send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("Setup hooks failed: {}", resp.status()));
    }
    Ok(())
}

#[tauri::command]
pub async fn cleanup_hooks(state: State<'_, AppState>) -> Result<(), String> {
    let client_guard = state.api_client.lock().map_err(|e| e.to_string())?;
    let client = client_guard.as_ref().ok_or("Not connected")?;
    let url = format!("{}/api/hooks/cleanup", client.base_url());
    let resp = reqwest::Client::new()
        .post(&url)
        .header("Authorization", format!("Bearer {}", client.token()))
        .send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("Cleanup hooks failed: {}", resp.status()));
    }
    Ok(())
}
```

### I4. Desktop 端：生命周期绑定

**文件**：`desktop/src-tauri/src/main.rs`

```rust
fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            // 连接成功后自动 setup hooks
            let app_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                // 等待连接成功后再调用
                tokio::time::sleep(std::time::Duration::from_secs(2)).await;
                let state = app_handle.state::<crate::state::AppState>();
                if let Ok(()) = crate::commands::setup_hooks(state).await {
                    tracing::info!("CAM hooks configured on app start");
                }
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { .. } = event {
                // 窗口关闭时清理 hooks
                let state = window.state::<crate::state::AppState>();
                if let Ok(()) = tauri::async_runtime::block_on(
                    crate::commands::cleanup_hooks(state)
                ) {
                    tracing::info!("CAM hooks cleaned up on app close");
                }
            }
        })
        // ... rest of builder
}
```

### I5. 测试

- Server 测试：验证 `/api/hooks/setup` 和 `/api/hooks/cleanup` 正确写入和移除 hooks
- 验证 cleanup 不影响非 CAM 的 hooks（如 Prettier hooks）
- 验证 cleanup 后 Claude Code 不再向 CAM Server 发送事件

---

## 提交计划

| # | 类型 | 范围 | 提交信息 |
|---|------|------|---------|
| 1 | feat | server | add agent enrichment with lastMessage, messageCount, currentTool fields |
| 2 | feat | server | add /api/connect-info endpoint for QR code connection |
| 3 | feat | server | add automatic message cleanup for messages older than 7 days |
| 4 | feat | desktop | extend Agent model with lastMessage, messageCount, currentTool fields |
| 5 | style | desktop | redesign AgentCard with tool info, message count, and runtime display |
| 6 | feat | desktop | add dashboard status filter bar with RUNNING/COMPLETED/ERROR tabs |
| 7 | feat | desktop | add dashboard sorting by status priority (RUNNING > ERROR > COMPLETED > IDLE) |
| 8 | feat | desktop | add header agent stats counter (running/completed/error counts) |
| 9 | feat | desktop | add Windows toast notifications for agent completion and errors |
| 10 | feat | desktop | add notification toggle in settings page |
| 11 | feat | desktop | add QR code generation in settings page for phone connection |
| 12 | feat | desktop | add message count and type stats in monitor header bar |
| 13 | style | desktop | add timestamp display to message bubbles |
| 14 | style | desktop | enhance error bubble with shake animation and red border |
| 15 | feat | desktop | add connection banner with reconnect/cancel actions |
| 16 | feat | desktop | add auto-connect timeout detection (5s) |
| 17 | feat | desktop | add SQLite auto-cleanup for old messages on connect |
| 18 | feat | android | add QR code scanning screen with ML Kit barcode scanning |
| 19 | test | server | update tests for enriched agent fields and new endpoints |
| 20 | test | desktop | add tests for message cleanup and new model fields |
| 21 | style | desktop | add CSS animations and dark theme error bubble styles |
| 22 | feat | server | remove auto hook on startup, add /api/hooks/setup and /api/hooks/cleanup endpoints |
| 23 | feat | server | add removeCamHooks function to clean CAM hooks from settings.json |
| 24 | feat | desktop | add setup_hooks and cleanup_hooks Tauri commands |
| 25 | feat | desktop | bind hooks lifecycle to app start and window close events |
| 26 | test | server | add tests for hooks setup/cleanup endpoints and non-CAM hook preservation |

---

## 验收标准

- [ ] Dashboard 卡片显示当前工具名、消息数、运行时长
- [ ] 卡片按状态优先级排序，RUNNING 排最前
- [ ] 状态筛选栏可按状态过滤卡片
- [ ] 头部栏显示各状态 Agent 数量统计
- [ ] Agent 完成/出错时弹出 Windows Toast 通知
- [ ] 设置页可开关通知
- [ ] 设置页显示连接二维码，Android App 可扫码连接
- [ ] Monitor 顶部显示消息计数和类型统计
- [ ] 消息气泡显示时间戳
- [ ] 错误消息有红色边框和抖动动画
- [ ] 连接 Banner 可点击重新连接
- [ ] 自动连接 5 秒超时后显示引导页
- [ ] Server 自动清理 7 天前的消息
- [ ] Server 启动时不再自动写入 hooks
- [ ] Desktop 启动后自动调用 /api/hooks/setup 写入 hooks
- [ ] Desktop 关闭时自动调用 /api/hooks/cleanup 移除 hooks
- [ ] cleanup 不影响非 CAM 的 hooks（如 Prettier）
- [ ] 所有现有测试通过
- [ ] 新增功能有对应测试覆盖
