# Phase 4 测试报告: Dashboard UI 完整交互

**测试时间**: 2026-05-28
**测试环境**: Windows 11, Desktop Server (localhost:3900)

---

## 测试结果汇总

| 用例编号 | 用例名称 | 结果 | 备注 |
|---------|---------|------|------|
| 4.1.11 | messageCount 字段 | PASS | detected-11428 返回 messageCount=2，与 /api/agents/:id/messages 一致 |
| 4.1.12 | lastMessage 字段 | PASS | 返回 {content, toolName, eventType} 结构 |
| 4.1.14 | Agent 名称格式 | PASS | detected-* 格式为 "Claude Code (PID {pid})" |
| 4.2.1 | 状态筛选 - RUNNING | PASS | 返回 4 个 RUNNING 状态的 Agent |
| 4.2.2 | 状态筛选 - IDLE | PASS | 返回 0 个（当前无 IDLE Agent） |
| 4.2.3 | 状态筛选 - COMPLETED | PASS | 返回 0 个（当前无 COMPLETED Agent） |
| 4.2.4 | 状态筛选 - ERROR | PASS | 返回 7 个 ERROR 状态的 Agent |
| 4.2.5 | 状态筛选 - RETRYING | PASS | 返回 0 个（当前无 RETRYING Agent） |
| 4.3.1 | 默认排序 | PASS | 按 updatedAt DESC 排序 |
| 6.4.1 | /health 响应格式 | PASS | {status, timestamp} |
| 6.4.2 | /api/config 响应格式 | PASS | {port, token, bind} |
| 6.4.3 | /api/agents 响应格式 | PASS | {agents:[], total} |
| 6.4.4 | /api/agents/:id 响应格式 | PASS | 完整 Agent 对象 |
| 6.4.5 | /api/agents/:id/messages 响应格式 | PASS | {messages:[], hasMore} |
| 6.4.6 | /api/hook POST 响应格式 | PASS | 返回 HTTP 201 + MessageRow 对象 |
| 6.4.7 | /api/stream SSE 响应格式 | PASS | Content-Type: text/event-stream |

**通过: 16 / 失败: 0 / 跳过: 0**

---

## 详细结果

### 4.1.11 messageCount 字段

```
GET /api/agents/detected-11428
Response: { "messageCount": 2 }

GET /api/agents/detected-11428/messages
Response: { "messages": [...2 items...], "hasMore": false }
```

**结果**: PASS - messageCount 与实际消息数一致。

### 4.1.12 lastMessage 字段

```
GET /api/agents/detected-11428
Response: {
  "lastMessage": {
    "content": null,
    "toolName": "Read",
    "eventType": "tool_result"
  }
}
```

**结果**: PASS - lastMessage 包含 content、toolName、eventType 三个字段。content 为 null（tool_result 类型通常无文本内容）。

### 4.1.14 Agent 名称格式

- detected-364: "Claude Code (PID 364)"
- detected-10980: "Claude Code (PID 10980)"
- detected-11428: "Claude Code (PID 11428)"

**结果**: PASS - 名称格式一致，包含 PID。

### 4.2.1-4.2.5 状态筛选

| 筛选参数 | 返回数量 | 预期 |
|---------|---------|------|
| status=RUNNING | 4 | 正确（4 个 detected 进程） |
| status=IDLE | 0 | 正确 |
| status=COMPLETED | 0 | 正确（测试残留的 COMPLETED agent 在上次查询中存在，本次为 0） |
| status=ERROR | 7 | 正确（7 个测试残留 agent） |
| status=RETRYING | 0 | 正确 |
| status=INVALID_STATUS | 0 | 返回空列表而非错误 |

**结果**: PASS - 所有状态筛选均正常工作。

**附注**: 无效状态参数返回空列表而非 400 错误，属于设计选择（可接受）。

### 4.3.1 默认排序

Agent 列表按 `updatedAt DESC` 排序，最近更新的 Agent 排在前面。

**结果**: PASS

### 6.4.1 /health 响应格式

```json
{ "status": "ok", "timestamp": 1779981323864 }
```

**结果**: PASS

### 6.4.2 /api/config 响应格式

```json
{ "bind": "127.0.0.1", "port": 3900, "token": "67e5c814..." }
```

**结果**: PASS - 包含 port、token、bind 三个字段。

### 6.4.3 /api/agents 响应格式

```json
{ "agents": [...], "total": 11 }
```

**结果**: PASS - 包含 agents 数组和 total 计数。

### 6.4.4 /api/agents/:id 响应格式

返回完整的 AgentWithStats 对象，包含所有必需字段。

**结果**: PASS

### 6.4.5 /api/agents/:id/messages 响应格式

```json
{
  "messages": [
    {
      "id": "e9b06b8f-...",
      "agentId": "detected-11428",
      "eventType": "tool_use",
      "content": null,
      "toolName": "Read",
      "toolInput": "{\"file_path\":\"/test.rs\"}",
      "toolResult": null,
      "timestamp": 1779973455167,
      "truncated": false
    }
  ],
  "hasMore": false
}
```

**结果**: PASS - 消息按时间 ASC 排序，包含所有字段。

### 6.4.6 /api/hook POST 响应格式

```
POST /api/hook
Body: {"agentId":"detected-11428","event":"PreToolUse","data":{"tool_name":"Read","tool_input":{"file_path":"/test.rs"}}}
Response: HTTP 201
{
  "agentId": "detected-11428",
  "eventType": "tool_use",
  "id": "70d3b73b-...",
  "timestamp": 1779981652232,
  "toolInput": "{\"file_path\":\"/test.rs\"}",
  "toolName": "Read",
  "toolResult": null,
  "truncated": false
}
```

**结果**: PASS

### 6.4.7 /api/stream SSE 响应格式

```
GET /api/stream
Response: HTTP 200, Content-Type: text/event-stream
```

**结果**: PASS - 正确返回 SSE 流。

---

## 附加测试: 认证验证

| 测试 | 预期 | 实际 | 结果 |
|------|------|------|------|
| GET /api/agents 无 auth | 401 | 200 (数据泄露) | FAIL (Bug #1) |
| GET /api/config 无 auth | 200 | 200 | PASS |
| GET /health 无 auth | 200 | 200 | PASS |
| GET /api/stream 无 auth | 200 | 200 | PASS |
| GET /api/agents/:id 不存在 | 404 | 404 | PASS |

---

## 发现的 Bug

| Bug # | 严重程度 | 标题 | 阶段 |
|-------|---------|------|------|
| 1 | P0 | Auth Middleware 完全失效 | Phase 1 + Phase 4 |
| 2 | P1 | get_agents SQL 注入风险 | Phase 4 |

注：Bug #3 和 #4 在 Phase 1 报告中记录。
