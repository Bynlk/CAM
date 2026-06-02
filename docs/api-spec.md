# CAM API 规范

基础 URL: `http://localhost:3000`

所有端点需要 `Authorization: Bearer <CAM_TOKEN>` 请求头（`/health` 除外）。

## 健康检查

### GET /health

响应：
```json
{ "status": "ok", "timestamp": 1716900000000 }
```

## Agent 管理

### POST /api/agents/register

注册新 Agent 或更新已有 Agent。

请求：
```json
{
  "id": "agent-001",
  "name": "Backend Refactor",
  "projectPath": "/path/to/project"
}
```

响应 (201)：
```json
{
  "id": "agent-001",
  "name": "Backend Refactor",
  "status": "IDLE",
  "projectPath": "/path/to/project",
  "lastHeartbeat": 1716900000000
}
```

### GET /api/agents

分页获取所有 Agent 列表。

查询参数：`?status=RUNNING&limit=20&offset=0`

响应：
```json
{
  "agents": [...],
  "total": 5
}
```

### GET /api/agents/:id/messages

使用游标分页获取消息历史。

查询参数：`?before=1716900000000&limit=50`

响应：
```json
{
  "messages": [...],
  "hasMore": true
}
```

## Hook 事件

### POST /api/hook

接收 Claude Code Hook 事件。

请求：
```json
{
  "agentId": "agent-001",
  "event": "tool_use",
  "data": {
    "tool": "bash",
    "input": { "command": "npm test" }
  }
}
```

事件类型：`tool_use`、`tool_result`、`thinking_start`、`thinking_delta`、`thinking_end`、`text_start`、`text_delta`、`complete`、`error`

## SSE 流

### GET /api/stream?agentId=:id

Server-Sent Events 事件流。可选 `agentId` 过滤参数。

事件格式：
```
event: agent_update
data: {"agentId":"agent-001","status":"RUNNING","timestamp":1716900000000}

event: message
data: {"agentId":"agent-001","type":"tool_use","content":"...","timestamp":1716900000000}

: ping
```

## 设备注册

### POST /api/devices/register

注册 FCM 设备令牌。

请求：
```json
{
  "token": "fcm-device-token-here",
  "platform": "android"
}
```

响应 (201)：
```json
{
  "registered": true
}
```
