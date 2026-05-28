# CAM · Claude Agent Monitor 开发计划书 v2.0

**CAM**（Claude Agent Monitor）是一套多端监控方案，让重度 Claude Code 用户实时掌握所有 Agent 运行状态。支持两种部署模式：**局域网直连**（零延迟）和**远程服务器中转**（出门在外也能看）。

## 1. 项目总览

### 1.1 部署模式

CAM 支持两种部署模式，server 代码统一，通过环境变量切换：

| 模式 | 适用场景 | Server 位置 | 客户端连接方式 |
|------|----------|-------------|----------------|
| **局域网模式** | 在家/办公室，同一 WiFi | 本机 Windows（localhost:3000） | 局域网 IP（192.168.x.x） |
| **远程中转模式** | 出门在外，跨网络 | 云服务器（公网 IP / 域名） | 公网 HTTPS（cam.yourdomain.com） |

#### 模式 A：局域网直连（默认）

```
┌─────────────────┐      ┌──────────────────────────┐      ┌─────────────────┐
│  Claude Code    │      │  Node.js 中转服务         │      │  Android / 桌面  │
│  CLI Agents     │─────▶│  localhost:3000           │─────▶│  局域网 IP 连接   │
│  (Hook Events)  │ HTTP │  SQLite + SSE + FCM      │ SSE  │  实时监控        │
└─────────────────┘      └──────────────────────────┘      └─────────────────┘
        同一台 Windows 电脑              同一局域网 WiFi
```

#### 模式 B：远程服务器中转

```
┌─────────────────┐      ┌──────────────────────────┐      ┌─────────────────┐
│  Claude Code    │      │  云服务器（公网）          │      │  Android / 桌面  │
│  CLI Agents     │─────▶│  cam.yourdomain.com      │─────▶│  任意网络连接     │
│  (Hook Events)  │ HTTPS│  Nginx + Node.js + SSL   │ SSE  │  出门在外也能看   │
└─────────────────┘      └──────────────────────────┘      └─────────────────┘
    用户 Windows 电脑              公网服务器                  手机 / 笔记本
```

**远程模式额外要求**：
- 云服务器部署 Node.js 服务（Ubuntu/Debian 推荐）
- Nginx 反向代理 + Let's Encrypt SSL 证书
- Claude Code hooks 指向公网地址（`https://cam.yourdomain.com/api/hook`）
- CAM_TOKEN 必须设置（公网暴露时的安全底线）
- 建议加 IP 白名单或 Basic Auth 额外防护

#### 模式切换

通过环境变量控制，server 代码无需改动：

| 变量 | 局域网模式 | 远程模式 |
|------|-----------|---------|
| CAM_PORT | 3000 | 3000 |
| CAM_TOKEN | 可选（局域网信任） | **必须设置** |
| CAM_BIND | 127.0.0.1（仅本机） | 0.0.0.0（监听所有网卡） |
| CAM_SSL | 不需要 | 由 Nginx 处理 |
| CAM_CORS | * | 指定客户端域名 |

### 1.2 系统架构图（v1 原始）

| 用户 Windows 电脑<br>Claude Code CLI<br>（Agent 1..N） | ─────► | **Node.js 中转服务**<br>Express + SSE + FCM<br>Hook 接入 / 状态管理<br>SQLite 持久化<br>FCM 推送 / 心跳检测 | ─SSE►<br>◄REST─<br>─FCM► | **Android App**<br>仪表板 / 监控视图<br>Room 本地缓存<br>推送通知接收 |
|--------------------------------------------------------|--------|-----------------------------------------------------------------------------------------------------------------|--------------------------|-------------------------------------------------------------------------|

### 1.3 客户端矩阵

| 客户端 | 技术 | 状态 | 说明 |
|--------|------|------|------|
| Android App | Kotlin + Jetpack Compose | ✅ v1.0 完成 | 手机端实时监控 |
| Desktop App | Tauri v2 (Rust + TypeScript) | 📋 计划中 | Windows 桌面端实时监控 |

### 1.4 核心技术栈

| 模块 | 技术 | 说明 |
|------|------|------|
| 中转服务 | Node.js 18 LTS + Express | Claude Code Hook 接入，SSE 广播，FCM 推送 |
| 服务数据库 | SQLite + better-sqlite3 | Agent 状态、消息持久化，支持分页查询 |
| 推送服务 | Firebase Admin SDK | FCM 后台通知，完成/错误事件触发 |
| Windows 守护 | node-windows / PM2 | 系统服务自启动，开机无感运行 |
| Android App | Kotlin + Jetpack Compose | 原生 UI，MVVM + Repository 架构 |
| 本地数据库 | Room (SQLite) | Agent 列表、消息缓存，支持离线浏览 |
| SSE 客户端 | OkHttp EventSource | 长连接，指数退避重连 |
| 依赖注入 | Hilt | 简化 ViewModel / Repository 注入 |
| 构建工具 | Gradle (Kotlin DSL) | 版本目录（libs.versions.toml）统一管理依赖 |

## 2. Git 工程规范（必读）

所有开发工作必须遵循以下 Git 纪律，确保每一步有迹可循。

### 2.1 仓库结构

| 路径 | 说明 |
|------|------|
| /server | Node.js 中转服务（Windows 侧） |
| /android | Android App（Kotlin + Compose） |
| /docs | 规格书、API 文档、架构图 |
| /scripts | 安装脚本、CI 辅助脚本 |
| /.github/workflows | CI 配置（Lint、Test、Build） |

### 2.2 分支策略

| 分支 | 用途 |
|------|------|
| main | 永远可运行的稳定代码，每 Phase 结束合并一次 |
| develop | 日常开发集成分支 |
| phase/N-xxx | 每个 Phase 独立开发分支，例如 phase/1-server-foundation |
| fix/xxx | 紧急修复，从 main 拉出 |

### 2.3 Commit 消息规范（Conventional Commits）

格式：`<type>(<scope>): <subject>`  ← 必须严格遵守

| type | 含义 | 示例 |
|------|------|------|
| feat | 新功能 | feat(server): add SSE broadcast endpoint |
| fix | Bug 修复 | fix(android): resolve SSE disconnect on screen lock |
| chore | 工程配置 | chore(android): setup Hilt and Room dependencies |
| refactor | 重构 | refactor(server): extract agent-manager module |
| test | 测试 | test(server): add unit tests for agent state machine |
| docs | 文档 | docs: update API specification v2 |
| style | UI 样式 | style(android): implement StatusDot breathing animation |
| perf | 性能 | perf(android): optimize LazyColumn message rendering |

### 2.4 Claude Code 协作规范

每次向 Claude Code 下达任务时，使用以下固定前缀格式：

> **【Phase N · Task M】任务简述**
> `完成后执行：git add . && git commit -m 'feat(scope): 描述'`
> 验收标准：（列明具体可测试的完成条件）

## 3. Phase 0 · 地基搭建

| 预计时长 | 目标 | 产出物 | 完成标志 |
|----------|------|--------|----------|
| 1-2 天 | 两端项目骨架 + CI 跑通 | 空壳可构建项目 | 两端 CI 绿灯，初始 commit 入库 |

### 3.1 任务清单与 Commit 计划

| # | type | scope | commit message | 涉及文件 |
|---|------|-------|----------------|----------|
| **Phase 0** | **仓库与工程化地基** |
| 1 | chore | root | init monorepo with .gitignore, README, LICENSE | .gitignore, README.md |
| 2 | chore | server | init Node.js project with package.json and eslint | server/package.json, .eslintrc |
| 3 | chore | server | add Express skeleton with health-check endpoint | server/src/app.js, server/src/routes/health.js |
| 4 | chore | android | init Android project with Kotlin DSL and version catalog | android/build.gradle.kts, libs.versions.toml |
| 5 | chore | android | add Hilt, Room, OkHttp, Compose dependencies | libs.versions.toml, app/build.gradle.kts |
| 6 | chore | ci | add GitHub Actions workflow for server lint and test | .github/workflows/server-ci.yml |
| 7 | chore | ci | add GitHub Actions workflow for android build check | .github/workflows/android-ci.yml |
| 8 | docs | root | add architecture diagram and API spec draft | docs/architecture.md, docs/api-spec.md |

### 3.2 验收标准

- ✅ `git log --oneline` 显示 8 条完整 commit
- ✅ `node server/src/app.js` 启动后 GET /health 返回 200
- ✅ Android Studio 能成功 Gradle Sync，无报错
- ✅ GitHub Actions CI 两条流水线均绿灯

## 4. Phase 1 · 服务端核心

| 预计时长 | 目标 | 产出物 | 完成标志 |
|----------|------|--------|----------|
| 3-5 天 | 中转服务可独立运行，Hook 接入 Claude Code | 完整服务端 + SQLite | curl 测试全部接口通过 |

### 4.1 任务清单与 Commit 计划

| # | type | scope | commit message | 涉及文件 |
|---|------|-------|----------------|----------|
| **Phase 1** | **服务端核心功能** |
| 9 | feat | server | add SQLite schema for agents and messages tables | server/src/db/schema.js |
| 10 | feat | server | implement agent-manager with CRUD and state machine | server/src/agent-manager.js |
| 11 | feat | server | add POST /api/agents/register endpoint | server/src/routes/agents.js |
| 12 | feat | server | add GET /api/agents list endpoint with pagination | server/src/routes/agents.js |
| 13 | feat | server | add GET /api/agents/:id/messages with cursor pagination | server/src/routes/messages.js |
| 14 | feat | server | implement SSE server with per-agent subscription filter | server/src/sse-server.js |
| 15 | feat | server | add heartbeat mechanism with 30s timeout detection | server/src/agent-manager.js |
| 16 | feat | server | implement Claude Code hook parser for stream-json | server/src/hook-parser.js |
| 17 | feat | server | add hooks config generator for ~/.claude/settings.json | server/scripts/setup-hooks.js |
| 18 | feat | server | implement message truncation strategy (32KB limit) | server/src/utils/truncate.js |
| 19 | feat | server | add Bearer token auth middleware | server/src/middleware/auth.js |
| 20 | test | server | add unit tests for agent state machine transitions | server/tests/agent-manager.test.js |
| 21 | test | server | add integration tests for SSE broadcast | server/tests/sse.test.js |
| 22 | chore | server | add PM2 ecosystem config for Windows autostart | server/ecosystem.config.js, docs/windows-setup.md |

### 4.2 关键设计说明

#### Agent 状态机

| 状态 | 颜色语义 | 可转移至 | 触发条件 |
|------|----------|----------|----------|
| IDLE | 绿色常亮 | RUNNING | 收到首个 thinking_start 或 text_start |
| RUNNING | 黄色呼吸 | RETRYING/COMPLETED/ERROR | 正常执行中 |
| RETRYING | 黄色快闪 | RUNNING/ERROR | 检测到 retry 关键字 |
| COMPLETED | 绿色闪烁 | IDLE | 收到 complete 事件 |
| ERROR | 红色常亮 | — | error 事件 / 心跳超时 30s |

#### Hook 接入方式（优于 stdout 解析）

Claude Code 原生支持在 ~/.claude/settings.json 中配置 hooks，在生命周期节点触发外部脚本，比 stdout 解析更稳定：

| Hook 事件 | 触发时机 | 对应 SSE 事件 |
|-----------|----------|----------------|
| PreToolUse | 工具调用前 | tool_use |
| PostToolUse | 工具调用后 | tool_result |
| Stop | Agent 正常结束 | complete |
| SubagentStop | 子 Agent 结束 | status(COMPLETED) |

### 4.3 验收标准

- ✅ curl -H 'Authorization: Bearer <token>' POST /api/agents/register 返回 201
- ✅ curl GET /api/stream 建立 SSE 连接，收到 ping 事件
- ✅ 模拟 Hook 调用后，SSE 推送正确事件，SQLite 写入对应记录
- ✅ 心跳超时 30s 后 Agent 状态自动变为 ERROR
- ✅ npm test 全部通过

## 5. Phase 2 · Android 骨架与仪表板

| 预计时长 | 目标 | 产出物 | 完成标志 |
|----------|------|--------|----------|
| 4-6 天 | Android 可安装 + 仪表板真实数据展示 | 可安装 APK，仪表板功能 | 真机看到 Agent 卡片 + 状态动效 |

### 5.1 包结构

| 包路径 | 职责 |
|--------|------|
| di/ | Hilt Module：NetworkModule, DatabaseModule, RepositoryModule |
| data/local/ | Room Database, AgentDao, MessageDao, 实体类 |
| data/remote/ | ApiService (Retrofit), SseClient (OkHttp EventSource) |
| data/repository/ | AgentRepository, MessageRepository（接口 + 实现） |
| domain/model/ | Agent, Message 领域模型（纯 Kotlin data class） |
| ui/dashboard/ | DashboardScreen.kt, DashboardViewModel.kt |
| ui/monitor/ | MonitorScreen.kt, MonitorViewModel.kt |
| ui/components/ | AgentCard, StatusDot, MessageBubble, ThinkingBlock, CustomSpinner |
| ui/theme/ | Color.kt, Type.kt, Theme.kt, Animation.kt |
| service/ | CamFcmService.kt（FCM 消息接收） |
| MainActivity.kt | NavHost 配置，深色/浅色主题切换入口 |

### 5.2 Commit 计划

| # | type | scope | commit message | 涉及文件 |
|---|------|-------|----------------|----------|
| **Phase 2** | **Android 骨架与仪表板** |
| 23 | chore | android | setup MVVM package structure and base classes | domain/model/, data/repository/ |
| 24 | chore | android | configure Room database with Agent and Message entities | data/local/ |
| 25 | chore | android | configure Retrofit and OkHttp with auth interceptor | data/remote/ApiService.kt |
| 26 | feat | android | implement SseClient with exponential backoff reconnect | data/remote/SseClient.kt |
| 27 | feat | android | implement AgentRepository with Room and remote sync | data/repository/ |
| 28 | feat | android | implement DashboardViewModel with agent list state | ui/dashboard/DashboardViewModel.kt |
| 29 | style | android | implement AgentCard UI component with status dot | ui/components/AgentCard.kt |
| 30 | style | android | implement StatusDot with breathing and flash animations | ui/components/StatusDot.kt |
| 31 | feat | android | wire DashboardScreen to real ViewModel data | ui/dashboard/DashboardScreen.kt |
| 32 | style | android | implement dark/light theme with dynamic color support | ui/theme/ |
| 33 | feat | android | add ForegroundService for SSE keep-alive on screen lock | service/SseConnectionService.kt |
| 34 | chore | android | add Settings screen with server URL and token config | ui/settings/ |

### 5.3 Android 后台保活方案（关键）

Android Doze 模式会在锁屏后杀死普通网络连接，必须使用 ForegroundService 维持 SSE 长连接：

| 措施 | 实现方式 |
|------|----------|
| ForegroundService | 启动后在通知栏显示「监控中…」静默通知，持有 WakeLock |
| SSE 重连策略 | 断线后指数退避：1s→2s→4s→8s→最大 30s，重连后补齐断线消息 |
| 消息补齐 | 重连时携带 ?after=<lastTimestamp> 参数拉取差量消息 |
| Network Callback | 监听网络变化（WiFi↔移动数据切换），立即触发重连 |

### 5.4 验收标准

- ✅ 真机安装 APK，仪表板显示已注册的 Agent 卡片（真实数据）
- ✅ Agent 状态变化时，卡片颜色和动效实时更新
- ✅ 锁屏 5 分钟后，SSE 连接未断开或能自动重连
- ✅ 深色 / 浅色主题跟随系统

## 6. Phase 3 · 全屏监控视图

| 预计时长 | 目标 | 产出物 | 完成标志 |
|----------|------|--------|----------|
| 4-5 天 | 完整消息流视图 + Thinking 动画 + 工具调用 | 监控视图可用 | 流式消息正确渲染，Thinking 动画流畅 |

### 6.1 Commit 计划

| # | type | scope | commit message | 涉及文件 |
|---|------|-------|----------------|----------|
| **Phase 3** | **全屏监控视图** |
| 35 | feat | android | implement MonitorViewModel with message stream state | ui/monitor/MonitorViewModel.kt |
| 36 | style | android | implement MessageBubble component for text messages | ui/components/MessageBubble.kt |
| 37 | style | android | implement ThinkingBlock with collapse and Claude spinner | ui/components/ThinkingBlock.kt |
| 38 | style | android | implement CustomSpinner with gradient arc Canvas drawing | ui/components/CustomSpinner.kt |
| 39 | style | android | implement ToolCallCard and ToolResultCard components | ui/components/ToolCards.kt |
| 40 | feat | android | implement MessageList LazyColumn with auto-scroll | ui/monitor/MonitorScreen.kt |
| 41 | feat | android | implement collapsible sidebar with agent switcher | ui/components/AgentSidebar.kt |
| 42 | feat | android | load Room history then subscribe SSE on screen enter | ui/monitor/MonitorViewModel.kt |
| 43 | feat | android | implement large message truncation in UI (32KB limit) | ui/components/MessageBubble.kt |
| 44 | perf | android | add message list pagination for 500+ messages | ui/monitor/MonitorScreen.kt |

### 6.2 消息渲染规则

| 消息类型 | UI 组件 | 渲染规则 |
|----------|---------|----------|
| text_delta | MessageBubble | 流式追加字符，气泡背景，左侧头像 |
| thinking_start/delta/end | ThinkingBlock | start→显示旋转动画，delta→追加内容，end→停止动画显示「✅ 思考完成」 |
| tool_use | ToolCallCard | 蓝色边框卡片，工具名 + JSON 参数格式化，默认折叠 |
| tool_result | ToolResultCard | 绿色边框卡片，返回内容，超 500 字符折叠 |
| error | ErrorBubble | 红色背景气泡，错误信息全文显示 |

### 6.3 验收标准

- ✅ 点击仪表板卡片进入监控视图，历史消息正确加载
- ✅ 收到 thinking_start 时显示旋转动画，thinking_end 后动画停止
- ✅ tool_use 卡片默认折叠，点击展开 JSON 参数
- ✅ 滚动到底部时新消息自动追加，不强制滚回底部（用户滑动查看历史时除外）
- ✅ 侧边栏可切换不同 Agent，状态点实时更新

## 7. Phase 4 · 推送通知与 Windows 守护

| 预计时长 | 目标 | 产出物 | 完成标志 |
|----------|------|--------|----------|
| 2-3 天 | FCM 推送 + Windows 开机自启 | 完整通知链路 | 后台收到推送，点击跳转正确 |

### 7.1 Commit 计划

| # | type | scope | commit message | 涉及文件 |
|---|------|-------|----------------|----------|
| **Phase 4** | **FCM 推送与 Windows 守护** |
| 45 | feat | server | integrate Firebase Admin SDK for FCM push | server/src/fcm-service.js |
| 46 | feat | server | add POST /api/devices/register for FCM token storage | server/src/routes/devices.js |
| 47 | feat | server | trigger FCM on complete and error events with summary | server/src/agent-manager.js |
| 48 | feat | android | implement FCM token registration on app launch | service/CamFcmService.kt |
| 49 | feat | android | handle FCM foreground and background notification | service/CamFcmService.kt |
| 50 | feat | android | add deep link from notification to agent monitor screen | MainActivity.kt |
| 51 | chore | server | add node-windows service installer script | server/scripts/install-service.js |
| 52 | docs | server | add Windows setup guide for service installation | docs/windows-setup.md |

### 7.2 通知内容规范

| 通知类型 | 标题格式 | 正文格式 |
|----------|----------|----------|
| 任务完成 | [编号]号 [名称] 已完成！ | 最后一条 Assistant 消息，截取 40 中文字符 |
| 发生错误 | [编号]号 [名称] 出现错误 | error.message 前 40 字符 |
| 连接丢失 | [编号]号 [名称] 失联 | 「心跳超时，已超过 30 秒无响应」 |

### 7.3 验收标准

- ✅ App 后台时，Agent 完成任务后手机收到推送通知
- ✅ 点击通知跳转到对应 Agent 的监控视图
- ✅ Windows 重启后，中转服务自动作为系统服务启动
- ✅ 服务日志写入 server/logs/cam.log

## 8. Phase 5 · 打磨、测试与发布

| 预计时长 | 目标 | 产出物 | 完成标志 |
|----------|------|--------|----------|
| 3-4 天 | 多 Agent 并发压测 + 异常处理 + Release APK | 可分发的正式版本 | v1.0 tag 打出，CHANGELOG 生成 |

### 8.1 Commit 计划

| # | type | scope | commit message | 涉及文件 |
|---|------|-------|----------------|----------|
| **Phase 5** | **打磨、测试与发布** |
| 53 | test | server | add stress test for 5 concurrent agents 30min run | server/tests/stress.test.js |
| 54 | fix | server | fix message ordering race condition under high load | server/src/sse-server.js |
| 55 | fix | android | fix SSE reconnect loop when auth token is invalid | data/remote/SseClient.kt |
| 56 | perf | android | optimize Room query with index on agentId+timestamp | data/local/MessageDao.kt |
| 57 | style | android | polish agent card transition animations | ui/components/AgentCard.kt |
| 58 | feat | android | implement token usage display in monitor header | ui/monitor/MonitorScreen.kt |
| 59 | feat | android | add mDNS auto-discovery for server on local network | data/remote/MdnsDiscovery.kt |
| 60 | chore | android | configure release signing and ProGuard rules | android/app/build.gradle.kts |
| 61 | chore | root | generate CHANGELOG.md from conventional commits | CHANGELOG.md |
| 62 | chore | root | tag v1.0.0 release with signed APK artifact | —（git tag v1.0.0） |

### 8.2 压测场景

| 场景 | 参数 | 通过标准 |
|------|------|----------|
| 多 Agent 并发 | 5 Agent 同时运行 30 分钟 | 无消息乱序，无内存泄漏 |
| 网络切换 | WiFi → 移动数据来回切换 10 次 | 每次 3s 内自动重连 |
| 大消息 | 工具返回 100KB 内容 | 不崩溃，UI 正确截断显示 |
| 长时间运行 | 单 Agent 持续 2 小时 | Room 消息数 > 1000 条时滚动流畅 |

## 9. Claude Code 提示词模板库

复制以下模板，直接粘贴给 Claude Code 使用。根据阶段替换 [Phase N · Task M] 部分。

### 9.1 Phase 0 启动提示词

> **【Phase 0 · Task 1-8】CAM 项目地基搭建**
>
> 按以下顺序依次执行，每完成一步立即 commit：
> 1. 在当前目录初始化 monorepo，创建 /server /android /docs /scripts 目录结构
> 2. server/ 下初始化 Node.js 18 项目（package.json + eslint + .gitignore）
> 3. server/src/app.js 创建最小 Express 应用，GET /health 返回 {status: 'ok'}
> 4. android/ 下创建 Android 项目骨架，Kotlin DSL，配置 libs.versions.toml
> 5. 在 libs.versions.toml 中添加：Hilt 2.51, Room 2.6, OkHttp 4.12, Compose BOM 2024.06
> 6. 创建 .github/workflows/server-ci.yml（eslint + jest）
> 7. 创建 .github/workflows/android-ci.yml（assembleDebug）
> 8. docs/api-spec.md 初稿（复制规格书第 6 节内容）
>
> 每步 commit 格式（严格遵守）：
> `git commit -m 'chore(root): init monorepo structure'`
> `git commit -m 'chore(server): add Express skeleton with health endpoint'`
> `git commit -m 'chore(android): init project with Kotlin DSL and version catalog'`
> …以此类推

### 9.2 Phase 1 服务端提示词

> **【Phase 1 · Task 9-22】Node.js 中转服务核心**
>
> 在 server/ 目录下实现以下功能，每完成一个独立模块立即 commit：
> 技术约束：Node.js 18, Express 4, better-sqlite3, OkHttp EventSource 兼容格式
>
> **【模块 1】SQLite 数据库**
> server/src/db/schema.js：建表 agents（id, name, status, project_path, last_heartbeat）和 messages（id, agent_id, event_type, content, tool_name, tool_input, timestamp, truncated）
> commit: feat(server): add SQLite schema for agents and messages tables
>
> **【模块 2】Agent 状态机**
> server/src/agent-manager.js：实现 registerAgent, updateStatus, heartbeat, getAgents, getMessages(分页)。状态枚举：IDLE→RUNNING→RETRYING/COMPLETED/ERROR。心跳超时 30s 自动设为 ERROR。
> commit: feat(server): implement agent-manager with CRUD and state machine
>
> **【模块 3】REST API**
> POST /api/agents/register, GET /api/agents, GET /api/agents/:id/messages?before=<ts>&limit=50
> 所有接口需要 Bearer Token 鉴权（从环境变量 CAM_TOKEN 读取）
> commit: feat(server): add agent registration and message history endpoints
>
> **【模块 4】SSE 服务**
> GET /api/stream?agentId=<id>（可选 agentId 筛选），维护客户端列表，每 15s 发送 comment ping。
> commit: feat(server): implement SSE server with per-agent subscription filter
>
> **【模块 5】Hook 解析器**
> server/src/hook-parser.js：接收 Claude Code hook 回调（POST /api/hook），解析 event 类型，映射为 SSE 事件，写入 SQLite，广播给所有连接的 SSE 客户端。
> server/scripts/setup-hooks.js：自动写入 ~/.claude/settings.json 的 hooks 配置。
> commit: feat(server): implement Claude Code hook parser and setup script

### 9.3 通用复查提示词

> **【Code Review】Phase N 完成后检查清单**
>
> 请检查以下内容并逐条报告：
> 1. git log --oneline 是否每个功能点都有独立 commit，格式是否符合 Conventional Commits
> 2. 是否有未处理的 TODO / FIXME 注释
> 3. 所有网络请求是否有错误处理和超时配置
> 4. SQLite 查询是否有 SQL 注入风险（使用参数化查询）
> 5. Android ForegroundService 是否正确在 AndroidManifest.xml 中声明
> 6. 敏感配置（FCM Key, CAM_TOKEN）是否通过环境变量而非硬编码传入
> 7. 是否有内存泄漏风险（ViewModel 中的 Flow 是否正确取消订阅）
> 对发现的问题，直接修复并追加 commit，格式：fix(scope): 描述

## 10. 总进度概览

| 阶段 | 内容 | Commits | 状态 |
|------|------|---------|------|
| Phase 0 | 地基搭建 | #1 ~ #8 | ✅ 完成 |
| Phase 1 | 服务端核心 | #9 ~ #22 | ✅ 完成 |
| Phase 2 | Android 骨架 | #23 ~ #34 | ✅ 完成 |
| Phase 3 | 监控视图 | #35 ~ #44 | ✅ 完成 |
| Phase 4 | 推送+守护 | #45 ~ #52 | ✅ 完成 |
| Phase 5 | 打磨发布 | #53 ~ #62 | ✅ 完成 |
| **Phase 6** | **Tauri 桌面客户端** | **#63 ~ #128** | 📋 计划中 |
| **Phase 7** | **远程服务器部署** | **#129 ~ #134** | 📋 计划中 |
| **总计** | **8 阶段** | | **134 commits** |

---

## 11. Phase 6 · Tauri 桌面客户端

| 预计时长 | 目标 | 产出物 | 完成标志 |
|----------|------|--------|----------|
| 10-14 天 | 生产级 Windows 桌面客户端，功能、质量、体验全面对齐 Android | Tauri 安装包 + 完整测试 | 全部验收标准通过 |

### 11.1 技术栈

| 层 | 技术 | 说明 |
|----|------|------|
| 框架 | Tauri v2 | Windows 原生 WebView2，包体 ~5MB |
| 后端 | Rust (tokio + reqwest + rusqlite) | SSE 客户端、REST API、本地缓存、日志 |
| 前端 | TypeScript + Vite + 原生 CSS | 轻量无框架，Tauri invoke/listen 通信 |
| 样式 | CSS Variables + 深色/浅色主题 | 与 Android 端视觉统一 |
| 日志 | Rust: tracing + tracing-subscriber | 结构化日志，文件 + 控制台双输出 |
| 错误处理 | thiserror (Rust) + 统一 Result 类型 | 全链路错误传播，不允许 unwrap |
| 状态管理 | Tauri State + Arc<Mutex<>> | 线程安全的全局状态 |

### 11.2 目录结构

```
/desktop
├── src-tauri/                    # Rust 后端
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   ├── build.rs
│   ├── icons/
│   └── src/
│       ├── main.rs              # Tauri 入口 + 全局状态初始化
│       ├── lib.rs               # 模块导出
│       ├── error.rs             # 统一错误类型 (thiserror)
│       ├── models.rs            # 数据模型 (Agent, Message, AgentStatus, SseEvent)
│       ├── db.rs                # SQLite CRUD (rusqlite)
│       ├── api.rs               # REST API 客户端 (reqwest)
│       ├── sse.rs               # SSE 客户端 (tokio + reqwest streaming)
│       ├── commands.rs          # Tauri invoke 命令暴露给前端
│       ├── state.rs             # AppState 定义 + 初始化
│       ├── settings.rs          # 设置持久化 (~/.cam-desktop/settings.json)
│       ├── discovery.rs         # mDNS 自动发现 (mdns-sd)
│       └── tray.rs              # 系统托盘逻辑
├── src/                          # TypeScript 前端
│   ├── main.ts                  # 应用入口 + 路由初始化
│   ├── api.ts                   # Tauri invoke 封装层
│   ├── events.ts                # Tauri listen 事件订阅
│   ├── router.ts                # 简易 SPA 路由 (hash-based)
│   ├── utils.ts                 # 工具函数 (时间格式化、截断、sanitize)
│   ├── types.ts                 # TypeScript 类型定义
│   ├── styles/
│   │   ├── global.css           # 全局 reset + 基础样式
│   │   ├── theme.css            # 深色/浅色主题 CSS 变量
│   │   ├── variables.css        # 间距、圆角、动画时长等设计 token
│   │   ├── dashboard.css        # 仪表板布局
│   │   ├── monitor.css          # 监控视图布局
│   │   ├── settings.css         # 设置页布局
│   │   └── animations.css       # 所有 @keyframes 动画集中管理
│   └── components/
│       ├── app.ts               # 根组件 (路由容器 + 全局事件监听)
│       ├── header.ts            # 顶部栏 (标题 + 连接状态 + 设置入口)
│       ├── dashboard.ts         # Agent 卡片网格
│       ├── agent-card.ts        # 单个 Agent 卡片 (状态点 + 信息 + 动画)
│       ├── monitor.ts           # 全屏消息流视图
│       ├── sidebar.ts           # Agent 切换侧边栏 (可折叠)
│       ├── message-list.ts      # 消息列表容器 (自动滚动 + 分页加载)
│       ├── message-bubble.ts    # 文本消息气泡
│       ├── thinking-block.ts    # Thinking 折叠块 + 旋转动画
│       ├── tool-card.ts         # ToolUse/ToolResult 卡片 (折叠/展开)
│       ├── error-bubble.ts      # 错误消息气泡 (红色)
│       ├── status-dot.ts        # 状态指示点 (CSS 动画)
│       ├── connection-banner.ts # 连接状态横幅 (断线/重连提示)
│       ├── loading-skeleton.ts  # 骨架屏加载状态
│       ├── empty-state.ts       # 空状态提示组件
│       ├── settings.ts          # 设置页 (server URL + token + 发现)
│       ├── settings-persist.ts  # 设置读写 (invoke 封装)
│       └── toast.ts             # 轻量通知提示 (成功/错误/警告)
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

### 11.3 数据流

```
CAM Server ──SSE──► Rust (sse.rs) ──write──► SQLite (db.rs)
    │                                            │
    └──REST──► Rust (api.rs) ──write──────────────┘
                                                    │
                               Tauri emit() ◄──────┘
                                  │
                           Frontend listen()
                                  │
                              UI 渲染
```

与 Android 的 Room + Flow 模式完全对等：SSE 事件写入本地 SQLite，前端通过 listen() 接收推送。

### 11.4 工程化质量要求

| 维度 | 要求 |
|------|------|
| 错误处理 | Rust 所有函数返回 `Result<T, CamError>`，前端统一 try/catch + toast 提示 |
| 日志 | Rust 用 tracing，INFO 级别输出连接/断线/重连/错误事件，DEBUG 级别输出每条 SSE 消息 |
| 状态管理 | AppState 集中管理，Arc<Mutex<Option<T>>> 保证线程安全 |
| 类型安全 | Rust 和 TypeScript 模型字段完全对齐，serde rename_all = "camelCase" |
| 离线优先 | 启动时先从 SQLite 加载，再尝试连接 server，断线不丢失历史数据 |
| 内存控制 | 消息列表最多保留 2000 条在内存中，超出部分仅在 SQLite |
| 窗口状态 | 记忆窗口位置和大小，下次启动恢复 |

### 11.5 Commit 计划

| # | type | scope | commit message | 涉及文件 |
|---|------|-------|----------------|----------|
| **Phase 6a · 项目骨架（4 commits）** |
| 63 | chore | desktop | init Tauri v2 project with TypeScript and Vite | desktop/* |
| 64 | chore | desktop | add Rust dependencies and configure Cargo.toml | src-tauri/Cargo.toml |
| 65 | chore | desktop | configure Tauri window, icons, and app metadata | src-tauri/tauri.conf.json |
| 66 | chore | desktop | setup frontend build toolchain (Vite, TS, ESLint) | package.json, tsconfig.json, vite.config.ts |
| **Phase 6b · Rust 基础层（8 commits）** |
| 67 | feat | desktop | implement unified error type with thiserror | src-tauri/src/error.rs |
| 68 | feat | desktop | implement data models (Agent, Message, AgentStatus, SseEvent) | src-tauri/src/models.rs |
| 69 | feat | desktop | implement AppState with thread-safe initialization | src-tauri/src/state.rs |
| 70 | feat | desktop | implement settings persistence to JSON file | src-tauri/src/settings.rs |
| 71 | feat | desktop | add SQLite schema and CRUD operations | src-tauri/src/db.rs |
| 72 | feat | desktop | implement REST API client with Bearer auth and timeout | src-tauri/src/api.rs |
| 73 | feat | desktop | implement SSE client with exponential backoff reconnect | src-tauri/src/sse.rs |
| 74 | feat | desktop | implement mDNS discovery for _cam._tcp services | src-tauri/src/discovery.rs |
| **Phase 6c · Tauri 桥接层（5 commits）** |
| 75 | feat | desktop | implement Tauri commands (agents, messages, connect, settings) | src-tauri/src/commands.rs |
| 76 | feat | desktop | wire SSE events to SQLite cache and frontend emit | src-tauri/src/commands.rs |
| 77 | feat | desktop | implement system tray with show/hide/quit menu | src-tauri/src/tray.rs |
| 78 | feat | desktop | add structured logging with tracing to file and console | src-tauri/src/main.rs |
| 79 | feat | desktop | implement window state persistence (position, size) | src-tauri/src/main.rs |
| **Phase 6d · 前端基础层（8 commits）** |
| 80 | style | desktop | implement CSS design tokens and theme variables | src/styles/variables.css, theme.css |
| 81 | style | desktop | implement global reset and base styles | src/styles/global.css |
| 82 | style | desktop | implement all animation keyframes | src/styles/animations.css |
| 83 | feat | desktop | implement SPA router with hash-based navigation | src/router.ts |
| 84 | feat | desktop | implement Tauri invoke wrapper with error handling | src/api.ts |
| 85 | feat | desktop | implement Tauri event subscription manager | src/events.ts |
| 86 | feat | desktop | implement TypeScript type definitions matching Rust models | src/types.ts |
| 87 | feat | desktop | implement utility functions (time format, truncate, sanitize) | src/utils.ts |
| **Phase 6e · 共享 UI 组件（9 commits）** |
| 88 | style | desktop | implement StatusDot with state-based CSS animations | src/components/status-dot.ts |
| 89 | style | desktop | implement ConnectionBanner for offline/reconnecting states | src/components/connection-banner.ts |
| 90 | style | desktop | implement LoadingSkeleton with shimmer animation | src/components/loading-skeleton.ts |
| 91 | style | desktop | implement EmptyState component with icon and message | src/components/empty-state.ts |
| 92 | style | desktop | implement Toast notification system (success/error/warning) | src/components/toast.ts |
| 93 | feat | desktop | implement Header with connection indicator and nav | src/components/header.ts |
| 94 | feat | desktop | implement App root component with router and global events | src/components/app.ts |
| 95 | feat | desktop | implement MessageBubble for text and complete events | src/components/message-bubble.ts |
| 96 | style | desktop | implement ThinkingBlock with collapse and spinner animation | src/components/thinking-block.ts |
| **Phase 6f · 仪表板视图（5 commits）** |
| 97 | style | desktop | implement AgentCard with status dot and hover effects | src/components/agent-card.ts |
| 98 | style | desktop | implement dashboard grid layout and responsive breakpoints | src/styles/dashboard.css |
| 99 | feat | desktop | implement Dashboard with agent grid and real-time updates | src/components/dashboard.ts |
| 100 | feat | desktop | implement dashboard loading and empty states | src/components/dashboard.ts |
| 101 | feat | desktop | implement agent card click navigation to monitor view | src/components/dashboard.ts |
| **Phase 6g · 监控视图（10 commits）** |
| 102 | style | desktop | implement monitor layout (sidebar + message area) | src/styles/monitor.css |
| 103 | style | desktop | implement ToolCallCard and ToolResultCard components | src/components/tool-card.ts |
| 104 | style | desktop | implement ErrorBubble component with red styling | src/components/error-bubble.ts |
| 105 | feat | desktop | implement MessageList with virtual scrolling and pagination | src/components/message-list.ts |
| 106 | feat | desktop | implement Sidebar with agent list and collapse toggle | src/components/sidebar.ts |
| 107 | feat | desktop | implement Monitor view wiring all message components | src/components/monitor.ts |
| 108 | feat | desktop | implement auto-scroll with manual override detection | src/components/message-list.ts |
| 109 | feat | desktop | implement message type routing (text/thinking/tool/error) | src/components/message-list.ts |
| 110 | feat | desktop | implement message pagination (load older on scroll-top) | src/components/message-list.ts |
| 111 | perf | desktop | optimize message rendering with requestAnimationFrame batching | src/components/message-list.ts |
| **Phase 6h · 设置与系统集成（6 commits）** |
| 112 | feat | desktop | implement Settings page (server URL, token, discovery) | src/components/settings.ts, src/styles/settings.css |
| 113 | feat | desktop | implement settings read/write with Tauri invoke | src/components/settings-persist.ts |
| 114 | feat | desktop | implement mDNS auto-discover and auto-connect on launch | src/main.ts |
| 115 | feat | desktop | implement first-run onboarding flow (no settings → setup wizard) | src/components/app.ts |
| 116 | feat | desktop | implement keyboard shortcuts (Ctrl+1 dashboard, Ctrl+2 monitor) | src/main.ts |
| 117 | feat | desktop | implement Windows notification on agent complete/error | src-tauri/src/commands.rs |
| **Phase 6i · 测试（5 commits）** |
| 118 | test | desktop | add Rust unit tests for models serialization and validation | src-tauri/src/models.rs |
| 119 | test | desktop | add Rust unit tests for SSE line parser and backoff calc | src-tauri/src/sse.rs |
| 120 | test | desktop | add Rust unit tests for SQLite CRUD with in-memory DB | src-tauri/src/db.rs |
| 121 | test | desktop | add Rust integration tests for API client with wiremock | src-tauri/src/api.rs |
| 122 | test | desktop | add Rust integration tests for settings persistence | src-tauri/src/settings.rs |
| **Phase 6j · 构建与发布（6 commits）** |
| 123 | chore | desktop | configure Tauri release build (icons, signing, installer) | src-tauri/tauri.conf.json |
| 124 | chore | desktop | add GitHub Actions workflow for desktop CI (test + build) | .github/workflows/desktop-ci.yml |
| 125 | chore | desktop | add release workflow for desktop (build on tag push) | .github/workflows/desktop-release.yml |
| 126 | docs | desktop | add desktop section to architecture diagram | docs/architecture.md |
| 127 | chore | root | update README with desktop app documentation | README.md |
| 128 | chore | root | tag v1.1.0 release with desktop app artifact | — |

**总计：66 commits (#63 ~ #128)**

### 11.6 验收标准

**功能验收**：
- ✅ `npm run tauri dev` 启动桌面应用，显示 Dashboard
- ✅ 仪表板实时显示已注册 Agent 的状态卡片（颜色 + 呼吸/闪烁动画）
- ✅ 点击卡片进入 Monitor 视图，消息流正确渲染（text / thinking / tool_use / tool_result / error）
- ✅ Thinking 折叠块默认收起，点击展开，旋转动画正确
- ✅ ToolCall 卡片默认折叠 JSON 参数，点击展开
- ✅ 侧边栏可切换 Agent，消息列表实时更新
- ✅ 自动滚动：新消息追加时自动滚底，用户上滑暂停，回到底恢复
- ✅ 消息超过 2000 条时滚动不卡顿

**连接验收**：
- ✅ SSE 断线后自动重连（指数退避 1s→2s→4s→8s→16s→30s max）
- ✅ 重连期间显示 ConnectionBanner 提示
- ✅ mDNS 自动发现局域网内的 CAM server
- ✅ 首次启动无设置时显示引导流程
- ✅ 设置页可手动输入 server URL 和 token

**系统集成验收**：
- ✅ 深色/浅色主题跟随系统
- ✅ 关闭窗口最小化到系统托盘，不退出
- ✅ 托盘右键菜单：显示/隐藏/退出
- ✅ 窗口位置和大小下次启动恢复
- ✅ Ctrl+1 切换 Dashboard，Ctrl+2 切换 Monitor
- ✅ Agent 完成/错误时 Windows 系统通知

**工程质量验收**：
- ✅ `cd desktop/src-tauri && cargo test` 全部通过
- ✅ `cd desktop/src-tauri && cargo clippy` 无 warning
- ✅ `cd desktop && npm run build` TypeScript 编译无错误
- ✅ `cd desktop && npm run tauri build` 生成 Windows 安装包（< 10MB）
- ✅ Rust 代码无 `unwrap()`（测试除外），全部用 `Result` 传播
- ✅ 日志文件输出到 `~/.cam-desktop/logs/cam-desktop.log`

---

## 12. Phase 7 · 远程服务器部署

| 预计时长 | 目标 | 产出物 | 完成标志 |
|----------|------|--------|----------|
| 2-3 天 | Server 可部署到公网，客户端跨网络连接 | 部署脚本 + 文档 | 手机用 4G 网络连上云服务器的 CAM |

### 12.1 Server 端改造

| # | type | scope | commit message | 涉及文件 |
|---|------|-------|----------------|----------|
| 129 | feat | server | add CAM_BIND env var for configurable listen address | server/src/app.js |
| 130 | feat | server | add CORS origin whitelist from CAM_CORS env var | server/src/app.js |
| 131 | feat | server | add rate limiting middleware for public deployment | server/src/middleware/rate-limit.js |
| 132 | chore | server | add Dockerfile and docker-compose for cloud deployment | server/Dockerfile, docker-compose.yml |
| 133 | docs | server | add remote deployment guide with Nginx and SSL setup | docs/remote-deployment.md |
| 134 | chore | root | add deploy script for cloud server setup | scripts/deploy-remote.sh |

### 12.2 远程部署架构

```
互联网
  │
  ▼
┌─────────────────────────────┐
│  Nginx (443/HTTPS)          │
│  ├── SSL 终止 (Let's Encrypt)│
│  ├── 反向代理 → :3000       │
│  └── 速率限制               │
└──────────┬──────────────────┘
           │
           ▼
┌─────────────────────────────┐
│  Node.js CAM Server         │
│  CAM_BIND=0.0.0.0           │
│  CAM_TOKEN=强密码            │
│  CAM_CORS=cam.yourdomain.com│
│  SQLite + SSE + FCM         │
└─────────────────────────────┘
```

### 12.3 安全要求（公网部署必须）

| 措施 | 说明 |
|------|------|
| CAM_TOKEN | **必须设置**，不低于 32 位随机字符串 |
| HTTPS | Nginx + Let's Encrypt，禁止 HTTP 明文 |
| 速率限制 | 每 IP 每分钟 60 请求，防暴力破解 |
| IP 白名单（可选） | Nginx allow/deny，仅允许家庭/公司 IP |
| 禁用 register | 公网环境禁止 POST /api/agents/register，仅允许已注册 agent |

### 12.4 Claude Code Hook 配置（远程模式）

```json
// ~/.claude/settings.json
{
  "hooks": {
    "PreToolUse": [{
      "type": "command",
      "command": "curl -s -X POST https://cam.yourdomain.com/api/hook -H 'Authorization: Bearer YOUR_TOKEN' -H 'Content-Type: application/json' -d '{\"agentId\":\"AGENT_ID\",\"event\":\"PreToolUse\",\"data\":$CLAUDE_HOOK_DATA}'"
    }],
    "PostToolUse": [{ "...同上..." }],
    "Stop": [{ "...同上..." }]
  }
}
```

### 12.5 验收标准

- ✅ 云服务器部署后，curl https://cam.yourdomain.com/health 返回 200
- ✅ 手机使用 4G 网络（非 WiFi）能连接 SSE 并收到实时事件
- ✅ Claude Code hooks 从本机 POST 到公网 server 成功
- ✅ 无 token 请求返回 401，错误 token 返回 403
- ✅ 速率限制生效，超限返回 429
- ✅ Docker 容器可一键部署

---

## 附录 A：快速参考卡片

### 环境变量一览

| 变量名 | 端 | 说明 |
|--------|----|------|
| CAM_TOKEN | Server | Bearer Token，App 与服务器通信的唯一密钥 |
| CAM_PORT | Server | 监听端口，默认 3000 |
| CAM_BIND | Server | 绑定地址，局域网用 127.0.0.1，远程用 0.0.0.0 |
| CAM_CORS | Server | CORS 允许来源，* 或具体域名 |
| FIREBASE_SERVICE_ACCOUNT_PATH | Server | FCM 服务账号 JSON 文件路径 |
| AGENT_ID | Claude Code | Agent 编号，通过 Hook 传递给中转服务 |
| AGENT_NAME | Claude Code | Agent 名称，显示在 App 卡片上 |

### 关键命令速查

| 命令 | 说明 |
|------|------|
| node scripts/setup-hooks.js | 写入 Claude Code hooks 配置（局域网模式） |
| node scripts/install-service.js | 安装 Windows 系统服务 |
| pm2 start ecosystem.config.js | PM2 启动（开发阶段替代方案） |
| npm test | 运行全部测试（Jest） |
| cd desktop && npm run tauri dev | 启动 Tauri 桌面端开发模式 |
| cd desktop && npm run tauri build | 构建 Tauri 桌面端 Release |
| ./gradlew assembleRelease | 构建 Android Release APK |
| docker-compose up -d | Docker 部署远程服务器 |
| git log --oneline --graph | 查看 commit 历史图 |

---

文档结束  ·  CAM v2.0  ·  2026-05-28