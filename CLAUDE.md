# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

CAM (Claude Agent Monitor) monitors Claude Code CLI agents in real-time. Claude Code hooks send HTTP events to a relay service, which broadcasts them via SSE to desktop and Android clients.

## Repository Structure

- `server/` — Node.js + Express relay service (standalone deployment)
- `desktop/` — Tauri v2 desktop app with embedded HTTP server (single-exe)
- `android/` — Kotlin + Jetpack Compose Android app
- `docs/` — Architecture docs, API spec, optimization plans

## Build & Dev Commands

### Desktop (Tauri v2)
```bash
cd desktop
npm run tauri dev          # Dev mode (Vite + Rust hot reload)
npm run tauri build        # Production build (MSI/NSIS)
npm run build              # Frontend only (tsc && vite build)
npx tsc --noEmit           # Type check
```

### Desktop Rust
```bash
cd desktop/src-tauri
cargo test                 # Run all Rust tests
cargo clippy -- -D warnings # Lint
cargo check                # Quick compile check
```

### Server (Node.js)
```bash
cd server
npm start                  # Production
npm run dev                # Dev with --watch
npm test                   # Jest tests
npm run lint               # ESLint
```

## Architecture

### Data Flow
```
Claude Code CLI --hook--> POST /api/hook --> Server parses event
  --> Updates agent state in SQLite
  --> Broadcasts via SSE (tokio::sync::broadcast)
  --> Desktop/Android clients receive real-time updates
```

### Desktop: Embedded Server Architecture
The desktop app embeds an axum HTTP server (port 3900, auto-fallback to 3910). No separate Node.js server needed.

Key Rust modules (`desktop/src-tauri/src/server/`):
- `app.rs` — Axum router, port binding (3900-3910)
- `routes.rs` — HTTP handlers (health, agents, messages, stream, hooks)
- `agent.rs` — Agent state machine, heartbeat (30s timeout), message CRUD
- `hooks.rs` — Hook event parser (PreToolUse/PostToolUse/Stop)
- `hook_setup.rs` — Writes/removes hooks in `~/.claude/settings.json` (uses `cam-auto-hook` marker)
- `detect.rs` — Detects running Claude Code processes (PowerShell on Windows, pgrep on Unix)
- `broadcast.rs` — SSE broadcast via `tokio::sync::broadcast`
- `auth.rs` — Bearer token middleware

Key frontend files (`desktop/src/`):
- `api.ts` — HTTP client to embedded server (`getBaseUrl()` for dynamic port)
- `events.ts` — SSE subscription via `EventSource`
- `components/app.ts` — App init: connect server → subscribe SSE → route to dashboard
- `components/dashboard.ts` — Agent grid with 10s polling + SSE real-time updates

### Agent State Machine
```
IDLE -> RUNNING -> COMPLETED -> IDLE
         |   |          (terminal)
         v   v
      RETRYING  ERROR
         |        (terminal)
         v
      RUNNING / ERROR
```

### Hook Lifecycle
- On desktop launch: auto-configures hooks in `~/.claude/settings.json`
- On desktop close: removes only CAM hooks (preserves other hooks via `cam-auto-hook` marker)
- Hooks use `node -e` to POST events to `localhost:3900/api/hook`

### Process Detection
- Runs on startup (3s delay) and every 20s thereafter
- Windows: PowerShell `Get-CimInstance Win32_Process` (handles UTF-16 LE output)
- Detected agents get ID `detected-{pid}`, heartbeat refreshed each rescan cycle
- Stale detected agents (PID no longer running) are cleaned up automatically

### Token & Auth
- Auto-generated on first launch, stored at `~/.cam/token`
- Config endpoint (`/api/config`) and SSE stream (`/api/stream`) are public (no auth)
- All other API endpoints require `Authorization: Bearer <token>` header

## Coding Conventions

- **TypeScript**: strict mode, all functions have return type annotations
- **Rust**: snake_case, use `tracing` for logging (not `println`)
- **CSS**: use CSS variables (`var(--xxx)`), no hardcoded colors
- **Naming**: TS camelCase, Rust snake_case, CSS kebab-case
- **Commit format**: `<type>(<scope>): <description>` — type: feat/fix/style/test/chore, scope: server/desktop/android/root
- **Language**: Project team communicates in Chinese (zh-CN)

## Testing

```bash
# Server tests
cd server && npm test

# Desktop Rust tests
cd desktop/src-tauri && cargo test

# Desktop type check
cd desktop && npx tsc --noEmit
```

## Key Paths

- Database: `~/.cam-desktop/cam.db` (SQLite, WAL mode)
- Token: `~/.cam/token`
- Settings: `~/.cam-desktop/settings.json`
- Claude hooks config: `~/.claude/settings.json`
- Port file: `~/.cam/port`
