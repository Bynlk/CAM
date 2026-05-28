# Fix Report: Bug #2

## Bug 摘要
`get_agents` 函数存在 SQL 注入风险 — `status`、`limit`、`offset` 参数通过 `format!()` 直接拼接进 SQL 字符串。

## 根因分析
在 `desktop/src-tauri/src/server/agent.rs` 的 `get_agents` 函数中，原始代码使用 `format!()` 将参数直接拼接进 SQL：
- `status`: `format!(" WHERE status = '{}' ", s)`
- `limit`/`offset`: `format!("... LIMIT {} OFFSET {}", limit, offset)`

这允许恶意输入通过 `status` 参数注入任意 SQL 代码。

## 修复方案
使用 rusqlite 参数化查询替代 `format!()` 拼接：
- 有 status 时: `WHERE status = ?1` + `LIMIT ?2 OFFSET ?3`，参数通过 `vec![Box::new(s), Box::new(limit), Box::new(offset)]` 传递
- 无 status 时: `LIMIT ?1 OFFSET ?2`，参数通过 `vec![Box::new(limit), Box::new(offset)]` 传递
- 使用 `rusqlite::params_from_iter()` 统一传递参数

## 修改的文件
| 文件 | 修改内容 |
|------|----------|
| `desktop/src-tauri/src/server/agent.rs` | `get_agents` 函数：移除 `format!()` 拼接，改用参数化查询 |

## 验证结果
- [x] cargo check 通过
- [x] cargo clippy 无新增警告（已有警告均为其他文件的预存问题）

## 影响范围
仅影响 `get_agents` 函数，该函数用于 `/api/agents` 列表接口。修复后：
- SQL 注入风险消除
- 查询语义不变，行为完全兼容
- `get_agent`、`update_status`、`heartbeat` 等其他函数已使用参数化查询，无需修改
