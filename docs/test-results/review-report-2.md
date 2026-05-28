# Review Report: Bug #2

## Bug
P1: `get_agents` SQL injection risk — status parameter via `format!()` concatenation

## 结论: APPROVED

## 审查详情

### 1. 正确性 — PASS

- `status` 分支：`WHERE status = ?1` + `LIMIT ?2 OFFSET ?3`，参数 `[status, limit, offset]`
- 无 status 分支：无 WHERE + `LIMIT ?1 OFFSET ?2`，参数 `[limit, offset]`
- `params_from_iter()` + `Vec<Box<dyn ToSql>>` 用法正确，与 `get_messages` 函数模式一致
- `cargo check` 通过

**轻微瑕疵**：`count_sql` 在两个分支中均接收了多余参数（status 分支传了 3 个参数但 count 只用 `?1`；无 status 分支传了 2 个参数但 count 无需参数）。SQLite 会静默忽略多余绑定参数，不影响正确性，但略不优雅。建议拆分 count 和 list 的参数向量，或分别查询。

### 2. 安全性 — PASS

- 全文件 `grep` 确认：无 `format!()` 用于 SQL 拼接
- `status` 来自 HTTP query string，现已作为绑定参数传递，注入风险消除
- 其他函数（`register_agent`、`get_agent`、`update_status`、`heartbeat`、`add_message`、`get_messages`、`check_heartbeats`、`cleanup_old_messages`、`get_message_count`）均已使用 `params![]` 参数化，无需修改

### 3. 代码质量 — PASS

- 函数签名 `pub fn get_agents(conn, status: Option<&str>, limit: i64, offset: i64)` 未变
- 代码风格与 `get_messages`（L436-482）保持一致：同样的 `if let Some` + `Vec<Box<dyn ToSql>>` 模式
- SQL 模板清晰，参数编号连续

### 4. 影响范围 — 无影响

| 调用方 | 文件 | 状态 |
|--------|------|------|
| `routes.rs:71` | `get_agents(conn, q.status.as_deref(), limit, offset)` | 无需修改 |
| `commands.rs:13` | `get_agents(conn, None, 100, 0)` | 无需修改 |

API 行为完全兼容，无破坏性变更。

## 总结

修复正确、安全、无破坏性。唯一建议是将 count 和 list 查询的参数向量拆分以避免传递多余参数（优化建议，非阻塞项）。
