# Review Report: Bug #3

## Bug
P1: PreToolUse hook 在 COMPLETED 状态 Agent 上静默失败 — `let _ = agent::update_status(...)` 丢弃错误导致状态不更新

## 结论: APPROVED (附建议)

## 审查详情

### 1. 正确性 — PASS (有注意事项)

**核心修复验证：COMPLETED -> IDLE -> RUNNING 两级转换**

状态机规则（`agent.rs:47-55`）：
- Completed 允许转到 → [Idle] ✓
- Idle 允许转到 → [Running] ✓

修复代码（`hooks.rs:143-154`）在 COMPLETED 状态收到 PreToolUse 时：
1. 直接 `update_status(Running)` → 失败（COMPLETED 不允许到 Running）
2. 进入 `if new_status == Running` 分支
3. `update_status(Idle)` → 成功（COMPLETED -> Idle 合法）
4. `update_status(Running)` → 成功（Idle -> Running 合法）

两级转换逻辑正确，bug 已修复。

**各状态场景遍历：**

| 当前状态 | 事件 | 目标状态 | 结果 | 行为 |
|----------|------|----------|------|------|
| IDLE | PreToolUse | RUNNING | 直接成功 | IDLE->RUNNING 合法 |
| RUNNING | PreToolUse | RUNNING | 间接失败+警告 | 见下方注意事项 |
| RETRYING | PreToolUse | RUNNING | 直接成功 | RETRYING->RUNNING 合法 |
| COMPLETED | PreToolUse | RUNNING | 两级成功 | COMPLETED->IDLE->RUNNING |
| ERROR | PreToolUse | RUNNING | 失败+警告 | ERROR 无允许转换，正确 |
| RUNNING | Stop | COMPLETED | 直接成功 | RUNNING->COMPLETED 合法 |
| COMPLETED | Stop | COMPLETED | 失败+警告 | COMPLETED->COMPLETED 不合法，正确 |
| ERROR | Notification | ERROR | 失败+警告 | ERROR 无允许转换，正确 |

**注意事项（Medium）：RUNNING 状态下的噪音警告**

当 Agent 已处于 RUNNING 状态时，每个 PreToolUse/PostToolUse 事件都会：
1. 尝试 `update_status(Running)` → 失败（RUNNING 不在自己的 allowed_transitions 中）
2. 进入 fallback 分支，尝试 `update_status(Idle)` → 失败（RUNNING->Idle 不合法）
3. 输出 `tracing::warn!("Failed to reset agent {} to IDLE: ...")`

PreToolUse 是高频事件（每次工具调用都会触发），这意味着生产环境中 RUNNING 状态的 Agent 会产生大量噪音日志。且警告消息 "Failed to reset agent to IDLE" 在此上下文中具有误导性——实际并未尝试 "reset"，只是 Agent 已在正确状态。

**建议修复**（非阻塞）：在进入 fallback 前检查当前状态：
```rust
// 避免对已处于目标状态的 Agent 产生噪音警告
if let Err(e) = agent::update_status(conn, agent_id, new_status.clone()) {
    if new_status == agent::AgentStatusEnum::Running {
        // 仅在 Agent 不是 RUNNING 时尝试两级转换
        if let Some(current) = agent::get_agent(conn, agent_id) {
            if current.status == agent::AgentStatusEnum::Running {
                // Agent 已在 RUNNING 状态，无需转换
            } else {
                // 两级转换逻辑...
            }
        }
    }
}
```

### 2. 完整性 — PASS

- 原始 `let _ = agent::update_status(...)` 已完全替换为带错误处理的逻辑
- 所有错误路径通过 `tracing::warn` 记录，不再有静默丢弃
- `new_status.clone()` 使用正确（AgentStatusEnum derive Clone），第 148 行的 `new_status` 传递有效

**文件中残留的 `let _ =` 模式：**

| 行号 | 代码 | 风险评估 |
|------|------|----------|
| L40 | `let _ = agent::heartbeat(conn, agent_id)` | 低风险 — heartbeat 失败不影响核心逻辑 |
| L171 | `let _ = state.broadcaster.send(...)` | 无风险 — broadcast 无接收者时正常失败 |
| L189 | `let _ = state.broadcaster.send(...)` | 无风险 — 同上 |

以上残留 `let _ =` 均为非关键路径，不影响 Bug #3 修复范围。

### 3. 代码质量 — PASS

- 代码风格与文件其余部分一致
- `tracing::warn` 日志级别合适（非致命错误，Agent 状态保持合理）
- 注释清晰说明了 fallback 原因
- `.clone()` 使用正确且必要（`new_status` 在后续 else-if 分支中按值传递）

### 4. 影响范围 — 无破坏性变更

| 路径 | 影响 |
|------|------|
| IDLE -> RUNNING（正常工具调用） | 无影响 — 直接成功，不进入 fallback |
| RUNNING -> COMPLETED（Stop 事件） | 无影响 — target 是 COMPLETED 不是 Running |
| RUNNING -> RETRYING | 无影响 — 由其他路径处理 |
| COMPLETED -> IDLE（无事件时） | 无影响 — 不经过 hooks.rs |
| ERROR 状态 Agent | 正确处理 — fallback 也失败，输出警告，Agent 保持 ERROR |
| 检测到的 Agent（detected-*） | 无影响 — detect.rs 直接操作 DB |

**cargo check**: 通过

### 5. 建议项（非阻塞）

1. **噪音警告**：RUNNING 状态下的 PreToolUse 会产生误导性警告日志。建议添加当前状态检查以避免高频噪音。
2. **注释准确性**：第 144 行注释 "COMPLETED only allows transition to IDLE" 略显局限 — 实际上 fallback 对 ERROR 状态也会触发（ERROR 也无到 Running 的转换），只是效果不同。建议改为 "COMPLETED and ERROR don't allow direct transition to RUNNING"。

## 总结

修复正确解决了 Bug #3 的核心问题：COMPLETED 状态的 Agent 收到 PreToolUse 后现在能正确通过 COMPLETED -> IDLE -> RUNNING 两级转换恢复到运行状态。所有错误路径均有日志记录，不再静默丢弃。代码风格一致，无破坏性变更。

唯一建议是优化 RUNNING 状态下 PreToolUse 事件的处理，避免产生大量噪音警告日志。此为代码质量优化建议，不阻塞合入。
