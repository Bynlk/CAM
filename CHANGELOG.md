# Changelog

All notable changes to CAM (Claude Agent Monitor) will be documented in this file.

## [1.2.0] - 2026-05-28

### Features

#### Server - Remote Deployment
- CAM_BIND environment variable for configurable listen address (default 127.0.0.1)
- CAM_CORS environment variable for origin whitelist (default *)
- Rate limiting middleware (60 req/min) auto-enabled in remote mode
- Dockerfile with Alpine Node 18 base
- docker-compose.yml with persistent volumes
- Remote deployment guide with Nginx reverse proxy and SSL
- One-command deploy script (scripts/deploy-remote.sh)

### Fixes

#### Desktop
- Fix snake_case warnings in Tauri commands (agentId, serverUrl)
- Add camelCase serde rename to Settings struct for JS interop
- Initialize SQLite database on startup (was None, causing silent failures)
- Remove debug println statements from SSE module

#### Server
- Convert agent and message API responses to camelCase for client compatibility
- Handle text_delta and thinking_start/end events in hook parser
- Extract data.content for Notification events

### CI/CD
- GitHub Actions workflows for Desktop CI and Release (Windows)

## [1.0.0] - 2026-05-28

### Features

#### Server
- SQLite schema for agents and messages tables
- Agent manager with CRUD and state machine (IDLE → RUNNING → COMPLETED/ERROR)
- REST API: POST /api/agents/register, GET /api/agents, GET /api/agents/:id/messages
- SSE server with per-agent subscription filter and 15s heartbeat ping
- Heartbeat mechanism with 30s timeout detection
- Claude Code hook parser for stream-json events
- Hooks config generator for ~/.claude/settings.json
- Message truncation strategy (32KB limit)
- Bearer token auth middleware
- Firebase Admin SDK integration for FCM push notifications
- Device registration endpoint for FCM token storage
- FCM push triggered on complete and error events
- PM2 ecosystem config for Windows autostart
- node-windows service installer script

#### Android
- MVVM package structure with Hilt dependency injection
- Room database with Agent and Message entities
- Retrofit and OkHttp with auth interceptor
- SSE client with exponential backoff reconnect (1s → 2s → 4s → 8s → 30s max)
- AgentRepository with Room and remote sync
- DashboardViewModel with agent list state
- AgentCard UI component with animated status dot
- StatusDot with breathing and flash animations
- DashboardScreen with real-time agent grid
- Dark/light theme with Material 3 dynamic color support
- ForegroundService for SSE keep-alive on screen lock
- Settings screen with server URL and token configuration
- MonitorViewModel with message stream state
- MessageBubble component for text messages
- ThinkingBlock with collapse and Claude spinner animation
- CustomSpinner with gradient arc Canvas drawing
- ToolCallCard and ToolResultCard components (collapsible)
- MessageList LazyColumn with auto-scroll
- Collapsible sidebar with agent switcher
- Room history loading with SSE subscription on screen enter
- Large message truncation in UI (32KB limit)
- Message list pagination for 500+ messages
- FCM token registration on app launch
- FCM foreground and background notification handling
- Deep link from notification to agent monitor screen
- mDNS auto-discovery for server on local network
- Release signing configuration with ProGuard rules

### Tests
- Unit tests for agent state machine transitions (19 tests)
- Integration tests for SSE broadcast (8 tests)
- Stress test for 5 concurrent agents (3 tests)

### Fixes
- CompileSdk updated to 35 for dependency compatibility
- PullToRefreshBox compatibility with Compose BOM 2024.06
- Message ordering race condition under high load
- SSE reconnect loop when auth token is invalid

### CI/CD
- GitHub Actions workflow for server lint and test
- GitHub Actions workflow for android build check

### Documentation
- Architecture diagram and API specification
- Windows setup guide for service installation
- This CHANGELOG
