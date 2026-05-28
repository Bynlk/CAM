# Fix Report: Bug #1

## Bug 摘要
Auth middleware 完全失效 — 所有受保护的 API 端点无需 Bearer token 即可访问。

## 根因分析
`auth_middleware` 从 `req.extensions()` 读取 `String` 类型的 `expected_token`（auth.rs 第 24-28 行），但 `build_router` 中没有任何代码将 token 注入到请求的 extensions 中。因此 `expected_token` 始终为空字符串，middleware 在第 30-33 行直接放行所有请求。

## 修复方案
在 `build_router` 中添加 axum 的 `Extension` layer，将 `state.token` 注入到请求 extensions 中。该 layer 放置在 `auth_middleware` layer 之前（axum 的 layer 执行顺序为后添加的先执行），确保 auth middleware 读取时 token 已存在。

## 修改的文件
| 文件 | 修改内容 |
|------|----------|
| `desktop/src-tauri/src/server/app.rs` | 1. 在 import 中添加 `Extension`；2. 在 `auth_middleware` layer 后添加 `.layer(Extension(state.token.clone()))`（第 36 行）|

具体变更：
- **第 2 行**: `use axum::{Router, ...}` 改为 `use axum::{Extension, Router, ...}`
- **第 36 行**: 新增 `.layer(Extension(state.token.clone()))`，位于 `.layer(middleware::from_fn(auth_middleware))` 和 `.layer(cors)` 之间

Layer 执行顺序（洋葱模型，从外到内）：
1. `cors` — 处理 CORS preflight
2. `Extension(token)` — 将 token 注入 `req.extensions()`
3. `auth_middleware` — 从 `req.extensions()` 读取 token 并校验 Authorization header

## 验证结果
- [x] cargo check 通过
- [x] cargo clippy 无新增警告（9 个 clippy 错误均为其他文件的 pre-existing 问题，与本次修改无关）

## 影响范围
- **功能影响**: 修复后所有受保护的 API 端点需要正确的 `Authorization: Bearer <token>` header 才能访问
- **公开端点不受影响**: `/health`、`/api/config`、`/api/connect-info`、`/api/stream` 在 middleware 中被显式跳过，不受此次修改影响
- **无 token 配置场景**: 当 `expected_token` 为空字符串时（第 30-33 行），middleware 仍会放行，保持向后兼容
- **风险评估**: 低风险，纯 additive 修改，不改变已有逻辑
