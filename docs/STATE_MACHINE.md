# Agent 状态机规范

> 本文档是 Agent 状态转换的**唯一规范源**，适用于所有平台（Server JS、Desktop Rust、Android Kotlin）。

## 状态定义

| 状态 | 说明 |
|------|------|
| `IDLE` | Agent 已注册，未在处理任务 |
| `RUNNING` | Agent 正在处理任务 |
| `RETRYING` | Agent 因临时失败正在重试 |
| `COMPLETED` | Agent 成功完成任务（终态，可重置） |
| `ERROR` | Agent 遇到错误（可恢复） |

## 状态转换表

```
当前状态       →  允许的转换
─────────────────────────────────────────
IDLE           →  [RUNNING]
RUNNING        →  [RETRYING, COMPLETED, ERROR]
RETRYING       →  [RUNNING, ERROR]
COMPLETED      →  [IDLE]              // 仅手动重置
ERROR          →  []                  // 终态，需手动重置
```

## 状态图

```
                    ┌─────────────┐
                    │             │
         ┌─────────│    IDLE     │◄─────────────────┐
         │         │             │                   │
         │         └──────┬──────┘                   │
         │                │                          │
         │           [RUNNING]                       │
         │                │                          │
         │         ┌──────┴──────┐                   │
         │         │             │                   │
         │         │   RUNNING   │────────────────┐  │
         │         │             │                │  │
         │         └──┬───┬───┬──┘                │  │
         │            │   │   │                   │  │
         │   [RETRYING] │   │ [COMPLETED]    [ERROR] │
         │            │   │   │                   │  │
         │   ┌────────┘   │   └──────────┐        │  │
         │   │            │              │        │  │
         │   ▼            │              ▼        │  │
         │ ┌──────────┐   │    ┌───────────┐     │  │
         │ │          │   │    │           │     │  │
         │ │ RETRYING │   │    │ COMPLETED │     │  │
         │ │          │   │    │           │     │  │
         │ └──┬───┬───┘   │    └─────┬─────┘     │  │
         │    │   │       │          │           │  │
         │    │   │       │     [IDLE]           │  │
         │    │   │       │          │           │  │
         │    │   │       │          └───────────┘  │
         │    │   │       │                         │
         │    │   └───────┼─────────────────────────┘
         │    │           │
         │ [RUNNING]   [ERROR]
         │    │           │
         │    ▼           ▼
         │ ┌──────────────────┐
         │ │                  │
         └─│      ERROR       │
           │                  │
           └──────┬───────────┘
                  │
            [IDLE] or [RUNNING]
                  │
                  ▼
              恢复
```

## 实现说明

### 错误恢复
- `ERROR` **不是**终态 — Agent 可通过转换到 `IDLE` 或 `RUNNING` 来恢复
- 这允许自动重试机制和人工干预
- 心跳超时（30s）强制 `RUNNING`/`RETRYING` 的 Agent 转到 `ERROR`

### 完成重置
- `COMPLETED` 的 Agent 只能重置到 `IDLE`（手动重置）
- 这防止了意外的重复处理

### 跨平台一致性
所有三个实现**必须**使用完全相同的转换表：
- **Server JS**：`server/src/agent-manager.js` → `STATE_TRANSITIONS`
- **Desktop Rust**：`desktop/src-tauri/src/server/agent.rs` → `AgentStatusEnum::allowed_transitions()`
- **Android Kotlin**：`android/app/src/main/java/com/cam/app/domain/model/Agent.kt` → `AgentStatus` 枚举

### 校验
任何不在上表中的状态转换**必须**被拒绝并返回错误。
