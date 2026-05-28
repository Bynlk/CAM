# Phase 1 测试报告: 首次安装与启动体验

**测试时间**: 2026-05-28
**测试环境**: Windows 11, Desktop Server (localhost:3900)

---

## 测试结果汇总

| 用例编号 | 用例名称 | 结果 | 备注 |
|---------|---------|------|------|
| 1.1.6 | /health 服务器就绪 | PASS | 返回 `{"status":"ok","timestamp":...}` |
| 1.1.7 | /api/config 配置端点 | PASS | 返回 port=3900, bind=127.0.0.1, token 正确 |
| 1.1.8 | cam-auto-hook 标记检查 | PASS | 3 个事件(PreToolUse/PostToolUse/Stop)各有 1 条 cam-auto-hook 条目 |
| 1.1.9 | Hook POST 地址和 token | PASS | port=3900, token 与 ~/.cam/token 一致 |
| 1.1.10 | Hook command 格式 | PASS | 使用 `node -e` + http.request POST 到 /api/hook |
| 1.2.7 | 端口一致性 | PASS | ~/.cam/port=3900, 服务器实际监听 3900 |
| 1.3.1-1.3.4 | 进程自动检测 | PASS | 检测到 4 个 Claude Code 进程(PID 364/10980/15140/11428) |
| 1.3.6 | /api/agents 返回格式 | PASS | 返回 `{agents:[...], total:N}` 格式，包含完整字段 |
| 1.4.1 | 空状态处理 | SKIP | 当前有 11 个 Agent，无法验证空状态 |

**通过: 8 / 失败: 0 / 跳过: 1**

---

## 详细结果

### 1.1.6 /health 服务器就绪

```
GET /health
Response: {"status":"ok","timestamp":1779981323864}
```

**结果**: PASS - 服务器正常响应，返回状态 ok 和时间戳。

### 1.1.7 /api/config 配置端点

```
GET /api/config
Response: {"bind":"127.0.0.1","port":3900,"token":"67e5c814..."}
```

**结果**: PASS - 返回正确的端口、绑定地址和 token。

### 1.1.8 cam-auto-hook 标记检查

在 `~/.claude/settings.json` 中找到 3 条带 `cam-auto-hook: true` 标记的 hook：
- PreToolUse
- PostToolUse
- Stop

**结果**: PASS - 三个关键事件均已正确配置。

**附注**: 发现每个事件还有 1 条不带标记的重复 hook（Bug #3, P2）。

### 1.1.9 Hook POST 地址和 token 验证

所有 3 条 cam-auto-hook 的 command 中：
- `hostname:'localhost'` -- 正确
- `port:3900` -- 与 ~/.cam/port 一致
- `Bearer 67e5c814...` -- 与 ~/.cam/token 一致
- `path:'/api/hook'` -- 正确

**结果**: PASS

### 1.1.10 Hook command 格式

格式为 `node -e "..."` 的内联 Node.js 脚本，通过 stdin 读取 JSON 数据，使用 http.request POST 到服务器。超时设置为 5 秒。

**结果**: PASS

### 1.2.7 端口一致性

- `~/.cam/port` 内容: `3900`
- `GET http://localhost:3900/health` 响应: OK

**结果**: PASS

### 1.3.1-1.3.4 进程自动检测

检测到 4 个活跃的 Claude Code 进程：

| Agent ID | PID | 状态 | 消息数 | 当前工具 |
|----------|-----|------|--------|---------|
| detected-364 | 364 | RUNNING | 0 | - |
| detected-10980 | 10980 | RUNNING | 0 | - |
| detected-15140 | 15140 | RUNNING | 0 | - |
| detected-11428 | 11428 | RUNNING | 2 | Read |

**结果**: PASS - 进程检测功能正常工作。

**附注**: detected-11428 的 projectPath 为 `"\\\\.\\pipe\\"`（Bug #4, P2）。

### 1.3.6 /api/agents 接口返回格式

返回格式：
```json
{
  "agents": [
    {
      "id": "detected-11428",
      "name": "Claude Code (PID 11428)",
      "status": "RUNNING",
      "projectPath": "\\\\.\\pipe\\",
      "lastHeartbeat": 1779981337526,
      "createdAt": 1779957922371,
      "updatedAt": 1779981337526,
      "lastMessage": { "content": null, "toolName": "Read", "eventType": "tool_result" },
      "messageCount": 2,
      "currentTool": "Read",
      "runningSince": 1779981337526
    }
  ],
  "total": 4
}
```

**结果**: PASS - 字段完整，camelCase 格式正确。

### 1.4.1 空状态处理

当前环境有 11 个 Agent（4 个 detected + 7 个测试残留），无法验证无 Agent 时的空状态。

**结果**: SKIP - 需要清空数据库或在全新环境测试。

---

## 发现的 Bug

| Bug # | 严重程度 | 标题 |
|-------|---------|------|
| 1 | P0 | Auth Middleware 完全失效 - 所有 API 端点无需认证 |
| 2 | P1 | get_agents 存在 SQL 注入风险 |
| 3 | P2 | ~/.claude/settings.json 中存在重复的 CAM Hook 条目 |
| 4 | P2 | projectPath 返回异常值 "\\.\pipe\" |
