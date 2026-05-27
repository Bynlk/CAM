# CAM · Claude Agent Monitor 开发计划书 v1.0

**CAM**（Claude Agent Monitor）是一套「Windows 本地中转服务 + Android 原生 App」解决方案，让重度 Claude Code 用户在离开工位时仍能实时掌握所有 Agent 运行状态。

## 1. 项目总览

CAM（Claude Agent Monitor）是一套「Windows 本地中转服务 + Android 原生 App」解决方案，让重度 Claude Code 用户在离开工位时仍能实时掌握所有 Agent 运行状态。

### 1.1 系统架构图

| 用户 Windows 电脑<br>Claude Code CLI<br>（Agent 1..N） | ─────► | **Node.js 中转服务**<br>Express + SSE + FCM<br>Hook 接入 / 状态管理<br>SQLite 持久化<br>FCM 推送 / 心跳检测 | ─SSE►<br>◄REST─<br>─FCM► | **Android App**<br>仪表板 / 监控视图<br>Room 本地缓存<br>推送通知接收 |
|--------------------------------------------------------|--------|-----------------------------------------------------------------------------------------------------------------|--------------------------|-------------------------------------------------------------------------|

### 1.2 核心技术栈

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

| 阶段 | 内容 | Day 1-2 | Day 3-7 | Day 8-13 | Day 14-18 | Day 19-22 | Commits |
|------|------|---------|---------|----------|-----------|-----------|---------|
| Phase 0 | 地基搭建 | ████ | | | | | #1 ~ #8 |
| Phase 1 | 服务端核心 | | ████████ | | | | #9 ~ #22 |
| Phase 2 | Android 骨架 | | | ████████ | | | #23 ~ #34 |
| Phase 3 | 监控视图 | | | | ████████ | | #35 ~ #44 |
| Phase 4 | 推送+守护 | | | | | ████ | #45 ~ #52 |
| Phase 5 | 打磨发布 | | | | | ████ | #53 ~ #62 |
| **总计** | **6 阶段** | | | | | | **62 commits** |

## 附录：快速参考卡片

### 环境变量一览

| 变量名 | 端 | 说明 |
|--------|----|------|
| CAM_TOKEN | Server | Bearer Token，App 与服务器通信的唯一密钥 |
| CAM_PORT | Server | 监听端口，默认 3000 |
| FIREBASE_SERVICE_ACCOUNT_PATH | Server | FCM 服务账号 JSON 文件路径 |
| AGENT_ID | Claude Code | Agent 编号，通过 Hook 传递给中转服务 |
| AGENT_NAME | Claude Code | Agent 名称，显示在 App 卡片上 |

### 关键命令速查

| 命令 | 说明 |
|------|------|
| node scripts/setup-hooks.js | 写入 Claude Code hooks 配置 |
| node scripts/install-service.js | 安装 Windows 系统服务 |
| pm2 start ecosystem.config.js | PM2 启动（开发阶段替代方案） |
| npm test | 运行全部测试（Jest） |
| ./gradlew assembleRelease | 构建 Release APK |
| git log --oneline --graph | 查看 commit 历史图 |

---

文档结束  ·  CAM v1.0  ·  2026-05-28