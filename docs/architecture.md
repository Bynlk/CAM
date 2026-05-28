# CAM Architecture

## Deployment Modes

CAM supports two deployment modes with a unified server codebase:

### Mode A: LAN (default)
```
┌─────────────────┐      ┌──────────────────────────┐      ┌─────────────────┐
│  Claude Code    │      │  Node.js Relay Service   │      │  Android/Desktop │
│  CLI Agents     │─────▶│  localhost:3000           │─────▶│  192.168.x.x    │
│  (Hook Events)  │ HTTP │  SQLite + SSE + FCM      │ SSE  │  LAN WiFi       │
└─────────────────┘      └──────────────────────────┘      └─────────────────┘
```

### Mode B: Remote Server
```
┌─────────────────┐      ┌──────────────────────────┐      ┌─────────────────┐
│  Claude Code    │      │  Cloud Server            │      │  Android/Desktop │
│  CLI Agents     │─────▶│  cam.yourdomain.com      │─────▶│  Any Network    │
│  (Hook Events)  │ HTTPS│  Nginx + Node.js + SSL   │ SSE  │  4G/WiFi        │
└─────────────────┘      └──────────────────────────┘      └─────────────────┘
```

## System Overview

```
┌─────────────────┐      ┌──────────────────────────┐      ┌─────────────────┐
│  Claude Code    │      │  Node.js Relay Service   │      │  Android App    │
│  CLI Agents     │─────▶│  Express + SSE + FCM     │─────▶│  Kotlin Compose  │
│  (Hook Events)  │ HTTP │  SQLite Persistence      │ SSE  │  Room + Hilt    │
│                 │◀─────│  Agent State Machine     │◀─────│  Dashboard/Mon  │
└─────────────────┘      └──────────────────────────┘      └─────────────────┘
                                      │
                                      │ SSE + REST
                                      ▼
                             ┌─────────────────┐
                             │  Desktop App    │
                             │  Tauri v2       │
                             │  Rust + TS      │
                             │  Dashboard/Mon  │
                             └─────────────────┘
```

## Data Flow

1. **Hook Events**: Claude Code triggers hooks (PreToolUse, PostToolUse, Stop) → POST /api/hook
2. **State Management**: Agent Manager updates agent state (IDLE→RUNNING→COMPLETED/ERROR)
3. **SSE Broadcast**: Events pushed to all connected SSE clients
4. **FCM Push**: On complete/error, push notification sent via Firebase
5. **Android Display**: Dashboard shows agent cards, Monitor shows message stream

## Agent State Machine

```
IDLE ──▶ RUNNING ──▶ COMPLETED
  │         │            │
  │         ▼            ▼
  │      RETRYING     IDLE
  │         │
  ▼         ▼
ERROR ◀─────┘
```

## Key Components

### Server
- **Agent Manager**: State machine, CRUD, heartbeat monitoring
- **SSE Server**: Real-time event broadcasting with per-agent filtering
- **Hook Parser**: Parses Claude Code hook payloads
- **FCM Service**: Push notifications for mobile
- **SQLite**: Persistent storage for agents and messages

### Android
- **Dashboard**: Agent card grid with status indicators
- **Monitor**: Full-screen message stream with thinking/tool animations
- **SSE Client**: OkHttp EventSource with exponential backoff
- **Room Cache**: Offline-first local storage
- **FCM Receiver**: Background push notification handling
