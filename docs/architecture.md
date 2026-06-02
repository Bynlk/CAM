# CAM 架构

## 部署模式

CAM 支持两种部署模式，使用统一的服务端代码：

### 模式 A：局域网（默认）
```
┌─────────────────┐      ┌──────────────────────────┐      ┌─────────────────┐
│  Claude Code    │      │  Node.js 中继服务         │      │  Android/桌面端  │
│  CLI Agent      │─────▶│  localhost:3000           │─────▶│  192.168.x.x    │
│  (Hook 事件)    │ HTTP │  SQLite + SSE + FCM       │ SSE  │  局域网 WiFi    │
└─────────────────┘      └──────────────────────────┘      └─────────────────┘
```

### 模式 B：远程服务器
```
┌─────────────────┐      ┌──────────────────────────┐      ┌─────────────────┐
│  Claude Code    │      │  云服务器                 │      │  Android/桌面端  │
│  CLI Agent      │─────▶│  cam.yourdomain.com      │─────▶│  任意网络        │
│  (Hook 事件)    │ HTTPS│  Nginx + Node.js + SSL   │ SSE  │  4G/WiFi        │
└─────────────────┘      └──────────────────────────┘      └─────────────────┘
```

## 系统概览

```
┌─────────────────┐      ┌──────────────────────────┐      ┌─────────────────┐
│  Claude Code    │      │  Node.js 中继服务         │      │  Android 应用   │
│  CLI Agent      │─────▶│  Express + SSE + FCM     │─────▶│  Kotlin Compose  │
│  (Hook 事件)    │ HTTP │  SQLite 持久化            │ SSE  │  Room + Hilt    │
│                 │◀─────│  Agent 状态机             │◀─────│  仪表盘/监控    │
└─────────────────┘      └──────────────────────────┘      └─────────────────┘
                                      │
                                      │ SSE + REST
                                      ▼
                             ┌─────────────────┐
                             │  桌面应用        │
                             │  Tauri v2       │
                             │  Rust + TS      │
                             │  仪表盘/监控    │
                             └─────────────────┘
```

## 数据流

1. **Hook 事件**：Claude Code 触发 Hook（PreToolUse、PostToolUse、Stop）→ POST /api/hook
2. **状态管理**：Agent Manager 更新 Agent 状态（IDLE→RUNNING→COMPLETED/ERROR）
3. **SSE 广播**：事件推送到所有已连接的 SSE 客户端
4. **FCM 推送**：完成/出错时，通过 Firebase 发送推送通知
5. **Android 展示**：仪表盘显示 Agent 卡片，监控页显示消息流

## Agent 状态机

> 详细规范见 `docs/STATE_MACHINE.md`（唯一规范源）

```
IDLE ──▶ RUNNING ──▶ COMPLETED ──▶ IDLE
  ▲         │   │        (手动重置)
  │         │   ▼
  │         │ RETRYING ──▶ RUNNING / ERROR
  │         ▼
  └──── ERROR ◀──────────────────────┘
        (可恢复: ERROR → IDLE / RUNNING)
```

**关键规则**：
- `ERROR` 不是终态，允许恢复到 `IDLE` 或 `RUNNING`
- `COMPLETED` 只能手动重置到 `IDLE`
- 心跳超时（30s）强制 `RUNNING`/`RETRYING` 转到 `ERROR`
- 三平台（JS/Rust/Kotlin）必须使用完全相同的状态转换表

## 核心组件

### 服务端
- **Agent Manager**：状态机、CRUD、心跳监控
- **SSE 服务**：实时事件广播，支持按 Agent 过滤
- **Hook 解析器**：解析 Claude Code Hook 载荷
- **FCM 服务**：移动端推送通知
- **SQLite**：Agent 和消息的持久化存储

### Android 端
- **仪表盘**：Agent 卡片网格，带状态指示器
- **监控页**：全屏消息流，带思考/工具动画
- **SSE 客户端**：OkHttp EventSource，指数退避重连
- **Room 缓存**：离线优先本地存储
- **FCM 接收器**：后台推送通知处理
