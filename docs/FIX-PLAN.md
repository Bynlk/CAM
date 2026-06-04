# CAM 全量修复计划书

> 生成日期：2026-06-05
> 基于：项目全面代码审查与量化评估报告（总分 57/100）
> 修复顺序：P0 → P1 → P2 → P3，同优先级内按依赖链排序

---

## ⚡ 自动执行启动提示词

> 将以下内容整段复制，粘贴给 Claude Code agent 即可启动自动修复循环。

```
你是一个自动化修复 agent。你的任务是按计划书逐条修复 CAM 项目的全部问题。

## 计划书位置
D:\WINAPPS\Desktop\Project\CAM\docs\FIX-PLAN.md

## 执行规则

### 1. 读取计划书
- 读取 docs/FIX-PLAN.md 的"修复任务总表"
- 按优先级顺序：P0 → P1 → P2 → P3
- 同优先级内按任务 ID 顺序执行（P0-01 → P0-02 → ...）
- 跳过标注"依赖前置"且前置任务未完成的任务，先执行无依赖的

### 2. 单次循环（batch）
每次循环处理 **1~3 个同组件的任务**（例如连续 3 个 Server 任务可在同一 batch）：

a) 执行修复动作（按"修复动作"列的具体指令修改代码）
b) 验证修复：
   - Server：cd server && npm test && npm run lint
   - Desktop TS：cd desktop && npx tsc --noEmit
   - Desktop Rust：cd desktop/src-tauri && cargo test && cargo clippy -- -D warnings
   - Android：跳过（本地无 Android SDK），仅做代码审查确认
c) 如果验证通过：
   - git add -A
   - git commit -m "<type>(<scope>): <任务ID> <简短描述>"
     - type = fix / feat / docs / refactor / chore（根据任务性质选择）
     - scope = server / desktop / android / docs
     - 例如：`fix(server): P0-01 remove token from unauthenticated config endpoint`
   - git push
   - 等待 CI 通过（用 `gh run list --limit 1` 检查状态，每 30s 轮询一次）
   - CI 通过 → 继续下一个 batch
   - CI 失败 → 读取 CI 日志，修复失败原因，重新 commit + push，直到通过
d) 如果验证失败：
   - 修复编译/测试错误
   - 重新验证，最多重试 3 次
   - 3 次仍失败 → 跳过该任务，在 commit message 中注明 `SKIP: <原因>`，继续下一个

### 3. 状态追踪
- 每完成一个 batch，在终端输出当前进度：
  `[进度] P0: 7/7 ✅ | P1: 3/22 | P2: 0/45 | P3: 0/32 | 总计: 10/106`
- 如果被中断（用户回复 / 超时），从上次完成的任务 ID 之后继续

### 4. 安全约束
- 不得修改 .github/workflows/ 中的 CI 配置（除非任务明确要求）
- 不得删除任何用户数据文件（*.db, *.json 配置）
- 每个 commit 必须是原子的：一个 batch 一个 commit，不混合不同 batch 的改动
- 如果修复动作涉及删除代码，先确认该代码确实是死代码（grep 确认无引用）

### 5. 完成标准
- 所有 P0/P1/P2 任务完成且 CI 通过
- P3 任务尽量完成，未完成的在最终报告中列出
- 最终输出总结报告：完成数、跳过数、CI 失败次数、总耗时

现在开始。先读取计划书，然后从 P0-01 开始执行。
```

---

## 一、修复任务总表

### P0 — 安全漏洞 / 运行阻断（2小时内修复）

| 任务ID | 所属组件 | 问题描述 | 修复动作 | 预估耗时 | 依赖前置 |
|--------|---------|---------|---------|---------|---------|
| P0-01 | Server | `/api/config` 和 `/api/connect-info` 无认证暴露 auth token | 在 `server/src/app.js` 第 59-81 行，将这两个端点移入 auth 中间件之后，或改为仅返回 `port` 和 `bind`（不含 `token`）；token 仅通过已认证端点获取 | 30min | — |
| P0-02 | Server | token 比较使用 `!==`，存在时序攻击风险 | 在 `server/src/middleware/auth.js` 第 13 行，将 `provided !== token` 替换为 `crypto.timingSafeEqual(Buffer.from(provided.padEnd(64)), Buffer.from(token.padEnd(64)))` | 20min | — |
| P0-03 | Android | 签名密码 `cam123456` 硬编码在 `build.gradle.kts` | 在 `android/app/build.gradle.kts` 第 25-28 行，改为读取 `local.properties` 或环境变量 `keystorePassword` / `keyPassword`；将 `local.properties` 加入 `.gitignore` | 30min | — |
| P0-04 | Desktop Rust | `server/agent.rs` 第 157 行 `c[..80]` 对多字节 UTF-8 会 panic | 将 `c[..80]` 替换为 `crate::server::utils::truncate(&c, 80)` 或 `c.chars().take(80).collect::<String>()` | 10min | — |
| P0-05 | Android | FCM token 注册发送错误数据，推送完全不工作 | 在 `android/app/src/main/java/com/cam/app/service/CamFcmService.kt` 第 43-51 行，删除无用的 `body` map，将 `apiService.registerAgent(RegisterAgentRequest("device", "android", null))` 改为调用正确的设备注册端点并传入 `token` 参数 | 40min | — |
| P0-06 | Server | CORS `origin: '*'` 与 `credentials: true` 组合违反规范 | 在 `server/src/app.js` 第 47-51 行，当 `CAM_CORS === '*'` 时设置 `credentials: false`；或移除 `credentials: true` 默认值 | 15min | — |
| P0-07 | Server | `CAM_TOKEN` 未设置时 auth 中间件完全绕过 | 在 `server/src/middleware/auth.js` 第 2-4 行，将 `if (!token) { return next(); }` 改为 `if (!token) { return res.status(500).json({ error: 'Server misconfigured: no auth token' }); }` | 10min | — |

### P1 — 核心功能错误 / 测试失败（1天内）

| 任务ID | 所属组件 | 问题描述 | 修复动作 | 预估耗时 | 依赖前置 |
|--------|---------|---------|---------|---------|---------|
| P1-01 | Android | ProGuard 未 keep `data.remote.dto` 类，release 构建反序列化失败 | 在 `android/app/proguard-rules.pro` 第 6 行后增加 `-keep class com.cam.app.data.remote.dto.** { *; }` | 10min | — |
| P1-02 | Android | Retrofit base URL 启动时冻结，修改服务器地址需杀进程 | 在 `android/app/src/main/java/com/cam/app/di/AppModule.kt` 第 63 行，创建自定义 `Interceptor` 动态从 `PreferencesManager` 读取 base URL，或使用 `@Url` 注解绕过固定 base URL | 2h | — |
| P1-03 | Android | DashboardViewModel.onCleared() 杀死全局单例 SSE | 在 `android/app/src/main/java/com/cam/app/ui/dashboard/DashboardViewModel.kt` 第 70-73 行，删除 `onCleared()` 中的 `sseClient.disconnect()` 调用；将 SSE 生命周期管理移至 Application 级或 MainActivity | 1h | — |
| P1-04 | Android | MonitorScreen 创建独立 DashboardViewModel，侧边栏状态脱节 | 在 `android/app/src/main/java/com/cam/app/ui/monitor/MonitorScreen.kt` 第 48 行，将 `dashboardViewModel: DashboardViewModel = hiltViewModel()` 改为通过 `hiltViewModel()` 从 NavGraph 的 `dashboard` entry 获取共享实例，或提取 agents list 到独立的共享 ViewModel | 2h | P1-03 |
| P1-05 | Server | 无优雅关闭，SIGTERM 时 DB/SSE/定时器全部泄漏 | 在 `server/src/app.js` 第 107 行后，添加 `process.on('SIGTERM', gracefulShutdown)` 和 `process.on('SIGINT', gracefulShutdown)`，在 `gracefulShutdown` 中关闭 HTTP server、关闭 SSE ping interval、调用 `closeDb()`、终止 Firebase app | 1.5h | — |
| P1-06 | Android | 全部 repository 方法 `catch (_: Exception) {}` 吞掉异常 | 在 `android/app/src/main/java/com/cam/app/data/repository/impl/AgentRepositoryImpl.kt` 第 45、51 行，将空 catch 改为 `catch (e: Exception) { emit(Result.failure(e)) }` 或通过 sealed class 向 UI 传递错误状态 | 2h | — |
| P1-07 | Android | FCM 通知 ID `Long.toInt()` 截断导致通知覆盖 | 在 `android/app/src/main/java/com/cam/app/service/CamFcmService.kt` 第 86 行，将 `System.currentTimeMillis().toInt()` 改为 `AtomicInteger` 自增计数器或 `(System.currentTimeMillis() and 0x7FFFFFFF).toInt() + Random.nextInt(1000)` | 15min | — |
| P1-08 | Desktop TS | SSE `disposed` 标志阻止重新订阅 | 在 `desktop/src/events.ts` 第 13 行，添加 `resetSseState()` 导出函数，将 `disposed` 和 `eventSource` 重置为初始值；在 `app.ts` 路由切换时调用 | 30min | — |
| P1-09 | Desktop TS | 路由懒加载竞态条件 | 在 `desktop/src/components/app.ts` 第 25-41 行，在每次 `await import()` 前增加 `navigationId` 计数器，import 完成后检查计数器是否变化，若变化则丢弃结果 | 45min | — |
| P1-10 | Desktop Rust | DB 初始化失败静默继续 | 在 `desktop/src-tauri/src/lib.rs` 第 74 行，将 `db` 字段改为 `Result<Connection, String>` 或在初始化失败时向 Tauri 前端发送错误事件，前端显示不可恢复错误页面 | 1h | — |
| P1-11 | Desktop Rust | `std::sync::Mutex` 在 `hooks.rs` 长路径中持有阻塞异步运行时 | 在 `desktop/src-tauri/src/server/hooks.rs` 第 33 行，将 `state.db` 的锁范围缩小：先获取数据 → 释放锁 → 执行 SSE 广播 → 重新获取锁写消息；或改用 `tokio::sync::Mutex` | 2h | — |
| P1-12 | Desktop Rust | Windows token 文件无 ACL 限制 | 在 `desktop/src-tauri/src/lib.rs` 第 34 行后，使用 `windows-sys` crate 调用 `SetNamedSecurityInfoW` 设置 token 文件仅当前用户可读 | 1.5h | — |
| P1-13 | Server | SSE 流无认证，任何本地进程可观测所有事件 | 在 `desktop/src-tauri/src/server/auth.rs` 第 17-19 行和 `server/src/routes/stream.js`，为 SSE 端点增加 `?token=xxx` 查询参数认证；前端 `events.ts` 在连接 URL 中追加 token | 1h | P0-01 |
| P1-14 | Server | 无 SSE 连接数限制 | 在 `server/src/sse-server.js` 第 10 行后，添加 `const MAX_SSE_CLIENTS = 100;` 计数器，在新连接时检查，超限返回 429 | 20min | — |
| P1-15 | Android | CamFcmService 使用非结构化 CoroutineScope | 在 `android/app/src/main/java/com/cam/app/service/CamFcmService.kt` 第 44 行，将 `CoroutineScope(Dispatchers.IO).launch` 改为 `lifecycleScope.launch` 或使用 `WorkManager` | 30min | — |
| P1-16 | Android | Room 使用 `fallbackToDestructiveMigration()` | 在 `android/app/src/main/java/com/cam/app/di/AppModule.kt` 第 83 行，删除 `.fallbackToDestructiveMigration()`，添加 `.addMigrations(MIGRATION_1_2)` 并编写具体迁移逻辑 | 1h | — |
| P1-17 | Android | SseClient.connect() 非线程安全 | 在 `android/app/src/main/java/com/cam/app/data/remote/SseClient.kt` 第 42-48 行，将 `isRunning` 改为 `AtomicBoolean`，或在 `connect()` 入口加 `synchronized(this)` | 20min | — |
| P1-18 | Android | SettingsScreen 绕过 ViewModel | 在 `android/app/src/main/java/com/cam/app/ui/settings/` 下新建 `SettingsViewModel.kt`，注入 `PreferencesManager`，提供 `saveSettings()` / `testConnection()` 方法；修改 `SettingsScreen.kt` 通过 ViewModel 操作 | 2h | — |
| P1-19 | Android | 导航使用原始字符串无类型安全 | 在 `android/app/src/main/java/com/cam/app/MainActivity.kt` 第 44-68 行，定义 `sealed class Screen(val route: String)` 替换所有字符串字面量 | 1h | — |
| P1-20 | Android | FCM 深度链接不工作 | 在 `android/app/src/main/java/com/cam/app/MainActivity.kt` 的 `onCreate` 中读取 `intent.getStringExtra("navigate_to")`，若非空则调用 `navController.navigate()` | 30min | P1-19 |
| P1-21 | Server | `addMessage` 函数 7 个位置参数无文档 | 在 `server/src/agent-manager.js` 第 152 行前，添加 JSDoc 注释 `@param {string} agentId` 等全部 7 个参数说明；或重构为接收 options 对象 | 30min | — |
| P1-22 | Server | 错误处理基于字符串匹配 | 在 `server/src/hook-parser.js` 第 133 行，将 `err.message.includes('not found') ? 404 : 400` 改为自定义错误类 `class NotFoundError extends Error {}` 并用 `instanceof` 判断 | 45min | — |

### P2 — 文档缺失 / 依赖过时 / 代码规范（1周内）

| 任务ID | 所属组件 | 问题描述 | 修复动作 | 预估耗时 | 依赖前置 |
|--------|---------|---------|---------|---------|---------|
| P2-01 | 文档 | 状态机文档与代码不一致（ERROR 状态） | 在 `docs/STATE_MACHINE.md` 第 24 行，将 `ERROR -> [IDLE, RUNNING]` 改为 `ERROR -> []`（终态）；同步修改 `docs/architecture.md` 第 65 行和 `CLAUDE.md` 第 76 行的图示 | 30min | — |
| P2-02 | 文档 | API 规范缺少 6 个端点 + base URL 错误 | 在 `docs/api-spec.md` 第 2 行将端口改为 3900；补充文档：`GET /api/agents/:id`、`POST /api/agents/:id/heartbeat`、`GET /api/config`、`GET /api/connect-info`、`POST /api/hooks/setup`、`POST /api/hooks/cleanup` | 1.5h | P0-01 |
| P2-03 | 文档 | Windows 设置指南端口错误 | 在 `docs/windows-setup.md` 第 13、21 行，将 `CAM_PORT=3000` 改为 `CAM_PORT=3900` | 5min | — |
| P2-04 | 文档 | README 过于简略 | 在 `README.md` 中添加：CI 徽章、架构图链接、环境变量参考表、贡献指南链接、故障排查章节 | 1h | — |
| P2-05 | 文档 | 无 CONTRIBUTING.md | 创建 `CONTRIBUTING.md`，包含：前置条件清单（Node 18+、Rust 2021、Android Studio SDK 35、Java 17）、开发环境搭建步骤、PR 规范、commit 格式 | 1h | — |
| P2-06 | 文档 | 无 `.env.example` | 在 `server/` 下创建 `.env.example`，列出所有环境变量（`CAM_PORT`、`CAM_TOKEN`、`CAM_BIND`、`CAM_CORS`、`FIREBASE_SERVICE_ACCOUNT_PATH`）及默认值和说明 | 20min | — |
| P2-07 | Server | 双重 ESLint 配置 | 删除 `server/.eslintrc.json`，保留 `server/eslint.config.js` | 5min | — |
| P2-08 | Server | `winston` 从未使用 | 在 `server/package.json` 中移除 `"winston": "^3.14.0"` 依赖，运行 `npm install` 更新 lock 文件 | 5min | — |
| P2-09 | Server | `supertest` 从未使用 | 在 `server/package.json` 中移除 `"supertest": "^7.0.0"` devDependency | 5min | — |
| P2-10 | Desktop Rust | `wiremock` + `tokio-test` dev-deps 从未使用 | 在 `desktop/src-tauri/Cargo.toml` 第 34-35 行删除 `wiremock` 和 `tokio-test` | 5min | — |
| P2-11 | Desktop Rust | `tower` 直接依赖但仅被 axum 间接引入 | 在 `desktop/src-tauri/Cargo.toml` 第 28 行删除 `tower = "0.5"` | 5min | — |
| P2-12 | Desktop Rust | `chrono` 仅用于一个 timestamp 调用 | 在 `desktop/src-tauri/src/server/routes.rs` 第 16 行，将 `chrono::Utc::now().timestamp_millis()` 替换为 `std::time::SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_millis() as i64`；在 `Cargo.toml` 中删除 `chrono` 依赖 | 15min | — |
| P2-13 | Server | `firebase-admin` 作为必装依赖但为可选功能 | 在 `server/src/app.js` 中将 `firebase-admin` 的 require 改为 `try { require('firebase-admin') } catch { return; }`；在 `package.json` 中移至 `optionalDependencies` | 30min | — |
| P2-14 | Server | Dockerfile 使用废弃的 `--only=production` | 在 `server/Dockerfile` 第 6 行，将 `npm ci --only=production` 改为 `npm ci --omit=dev` | 5min | — |
| P2-15 | Server | Dockerfile EXPOSE 端口与代码默认不一致 | 在 `server/Dockerfile` 第 12 行，将 `EXPOSE 3000` 改为 `EXPOSE 3900`；第 15 行 `ENV CAM_PORT=3000` 改为 `ENV CAM_PORT=3900` | 5min | — |
| P2-16 | Desktop TS | `status-dot.ts` 整个文件是死代码 | 删除 `desktop/src/components/status-dot.ts` 及其 CSS 文件（如存在） | 5min | — |
| P2-17 | Desktop TS | `legacyApi` 导出未使用 | 在 `desktop/src/api.ts` 第 99-103 行删除 `legacyApi` 导出 | 5min | — |
| P2-18 | Desktop TS | `truncate()` 未使用 | 在 `desktop/src/utils.ts` 第 48 行删除 `truncate` 函数（或保留，因为 P0-04 的修复可能引用它） | 5min | P0-04 |
| P2-19 | Desktop TS | `updateHeaderConnection` / `updateHeaderStats` 死代码 | 在 `desktop/src/components/header.ts` 第 41-68 行删除这两个未使用的导出函数 | 5min | — |
| P2-20 | Desktop TS | `empty-state.ts` 未转义 title/subtitle | 在 `desktop/src/components/empty-state.ts` 第 12-13 行，将 `title` 和 `subtitle` 包裹在 `escapeHtml()` 中 | 10min | — |
| P2-21 | Desktop TS | `app.ts` 中 `payload: any` 应为具体类型 | 在 `desktop/src/components/app.ts` 第 69 行，将 `onNotification: (payload: any)` 改为 `onNotification: (payload: { title: string; body: string })` | 5min | — |
| P2-22 | Desktop TS | `params.agentId` 可能为 undefined | 在 `desktop/src/components/app.ts` 第 34 行，添加 `if (!params.agentId) { navigate('dashboard'); return; }` 守卫 | 10min | — |
| P2-23 | Desktop TS | settings 页面错误静默吞掉 | 在 `desktop/src/settings.ts` 第 147-148 行，将 `catch(() => {})` 改为 `catch((e) => { showErrorToast('加载连接信息失败'); console.warn(e); })` | 15min | — |
| P2-24 | Desktop TS | 连接断开 banner 无法关闭 | 在 `desktop/src/components/connection-banner.ts` 中添加关闭按钮，点击后设置 `dismissed = true` 并隐藏 banner；重连成功后重置 | 20min | — |
| P2-25 | Desktop Rust | `broadcast.rs` 空占位文件 | 删除 `desktop/src-tauri/src/server/broadcast.rs`；在 `desktop/src-tauri/src/server/mod.rs` 第 8 行删除 `pub mod broadcast;` | 5min | — |
| P2-26 | Desktop Rust | Mutex 中毒恢复代码重复 8 次 | 在 `desktop/src-tauri/src/` 下新建 `util.rs`，添加 `pub fn lock_or_recover<T>(m: &std::sync::Mutex<T>) -> std::sync::MutexGuard<T>`；替换 `lib.rs` 中 8 处重复代码 | 30min | — |
| P2-27 | Desktop Rust | `AgentStatus` / `LastMessage` 重复定义 | 在 `desktop/src-tauri/src/models.rs` 中删除本地 `AgentStatus` 和 `LastMessage`，改为 `pub use crate::server::agent::{AgentStatusEnum as AgentStatus, LastMessage};` | 45min | — |
| P2-28 | Server | `resetDb()` 无环境保护 | 在 `server/src/db/schema.js` 第 65 行，添加 `if (process.env.NODE_ENV === 'production') throw new Error('resetDb disabled in production');` | 5min | — |
| P2-29 | Server | `parseHookEvent` 上帝函数 | 在 `server/src/hook-parser.js` 第 22-126 行，拆分为：`mapEventType(event)` → `extractContent(data, eventType)` → `updateAgentStatus(agentId, eventType)` → `storeAndBroadcast(agentId, eventType, content)` | 3h | — |
| P2-30 | Server | 无请求 ID 中间件 | 在 `server/src/app.js` 中添加 `uuid` 依赖，在 morgan 之前添加中间件 `req.id = uuid.v4()` 并在 morgan format 中包含 `req.id` | 30min | — |
| P2-31 | Android | `targetSdk 34` ≠ `compileSdk 35` | 在 `android/app/build.gradle.kts` 第 11 行，将 `targetSdk = 34` 改为 `targetSdk = 35` | 5min | — |
| P2-32 | Android | Compose BOM 过旧 | 在 `android/gradle/libs.versions.toml` 第 9 行，将 `composeBom = "2024.06.00"` 更新为最新稳定版 | 15min | — |
| P2-33 | Android | Logging 拦截器在 release 中激活 | 在 `android/app/src/main/java/com/cam/app/di/AppModule.kt` 第 54-56 行，将 `HttpLoggingInterceptor` 添加包裹在 `if (BuildConfig.DEBUG)` 中 | 10min | — |
| P2-34 | Android | Token 明文存储在 SharedPreferences | 在 `android/app/src/main/java/com/cam/app/util/PreferencesManager.kt` 中，添加 `androidx.security:security-crypto` 依赖，将 `SharedPreferences` 替换为 `EncryptedSharedPreferences` | 1h | — |
| P2-35 | Android | Token 在设置页可见 | 在 `android/app/src/main/java/com/cam/app/ui/settings/SettingsScreen.kt` 第 52-58 行，添加 `visualTransformation = PasswordVisualTransformation()` | 5min | — |
| P2-36 | Android | 默认 HTTP 协议 | 在 `android/app/src/main/java/com/cam/app/util/PreferencesManager.kt` 第 12 行，将默认 URL 从 `http://localhost:3000/` 改为 `http://localhost:3900/`（与实际默认端口一致）；在设置页添加 HTTP/HTTPS 选择器 | 15min | — |
| P2-37 | Android | RegisterAgentRequest 序列化大小写不一致 | 在 `android/app/src/main/java/com/cam/app/data/remote/dto/Dto.kt` 第 40 行，将 `@SerializedName("projectPath")` 改为 `@SerializedName("project_path")` | 5min | — |
| P2-38 | Android | MdnsDiscovery 死代码 | 删除 `android/app/src/main/java/com/cam/app/data/remote/MdnsDiscovery.kt` | 5min | — |
| P2-39 | Android | MonitorViewModel 死代码 | 在 `android/app/src/main/java/com/cam/app/ui/monitor/MonitorViewModel.kt` 第 47-52 行，删除 `loadHistory()` 方法 | 5min | — |
| P2-40 | Android | Room exportSchema 禁用 | 在 `android/app/src/main/java/com/cam/app/data/local/CamDatabase.kt` 第 9 行，将 `exportSchema = false` 改为 `exportSchema = true`；在 `build.gradle.kts` 中配置 `room { schemaDirectory("$projectDir/schemas") }` | 15min | — |
| P2-41 | Server | 无 schema 迁移策略 | 在 `server/src/db/schema.js` 的 `initSchema()` 中，添加版本检查逻辑：查询 `PRAGMA user_version`，根据版本号执行 `ALTER TABLE` 迁移语句 | 2h | — |
| P2-42 | Desktop Rust | 无数据库迁移系统 | 在 `desktop/src-tauri/src/db.rs` 中，添加 `PRAGMA user_version` 检查，编写版本化迁移函数 `migrate_v1_to_v2(conn)` 等 | 2h | — |
| P2-43 | Desktop Rust | `enrich_agent` 中 `c[..80]` 已在 P0-04 修复 | 此条合并至 P0-04 | — | P0-04 |
| P2-44 | Server | `start.sh` / `start.ps1` 硬编码不安全默认 token | 在 `server/start.sh` 第 7 行，将默认 token 改为随机生成：`CAM_TOKEN="${CAM_TOKEN:-$(openssl rand -hex 16)}"`；`start.ps1` 同理 | 15min | — |
| P2-45 | Server | `agents.status` 缺少索引 | 在 `server/src/db/schema.js` 中添加 `CREATE INDEX IF NOT EXISTS idx_agents_status ON agents(status);` | 5min | — |

### P3 — 架构优化 / 扩展性改进（计划性）

| 任务ID | 所属组件 | 问题描述 | 修复动作 | 预估耗时 | 依赖前置 |
|--------|---------|---------|---------|---------|---------|
| P3-01 | Desktop TS | SSE + 10s 轮询双重更新 | 在 `desktop/src/components/dashboard.ts` 第 117 行，当 SSE 连接成功时暂停轮询（`clearInterval`）；SSE 断开时恢复；同时添加 `document.visibilityState` 监听，标签页不可见时暂停 | 1h | P1-08 |
| P3-02 | Desktop TS | MutationObserver 监听整个 document.body 用于清理 | 在 `desktop/src/components/app.ts` 中，路由切换时调用前一个组件的 `destroy()` 方法（需为每个组件添加 destroy 模式）；删除 dashboard/monitor/message-list 中的 MutationObserver 清理逻辑 | 2h | — |
| P3-03 | Desktop Rust | lib.rs `run()` 函数 175 行 | 将 `run()` 拆分为：`init_database()` → `init_token()` → `start_http_server()` → `setup_hooks()` → `start_background_tasks()`；每个函数返回 Result | 2h | — |
| P3-04 | Desktop Rust | `parse_hook_event` 180 行 | 拆分为：`parse_event_type()` → `extract_event_content()` → `transition_agent_status()` → `persist_message()` → `broadcast_event()` | 2h | — |
| P3-05 | Desktop Rust | 无连接池，单 Mutex 串行化所有 DB 操作 | 引入 `r2d2` + `r2d2-sqlite`，将 `Arc<Mutex<Option<Connection>>>` 替换为 `Arc<Option<Pool>>`；或改用 `tokio::sync::Mutex` 减少阻塞 | 3h | — |
| P3-06 | Desktop Rust | 无依赖注入，测试困难 | 将 `ServerState` 中的 `db` 字段改为 trait object `Box<dyn DbProvider>`，定义 trait `trait DbProvider { fn get_agent(&self, id: &str) -> Result<Agent>; ... }`；测试时注入 mock | 4h | P3-05 |
| P3-07 | Desktop TS | 无集中状态管理 | 引入简单的发布-订阅 store（如自定义 `createStore<T>()`），替换闭包式状态；或引入轻量库如 `nanostores` | 4h | — |
| P3-08 | Server | 平铺路由挂载 | 在 `server/src/app.js` 第 56-92 行，将 `app.use('/', healthRouter)` 改为 `app.use('/api/health', healthRouter)`；各 router 内部路径移除 `/api/` 前缀 | 1h | — |
| P3-09 | Android | Gson 反射序列化迁移到 kotlinx-serialization | 添加 `kotlinx-serialization` 插件和依赖；将所有 `@SerializedName` 替换为 `@SerialName`；移除 Gson 依赖；更新 ProGuard 规则（不再需要 keep DTO） | 4h | P1-01 |
| P3-10 | Android | SseClient CoroutineScope 泄漏 | 在 `android/app/src/main/java/com/cam/app/data/remote/SseClient.kt` 第 27 行，将 `CoroutineScope(Dispatchers.IO + Job())` 改为在 `connect()` 时创建新 scope，`disconnect()` 时 cancel 整个 scope | 30min | — |
| P3-11 | Android | 无 `@Stable` 注解影响 Compose 重组 | 在 `android/app/src/main/java/com/cam/app/domain/model/Agent.kt` 和 `Message.kt` 上添加 `@Stable` 注解；确保所有字段为 val 且集合为不可变类型 | 30min | — |
| P3-12 | Android | SettingsScreen 直接操作 SharedPreferences | 已在 P1-18 中修复（创建 SettingsViewModel） | — | P1-18 |
| P3-13 | Server | 无结构化日志 | 替换 `console.log` 为 `pino` 日志库；在 morgan 中集成 pino；添加 request-id 到每条日志 | 2h | P2-30 |
| P3-14 | Desktop TS | CSS `prefers-reduced-motion` 覆盖不完整 | 在 `desktop/src/styles/global.css` 中，将所有 `@keyframes` 动画包裹在 `@media (prefers-reduced-motion: no-preference)` 媒体查询中 | 30min | — |
| P3-15 | Desktop TS | `sidebar.css` 中 `top: 48px` 与 `--header-height: 52px` 不匹配 | 在 `desktop/src/styles/sidebar.css` 第 129 行，将 `top: 48px` 改为 `top: var(--header-height)` | 5min | — |
| P3-16 | Server | SSE 事件无 `retry` / `id` 字段 | 在 `server/src/sse-server.js` 第 26 行，payload 格式改为 `` `event: ${event}\nid: ${eventId}\nretry: 5000\ndata: ${JSON.stringify(data)}\n\n` ``；维护全局事件 ID 计数器 | 1h | — |
| P3-17 | Desktop Rust | Windows UTF-16 检测启发式脆弱 | 在 `desktop/src-tauri/src/server/detect.rs` 第 83-96 行，增加 BOM 检测（`0xFF 0xFE`）和更严格的 UTF-16 验证（检查 null 字节分布模式） | 30min | — |
| P3-18 | Server | `node-windows` 是 beta 依赖 | 在 `server/package.json` 中将 `node-windows` 移至 `optionalDependencies` | 5min | — |
| P3-19 | Server | `hooks-manager.js` token 嵌入 shell 命令 | 在 `server/src/hooks-manager.js` 第 28 行，对 token 进行 `JSON.stringify()` 转义后再插入命令字符串 | 15min | — |
| P3-20 | Desktop Rust | 端口文件 `~/.cam/port` 未清理 | 在 `desktop/src-tauri/src/lib.rs` 的 `WindowEvent::CloseRequested` 处理中，添加 `std::fs::remove_file(port_path)` | 10min | — |
| P3-21 | Desktop Rust | crash/kill 时 hooks 残留 | 在 `desktop/src-tauri/src/lib.rs` 中注册 `ctrlc` 或 `signal-hook` 处理器，在 SIGTERM/SIGINT 时执行 hook 清理；或在启动时检测并清理上次残留的 hooks | 1h | — |
| P3-22 | Android | Dashboard 无加载指示器 | 在 `android/app/src/main/java/com/cam/app/ui/dashboard/DashboardScreen.kt` 中，当 `isLoading == true` 且 `agents.isEmpty()` 时显示 `CircularProgressIndicator` 替代 "No agents" 文本 | 20min | — |
| P3-23 | Android | 无错误反馈 UI | 在 Dashboard 和 Monitor 的 ViewModel 中添加 `errorState: StateFlow<String?>`；在 Screen 中监听并显示 `Snackbar` | 1.5h | P1-06 |
| P3-24 | Android | 设置页无输入验证 | 在 P1-18 创建的 `SettingsViewModel` 中添加 `isValidUrl(url: String): Boolean` 验证方法；UI 中在 Save 按钮前显示错误提示 | 30min | P1-18 |
| P3-25 | Android | 侧边栏 agent 点击无响应 | 在 `android/app/src/main/java/com/cam/app/ui/monitor/MonitorScreen.kt` 第 60 行，将 `onAgentSelected = { /* ... */ }` 改为 `onAgentSelected = { agentId -> navController.navigate("monitor/$agentId") }` | 15min | P1-19 |
| P3-26 | Android | Monitor 无自动滚动 | 在 `android/app/src/main/java/com/cam/app/ui/monitor/MonitorScreen.kt` 的 `LazyColumn` 中，使用 `LaunchedEffect(messages.size)` 调用 `listState.animateScrollToItem(messages.lastIndex)` | 20min | — |
| P3-27 | Android | 无限动画在非活跃状态运行 | 在 `android/app/src/main/java/com/cam/app/ui/components/StatusDot.kt` 第 33-42 行，将 `rememberInfiniteTransition` 包裹在 `if (status == RUNNING \|\| status == RETRYING)` 条件中 | 15min | — |
| P3-28 | Server | `checkHeartbeats` 中 UPDATE 错误静默吞掉 | 在 `server/src/agent-manager.js` 第 193 行，将 `catch (_e) {}` 改为 `catch (e) { console.error('Heartbeat update failed:', e.message); }` | 5min | — |
| P3-29 | Desktop Rust | `enrich_agent` 失败静默降级 | 在 `desktop/src-tauri/src/server/agent.rs` 第 184-198 行，将 `let _ =` 改为 `if let Err(e) = ... { tracing::warn!("enrich_agent failed for {}: {}", agent_id, e); }` | 10min | — |
| P3-30 | Server | `server CI` 运行不存在的 `npm run build` | 在 `.github/workflows/server-ci.yml` 中删除 `npm run build --if-present` 步骤，或在 `server/package.json` 中添加 `"build": "echo 'No build step needed'"` | 5min | — |
| P3-31 | 全局 | CHANGELOG 版本与 package.json 不一致 | 将 `server/package.json`、`desktop/package.json`、`desktop/src-tauri/Cargo.toml`、`desktop/src-tauri/tauri.conf.json`、`android/app/build.gradle.kts` 中的版本号更新为 `1.2.0` | 20min | — |
| P3-32 | Server | 无请求超时中间件 | 在 `server/src/app.js` 中添加 `connect-timeout` 依赖，使用 `app.use(timeout('30s'))` | 15min | — |

---

## 二、修复顺序建议

```
第一阶段：P0 安全阻断（Day 1 上午）
  P0-01 → P0-02 → P0-03 → P0-04 → P0-05 → P0-06 → P0-07

第二阶段：P1 核心功能（Day 1 下午 ~ Day 2）
  P1-01 → P1-05 → P1-14 → P1-13（依赖 P0-01）
  P1-10 → P1-11 → P1-12（Desktop Rust 鲁棒性）
  P1-06 → P1-15 → P1-16 → P1-17（Android 数据层）
  P1-03 → P1-04（Android SSE 生命周期，必须按序）
  P1-08 → P1-09（Desktop 前端）
  P1-18 → P1-19 → P1-20（Android Settings/Nav，必须按序）
  P1-21 → P1-22（Server 代码规范）

第三阶段：P2 文档与依赖（Day 3 ~ Day 5）
  P2-01 → P2-02 → P2-03（文档一致性，优先）
  P2-07 ~ P2-15（依赖清理，可并行）
  P2-16 ~ P2-25（死代码清理，可并行）
  P2-26 ~ P2-27（Rust 重构）
  P2-29 → P2-41 → P2-42（Server/DB 迁移）
  P2-31 ~ P2-40（Android 规范，可并行）

第四阶段：P3 架构优化（Week 2+）
  P3-01 → P3-02（前端性能）
  P3-03 → P3-04 → P3-05 → P3-06（Rust 重构链）
  P3-08 → P3-13（Server 架构）
  P3-09（Android 序列化迁移，大改动）
  P3-14 ~ P3-32（其余优化，可并行）
```

---

## 三、最容易出错的修复项

| 任务ID | 风险点 | 防范措施 |
|--------|--------|---------|
| P1-11 | 将 `std::sync::Mutex` 改为 `tokio::sync::Mutex` 后，原有 `.lock()` 调用变为 `.await`，需要确保调用方都是 async 上下文；若混合使用两种 Mutex 可能导致死锁 | 先编写并发测试，再逐步替换；或采用缩小锁范围方案而非替换 Mutex 类型 |
| P1-02 | Retrofit 动态 base URL 方案选择错误会导致所有现有 API 调用失败 | 使用 OkHttp Interceptor 方案（在请求链中动态替换 host）而非自定义 CallAdapter；编写覆盖所有端点的集成测试 |
| P1-03 | 移除 DashboardViewModel.onCleared() 的 SSE 断开后，若不添加替代的生命周期管理，SSE 连接会泄漏 | 必须同时实现 Application 级或 MainActivity 级的 SSE 生命周期绑定 |
| P2-27 | 合并重复的 `AgentStatus` 定义时，若序列化名称不一致会导致前后端通信失败 | 对比两个枚举的 `#[serde(rename_all)]` 属性，确保合并后序列化输出不变 |
| P2-41 | Server 添加 schema 迁移逻辑时，若版本号检查有误会跳过迁移或重复执行 | 使用 `PRAGMA user_version` 原子性更新；编写迁移幂等性测试 |
| P3-05 | 引入 r2d2 连接池后，原有 `Arc<Mutex<Option<Connection>>>` 的所有调用点都需要修改 | 全局搜索 `db.lock()` 调用点（约 15 处），逐个替换并测试 |
| P2-29 | 拆分 `parseHookEvent` 上帝函数时，若锁的持有范围变化可能引入竞态条件 | 先编写该函数的完整单元测试覆盖所有事件类型，再进行拆分重构 |
| P3-09 | Gson 迁移到 kotlinx-serialization 是全局性改动，遗漏任何 DTO 会导致运行时崩溃 | 使用 `@Serializable` 注解编译时检查覆盖度；逐模块迁移并验证 |

---

## 四、工时汇总

| 优先级 | 任务数 | 预估总工时 |
|--------|--------|-----------|
| P0 | 7 | ~2.5h |
| P1 | 22 | ~24h |
| P2 | 45 | ~22h |
| P3 | 32 | ~30h |
| **总计** | **106** | **~78.5h** |
