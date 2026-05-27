# CAM API Specification

Base URL: `http://localhost:3000`

All endpoints require `Authorization: Bearer <CAM_TOKEN>` header (except /health).

## Health Check

### GET /health

Response:
```json
{ "status": "ok", "timestamp": 1716900000000 }
```

## Agents

### POST /api/agents/register

Register a new agent or update existing.

Request:
```json
{
  "id": "agent-001",
  "name": "Backend Refactor",
  "projectPath": "/path/to/project"
}
```

Response (201):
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

List all agents with pagination.

Query params: `?status=RUNNING&limit=20&offset=0`

Response:
```json
{
  "agents": [...],
  "total": 5
}
```

### GET /api/agents/:id/messages

Get message history with cursor pagination.

Query params: `?before=1716900000000&limit=50`

Response:
```json
{
  "messages": [...],
  "hasMore": true
}
```

## Hooks

### POST /api/hook

Receive Claude Code hook events.

Request:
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

Events: `tool_use`, `tool_result`, `thinking_start`, `thinking_delta`, `thinking_end`, `text_start`, `text_delta`, `complete`, `error`

## SSE Stream

### GET /api/stream?agentId=:id

Server-Sent Events stream. Optional `agentId` filter.

Event format:
```
event: agent_update
data: {"agentId":"agent-001","status":"RUNNING","timestamp":1716900000000}

event: message
data: {"agentId":"agent-001","type":"tool_use","content":"...","timestamp":1716900000000}

: ping
```

## Devices

### POST /api/devices/register

Register FCM device token.

Request:
```json
{
  "token": "fcm-device-token-here",
  "platform": "android"
}
```

Response (201):
```json
{
  "registered": true
}
```
