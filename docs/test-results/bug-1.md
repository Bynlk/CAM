# Bug #1: Auth Middleware 完全失效 - 所有 API 端点无需认证即可访问

## 基本信息
- **发现时间**: 2026-05-28
- **测试阶段**: Phase 1 - 冷启动验证 / Phase 4 - API 响应格式
- **测试用例**: 6.4.1 - API 认证验证
- **严重程度**: P0

## 重现步骤
1. 不带 Authorization header 直接访问 `GET /api/agents`
2. 观察返回结果

## 预期结果
应返回 HTTP 401 Unauthorized，拒绝未认证请求

## 实际结果
返回 HTTP 200，正常返回所有 Agent 数据。认证完全被绕过。

## 相关代码
- 文件: `desktop/src-tauri/src/server/auth.rs`
- 行号: 23-33

## 根因分析

`auth_middleware` 函数从 `req.extensions()` 获取 `expected_token`（第 24-28 行），但**没有任何代码将 token 注入到 request extensions 中**。因此 `expected_token` 始终为空字符串，第 30-33 行的逻辑 `if expected_token.is_empty() { return Ok(next.run(req).await); }` 导致所有请求直接放行。

```rust
// auth.rs 第 23-33 行
let expected_token = req
    .extensions()
    .get::<String>()
    .cloned()
    .unwrap_or_default();

if expected_token.is_empty() {
    // No token configured, allow all  <-- 所有请求走到这里
    return Ok(next.run(req).await);
}
```

## 修复建议

在 `app.rs` 的 `build_router` 中，通过 axum 的 Extension layer 将 token 注入到请求中：

```rust
use axum::Extension;

pub fn build_router(state: ServerState) -> Router {
    let token = state.token.clone();
    // ...
    Router::new()
        // ... routes ...
        .layer(middleware::from_fn(auth_middleware))
        .layer(Extension(token))  // 注入 token 到 extensions
        .layer(cors)
        .with_state(state)
}
```

或者改用 axum 的 `FromRef` trait 从 State 中提取 token。
