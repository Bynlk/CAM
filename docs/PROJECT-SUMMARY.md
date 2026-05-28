# CAM — Claude Agent Monitor 项目功能总结

## 产品定位

CAM 是一套 **Claude Code Agent 实时监控方案**，让用户在离开工位时仍能通过手机或桌面端掌握所有 Agent 的运行状态。核心价值：**打开即用，自动捕获**。

---

## 系统架构

```
┌──────────────────┐         ┌──────────────────────┐         ┌──────────────────┐
│  Claude Code     │         │  CAM Server           │         │  客户端           │
│  (任意数量窗口)   │──Hook──▶│  Node.js + Express    │──SSE───▶│  Desktop / Phone  │
│  自动推送事件     │  HTTP   │  SQLite + SSE 广播    │  实时   │  实时监控 UI      │
└──────────────────┘         └──────────────────────┘         └──────────────────┘
     用户 PC (本机)                  用户 PC (本机)              PC / 手机 / 平板
```

---

## 三大模块

### 1. CAM Server（Node.js 中转服务）

**核心职责**：接收 Claude Code 事件，持久化存储，实时推送给所有客户端。

| 功能 | 说明 |
|------|------|
| Hook 接入 | 监听 Claude Code 的 PreToolUse / PostToolUse / Stop 生命周期事件 |
| Agent 状态机 | IDLE → RUNNING → RETRYING / COMPLETED / ERROR，自动心跳超时检测 |
| SSE 广播 | 实时推送消息和状态变更给所有连接的客户端 |
| SQLite 持久化 | Agent 信息和消息历史本地存储，支持分页查询 |
| Bearer Token 鉴权 | 可选认证，局域网模式可关闭 |
| FCM 推送 | Agent 完成/错误时推送手机通知（需 Firebase 配置） |
| 零配置启动 | 自动生成 Token，自动配置 Claude Code hooks |
| 双模式部署 | 局域网直连 / 远程服务器中转（Docker + Nginx） |
| 速率限制 | 远程模式自动启用，防暴力破解 |

**API 接口**：

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /health | 健康检查 |
| GET | /api/config | 公开端点，返回端口和 Token（供客户端自动发现） |
| POST | /api/agents/register | 注册 Agent |
| GET | /api/agents | 获取 Agent 列表（分页） |
| GET | /api/agents/:id | 获取单个 Agent |
| GET | /api/agents/:id/messages | 获取消息历史（游标分页） |
| POST | /api/agents/:id/heartbeat | 心跳上报 |
| POST | /api/hook | Claude Code 事件入口 |
| GET | /api/stream | SSE 实时事件流 |
| POST | /api/devices/register | 注册 FCM 设备 |

**Agent 状态机**：

```
IDLE ──▶ RUNNING ──▶ COMPLETED ──▶ IDLE (循环)
  │         │
  │         ├──▶ RETRYING ──▶ RUNNING / ERROR
  │         │
  │         └──▶ ERROR (终态，30s 心跳超时自动触发)
```

**环境变量**：

| 变量 | 默认值 | 说明 |
|------|--------|------|
| CAM_PORT | 3900 | 监听端口 |
| CAM_BIND | 127.0.0.1 | 绑定地址（远程部署用 0.0.0.0） |
| CAM_TOKEN | 自动生成 | 认证 Token，首次运行保存到 ~/.cam/token |
| CAM_CORS | * | CORS 来源白名单 |
| CAM_DB_PATH | 自动 | SQLite 数据库路径 |

---

### 2. CAM Desktop（Tauri 桌面客户端）

**核心职责**：Windows 桌面端实时监控，功能与 Android 对等。

| 功能 | 说明 |
|------|------|
| 自动连接 | 启动时自动读取 ~/.cam/token，连接 localhost server |
| Dashboard | Agent 卡片网格，实时状态更新，状态点动画 |
| Monitor | 全屏消息流视图，支持所有消息类型渲染 |
| Sidebar | Agent 切换侧边栏，可折叠 |
| Settings | 服务器配置，显示手机连接信息（IP + Token） |
| 深色/浅色主题 | 跟随系统自动切换 |
| 系统托盘 | 关闭窗口最小化到托盘，不退出 |
| 键盘快捷键 | Ctrl+1 Dashboard / Ctrl+2 Monitor / Ctrl+, Settings |
| mDNS 发现 | 自动发现局域网内的 CAM Server |
| 消息分页 | 滚动到顶部加载更早的消息 |
| 自动滚动 | 新消息自动滚底，手动上滑暂停 |
| Windows 通知 | Agent 完成/错误时系统通知 |
| 窗口状态记忆 | 记住窗口位置和大小 |
| 首次引导 | 无设置时显示连接向导 |

**技术栈**：Tauri v2 + Rust (tokio / reqwest / rusqlite) + TypeScript + Vite

**数据流**：
```
Server ──SSE──▶ Rust (sse.rs) ──写入──▶ SQLite (本地缓存)
                                            │
                         Tauri emit() ◄─────┘
                              │
                        Frontend listen()
                              │
                           UI 渲染
```

**UI 组件清单**：

| 组件 | 功能 |
|------|------|
| Header | 顶部栏，连接状态指示灯 |
| Dashboard | Agent 卡片网格 |
| AgentCard | 单个 Agent 卡片，状态点 + 信息 |
| Monitor | 消息流视图容器 |
| MessageList | 消息列表，自动滚动 + 分页 |
| MessageBubble | 文本消息气泡 |
| ThinkingBlock | 思考折叠块 + 旋转动画 |
| ToolCallCard | 工具调用卡片（蓝色，可折叠 JSON） |
| ToolResultCard | 工具结果卡片（绿色，可折叠） |
| ErrorBubble | 错误消息气泡（红色） |
| Sidebar | Agent 切换侧边栏 |
| ConnectionBanner | 连接状态横幅（断线/重连） |
| StatusDot | 状态指示点（呼吸/闪烁/快闪动画） |
| Toast | 轻量通知提示 |
| LoadingSkeleton | 骨架屏加载状态 |
| EmptyState | 空状态提示 |
| Settings | 设置页 + 手机连接信息 |

---

### 3. CAM Android（Kotlin 原生 App）

**核心职责**：手机端实时监控，出门在外也能看。

| 功能 | 说明 |
|------|------|
| Dashboard | Agent 卡片网格，实时状态更新 |
| Monitor | 全屏消息流，Thinking/Tool 动画 |
| SSE 客户端 | OkHttp EventSource，指数退避重连 |
| Room 离线缓存 | 离线浏览历史消息 |
| FCM 推送 | Agent 完成/错误时通知 |
| mDNS 自动发现 | 自动找到局域网内的 Server |
| ForegroundService | 锁屏后 SSE 不断线 |
| 深色/浅色主题 | Material 3 动态颜色 |
| 设置页 | Server URL + Token 配置 |
| 深链通知 | 点击通知跳转到对应 Agent |

---

## 零配置体验

### 启动流程

```
1. 双击 server/start.bat
   └── 自动生成 Token → ~/.cam/token
   └── 自动配置 Claude Code hooks → ~/.claude/settings.json
   └── Server 启动在 localhost:3900

2. 打开 CAM Desktop
   └── 自动读取 Token
   └── 自动连接 localhost:3900
   └── Dashboard 显示

3. 打开任意 Claude Code 窗口
   └── 自动使用全局 hooks
   └── Agent ID = 项目目录名
   └── 事件自动推送到 Server → Desktop 实时显示

4. 手机安装 Android App
   └── 设置页输入 PC 的局域网 IP + Token
   └── 实时监控
```

**用户需要做的事**：
- PC 端：双击 start.bat，打开 Desktop，完事
- 手机端：输入一次 PC 的 IP 和 Token，完事
- 之后所有 Claude Code 窗口自动捕获，无需任何配置

---

## 部署模式

### 模式 A：局域网直连（默认）

- Server 运行在用户 Windows PC
- Desktop 连接 localhost
- 手机通过 WiFi 连接局域网 IP
- 零延迟，零配置

### 模式 B：远程服务器中转

- Server 部署在云服务器（Docker）
- Nginx 反向代理 + SSL
- Claude Code hooks 指向公网地址
- 手机通过 4G/5G 连接
- 支持 IP 白名单、速率限制

---

## 项目数据

| 指标 | 数值 |
|------|------|
| 总 Commits | 143 |
| Release Tags | v1.0.0 / v1.1.0 / v1.2.0 |
| Server 测试 | 30 个（单元 + 集成 + 压测） |
| Desktop 测试 | 13 个（Rust 单元 + 集成） |
| Android 测试 | 已有 |
| UI 组件 | 17 个 |
| REST API | 10 个端点 |
| 支持平台 | Windows (Desktop + Server) / Android |

---

## 文件结构

```
CAM/
├── server/                    # Node.js 中转服务
│   ├── src/
│   │   ├── app.js            # 入口，Express 配置，零配置逻辑
│   │   ├── agent-manager.js  # Agent 状态机 + CRUD
│   │   ├── sse-server.js     # SSE 广播
│   │   ├── hook-parser.js    # Claude Code hook 解析
│   │   ├── fcm-service.js    # FCM 推送
│   │   ├── middleware/       # 鉴权 + 速率限制
│   │   ├── routes/           # REST API 路由
│   │   └── db/               # SQLite schema
│   ├── tests/                # 30 个测试
│   ├── start.bat             # Windows 启动脚本
│   ├── start.ps1             # PowerShell 启动脚本
│   ├── start.sh              # Linux 启动脚本
│   ├── Dockerfile            # Docker 部署
│   └── docker-compose.yml
├── desktop/                   # Tauri 桌面客户端
│   ├── src-tauri/            # Rust 后端
│   │   └── src/
│   │       ├── main.rs       # Tauri 入口
│   │       ├── api.rs        # REST 客户端
│   │       ├── sse.rs        # SSE 客户端
│   │       ├── db.rs         # SQLite 缓存
│   │       ├── commands.rs   # Tauri 命令
│   │       ├── tray.rs       # 系统托盘
│   │       └── ...
│   └── src/                  # TypeScript 前端
│       ├── components/       # 17 个 UI 组件
│       ├── styles/           # CSS 主题 + 动画
│       └── ...
├── android/                   # Kotlin Android App
├── docs/                      # 文档
│   ├── PLAN.md               # 开发计划书 v2.0
│   ├── architecture.md       # 架构图
│   ├── api-spec.md           # API 规格
│   ├── remote-deployment.md  # 远程部署指南
│   └── ...
├── scripts/                   # 部署脚本
└── .github/workflows/        # CI (Server + Desktop + Android)
```

---

## 版本历史

| 版本 | 日期 | 内容 |
|------|------|------|
| v1.0.0 | 2026-05-28 | Server + Android 完整功能 |
| v1.1.0 | 2026-05-28 | Tauri Desktop 客户端 |
| v1.2.0 | 2026-05-28 | E2E 测试修复 + 远程部署支持 |
