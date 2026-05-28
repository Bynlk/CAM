# Fix Report: Bug #3

## Bug 摘要
PreToolUse hook 在 COMPLETED 状态的 Agent 上返回 HTTP 201 但状态转换不生效，消息被存储但 Agent 状态停留在 COMPLETED。

## 根因分析
在 `desktop/src-tauri/src/server/hooks.rs` 第 143 行：
```rust
let _ = agent::update_status(conn, agent_id, new_status);
```
`update_status` 返回的错误被 `let _ =` 丢弃。根据状态机规则，COMPLETED 只允许转换到 IDLE，因此 COMPLETED -> Running 的转换被 `agent::update_status` 返回 `Err("Invalid transition: COMPLETED -> RUNNING")`，但该错误被静默忽略。函数继续执行存储消息并返回 Ok，导致前端收到成功响应但 Agent 状态未更新。

## 修复方案
采用方案 A：当 COMPLETED 状态收到 PreToolUse 时，自动执行两级转换：COMPLETED -> IDLE -> RUNNING。

**具体逻辑：**
1. 首先尝试直接状态转换（原有逻辑）
2. 如果转换失败且目标状态是 RUNNING：
   - 先将 Agent 重置为 IDLE（COMPLETED 允许转到 IDLE）
   - 再从 IDLE 转到 RUNNING（IDLE 允许转到 RUNNING）
3. 如果转换失败且目标状态不是 RUNNING，记录警告日志
4. 所有错误路径都不再使用 `let _ =` 丢弃

## 修改的文件
| 文件 | 修改内容 |
|------|----------|
| `desktop/src-tauri/src/server/hooks.rs` | 将 `let _ = agent::update_status(...)` 替换为带错误处理的逻辑：当 COMPLETED->RUNNING 失败时自动先重置为 IDLE 再转为 RUNNING |

## 代码变更
```rust
// 修改前（第 143 行）:
let _ = agent::update_status(conn, agent_id, new_status);

// 修改后:
if let Err(e) = agent::update_status(conn, agent_id, new_status.clone()) {
    // COMPLETED only allows transition to IDLE; auto-reset before going to RUNNING
    if new_status == agent::AgentStatusEnum::Running {
        if let Err(reset_err) = agent::update_status(conn, agent_id, agent::AgentStatusEnum::Idle) {
            tracing::warn!("Failed to reset agent {} to IDLE: {}", agent_id, reset_err);
        } else if let Err(retry_err) = agent::update_status(conn, agent_id, new_status) {
            tracing::warn!("Failed to transition agent {} to RUNNING after reset: {}", agent_id, retry_err);
        }
    } else {
        tracing::warn!("Status transition failed for agent {}: {}", agent_id, e);
    }
}
```

## 验证结果
- [x] cargo check 通过
- [x] cargo clippy 无新增警告（hooks.rs 无任何 clippy 告警；其他文件的告警为预存问题，不在本次修复范围）

## 影响范围
- **仅影响** `parse_hook_event` 函数中 PreToolUse/PostToolUse 事件的状态更新路径
- **COMPLETED 状态的 Agent 收到新工具调用时**：自动重置为 IDLE 再转为 RUNNING，Agent 正确恢复工作
- **ERROR 状态的 Agent**：不受影响（ERROR 允许的转换为空数组，与本次修改无关）
- **正常运行中的 Agent**：IDLE->RUNNING、RUNNING->COMPLETED 等转换不受影响，直接走原有的成功路径
- **无破坏性变更**：最小修改原则，仅扩展了错误处理逻辑
