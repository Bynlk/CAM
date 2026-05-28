# Bug #2: get_agents 存在 SQL 注入风险

## 基本信息
- **发现时间**: 2026-05-28
- **测试阶段**: Phase 4 - 筛选功能
- **测试用例**: 4.2.1 - 状态筛选参数验证
- **严重程度**: P1

## 重现步骤
1. 发送 `GET /api/agents?status='; DROP TABLE agents;--`
2. 观察 SQL 执行行为

## 预期结果
status 参数应通过参数化查询传递，不应直接拼接进 SQL

## 实际结果
status 参数通过 `format!()` 直接拼接进 SQL 字符串，存在 SQL 注入风险。

## 相关代码
- 文件: `desktop/src-tauri/src/server/agent.rs`
- 行号: 322-342

```rust
// agent.rs 第 322-329 行
let (where_clause, count_sql, list_sql) = if let Some(s) = status {
    (
        format!(" WHERE status = '{}' ", s),  // 直接拼接！
        format!("SELECT COUNT(*) FROM agents WHERE status = '{}'", s),  // 直接拼接！
        format!(
            "SELECT ... FROM agents WHERE status = '{}' ORDER BY ...",  // 直接拼接！
            s, limit, offset
        ),
    )
```

## 修复建议

使用 rusqlite 的参数化查询：

```rust
pub fn get_agents(
    conn: &Connection,
    status: Option<&str>,
    limit: i64,
    offset: i64,
) -> Result<AgentListResult, String> {
    let (count_sql, list_sql) = if status.is_some() {
        (
            "SELECT COUNT(*) FROM agents WHERE status = ?1",
            "SELECT id, name, status, project_path, last_heartbeat, created_at, updated_at
             FROM agents WHERE status = ?1 ORDER BY updated_at DESC LIMIT ?2 OFFSET ?3",
        )
    } else {
        (
            "SELECT COUNT(*) FROM agents",
            "SELECT id, name, status, project_path, last_heartbeat, created_at, updated_at
             FROM agents ORDER BY updated_at DESC LIMIT ?1 OFFSET ?2",
        )
    };
    // 使用 params![] 宏传递参数
}
```

注：由于 rusqlite 的参数化查询需要固定参数数量，建议将有/无 status 的情况分开处理，或使用 `dyn ToSql` 动态参数。
