# CAM API 规范

基础 URL: `http://localhost:3900`

所有端点需要 `Authorization: Bearer <CAM_TOKEN>` 请求头（`/health`、`/api/config`、`/api/connect-info`、`/api/stream` 除外）。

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

### GET /api/agents/:id

获取单个 Agent 详情。

响应：
```json
{
  "id": "agent-001",
  "name": "Backend Refactor",
  "status": "RUNNING",
  "projectPath": "/path/to/project",
  "lastHeartbeat": 1716900000000,
  "createdAt": 1716900000000,
  "updatedAt": 1716900000000,
  "currentTool": "bash",
  "messageCount": 42,
  "runningSince": 1716900000000,
  "lastMessage": { "content": "...", "toolName": "bash", "eventType": "tool_use" }
}
```

### POST /api/agents/:id/heartbeat

刷新 Agent 心跳。

响应 (200)：Agent 对象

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

### GET /api/stream?token=:token&agentId=:id

Server-Sent Events 事件流。`token` 为必填认证参数（EventSource 无法发送 headers）。可选 `agentId` 过滤参数。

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

## 配置

### GET /api/config（公开）

获取服务器配置（无需认证）。

响应：
```json
{
  "port": 3900,
  "bind": "127.0.0.1"
}
```

### GET /api/connect-info（公开）

获取连接信息（用于 QR 码生成，无需认证）。

响应：
```json
{
  "url": "http://192.168.1.100:3900",
  "version": "1.0"
}
```

## Hooks 管理

### POST /api/hooks/setup

自动配置 Claude Code hooks。

### POST /api/hooks/cleanup

移除 CAM 配置的 Claude Code hooks。
