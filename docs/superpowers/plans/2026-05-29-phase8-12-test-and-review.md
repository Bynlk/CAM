# Phase 8-12 UI 测试 + 全面代码审查 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the remaining 53 test cases (Phases 8-12) covering settings UI, notifications, security, database integrity, and real workflow scenarios. Then perform a comprehensive code review of the entire desktop codebase (Rust + TypeScript + CSS) and fix all discovered issues.

**Architecture:** Phases 1-7 already passed (120+ cases, 98% pass rate, 5 bugs fixed). The frontend was just overhauled (15 CSS files, 15+ components refactored). This plan tests the new UI code and reviews everything for correctness, security, and quality.

**Tech Stack:** Tauri v2, Rust (axum/tokio/rusqlite), TypeScript, Vite, CSS Variables

---

## Phase 8: Settings Page UI (10 cases, ~45min)

**Files under test:**
- `desktop/src/components/settings.ts`
- `desktop/src/styles/settings.css`
- `desktop/src-tauri/src/commands.rs` (save_settings_cmd, load_settings_cmd)
- `desktop/src-tauri/src/settings.rs`

- [ ] **8.1 Settings page renders correctly**

1. Launch app via `cd desktop && npm run tauri dev`
2. Click settings gear icon in header OR press Ctrl+3
3. Verify: page loads without errors, three sections visible (服务器状态, 通知, 手机配对)
4. Verify: all CSS variables render correctly (no raw `var(--xxx)` text visible)
5. Verify: no inline `style.cssText` in DOM (all styling via CSS classes)

Check: Open DevTools (F12) → Elements tab → inspect settings container → confirm class-based styling only

- [ ] **8.2 Server status indicator**

1. On settings page, check "服务器状态" section
2. Verify: shows "运行中" with green badge when embedded server is running
3. Verify: shows "localhost:3900" (or actual port) in description
4. If server is down: verify shows "离线" with red badge

- [ ] **8.3 Notification toggle**

1. On settings page, find "系统通知" toggle under 通知 section
2. Verify: toggle renders as a styled switch (not a raw checkbox)
3. Click toggle to OFF position
4. Verify: toast appears saying "设置已保存"
5. Click toggle back to ON
6. Verify: toast appears again
7. Close and reopen settings page → verify toggle state persisted

- [ ] **8.4 Phone pairing QR code**

1. On settings page, scroll to "手机配对" section
2. Verify: QR code renders as a canvas element (not broken image)
3. Verify: hint text "使用 CAM Android 扫码连接" visible below QR
4. Click "手动连接信息" details/summary
5. Verify: connection info expands showing address, port, token

- [ ] **8.5 Settings page dark mode**

1. Switch system to dark mode (Windows Settings → Personalization → Colors → Dark)
2. Navigate to settings page
3. Verify: all text readable, backgrounds dark, borders visible
4. Verify: toggle switch, badges, QR code all render correctly in dark mode
5. Verify: no hard-coded light-mode colors (no white backgrounds bleeding through)

- [ ] **8.6 Settings keyboard navigation**

1. Tab through settings page elements
2. Verify: focus ring visible on toggle, details summary, back button
3. Verify: Enter/Space toggles the notification switch
4. Verify: focus order is logical (top to bottom, left to right)

- [ ] **8.7 Settings responsive layout**

1. Resize window to minimum width (~400px)
2. Verify: settings sections stack properly, no horizontal overflow
3. Verify: QR code scales down without breaking layout
4. Verify: toggle and text don't overlap

- [ ] **8.8 Settings error handling**

1. If possible, simulate server being down (kill embedded server)
2. Navigate to settings
3. Verify: server status shows "离线" gracefully (no crash or uncaught error)
4. Verify: notification toggle still works (persists locally)

- [ ] **8.9 Settings version display**

1. Scroll to bottom of settings page
2. Verify: "CAM Desktop v1.0.0" version text visible
3. Verify: centered, subdued color (not prominent)

- [ ] **8.10 Settings commit**

```bash
git add -A
git commit -m "test(desktop): Phase 8 settings page UI verification"
```

---

## Phase 9: Notification System (7 cases, ~30min)

**Files under test:**
- `desktop/src/components/toast.ts`
- `desktop/src/styles/toast.css`
- `desktop/src/events.ts`
- `desktop/src/components/app.ts`
- `desktop/src-tauri/src/commands.rs` (send_notification)

- [ ] **9.1 Toast notification renders**

1. Open DevTools console
2. Run: `showToast({ type: 'success', message: '测试成功' })`
3. Verify: toast appears top-right with green styling, check icon
4. Verify: auto-dismisses after ~3 seconds
5. Repeat with `type: 'error'` (red), `type: 'warning'` (yellow), `type: 'info'` (blue)

- [ ] **9.2 Toast dismiss on click**

1. Trigger a toast notification
2. Click the X close button on the toast
3. Verify: toast disappears immediately (no waiting for auto-dismiss)

- [ ] **9.3 Toast max 3 limit**

1. Trigger 4+ toasts rapidly via console:
```js
showToast({ type: 'info', message: '1' })
showToast({ type: 'info', message: '2' })
showToast({ type: 'info', message: '3' })
showToast({ type: 'info', message: '4' })
```
2. Verify: only 3 toasts visible at most
3. Verify: oldest toast removed first

- [ ] **9.4 Toast dark mode**

1. Switch to dark mode
2. Trigger toasts of all types
3. Verify: backgrounds use dark semantic colors (not white)
4. Verify: text and icons readable

- [ ] **9.5 Agent completion notification**

1. Start a Claude Code agent that will complete
2. Wait for agent status to change to COMPLETED
3. Verify: desktop OS notification appears (Windows toast notification)
4. Verify: notification contains agent name and "已完成" text

- [ ] **9.6 Agent error notification**

1. Trigger an agent error condition (or simulate via API)
2. Verify: desktop OS notification appears with "出现错误" text
3. Verify: in-app toast also appears

- [ ] **9.7 Notification dedup**

1. If same agent sends multiple rapid status changes
2. Verify: notifications don't spam (max 1 notification per agent within a short window)

- [ ] **9.8 Notification commit**

```bash
git add -A
git commit -m "test(desktop): Phase 9 notification system verification"
```

---

## Phase 10: Security (12 cases, ~30min)

**Files under test:**
- `desktop/src-tauri/src/auth.rs`
- `desktop/src-tauri/src/server/auth.rs`
- `desktop/src/components/message-bubble.ts`
- `desktop/src/components/tool-card.ts`
- `desktop/src/components/error-bubble.ts`
- `desktop/src/utils.ts`
- `desktop/src-tauri/tauri.conf.json`

- [ ] **10.1 Token file permissions**

1. Check token file at `~/.cam/token`
2. Verify: file exists and contains a non-empty string
3. Verify: token is at least 32 characters (sufficient entropy)
4. On Windows: verify file is readable only by current user (icacls check)

```bash
icacls "%USERPROFILE%\.cam\token"
```

- [ ] **10.2 API auth required**

1. Make unauthenticated request to protected endpoint:
```bash
curl http://localhost:3900/api/agents
```
2. Verify: returns 401 Unauthorized
3. Make request with wrong token:
```bash
curl -H "Authorization: Bearer wrong-token" http://localhost:3900/api/agents
```
4. Verify: returns 403 Forbidden

- [ ] **10.3 Public endpoints work without auth**

1. Request config endpoint:
```bash
curl http://localhost:3900/api/config
```
2. Verify: returns 200 with port info (no auth needed)
3. Open SSE stream:
```bash
curl http://localhost:3900/api/stream
```
4. Verify: connection established (no auth needed)

- [ ] **10.4 XSS in message bubbles**

1. Send a message with HTML/script content via hook:
```bash
curl -X POST http://localhost:3900/api/hook -H "Content-Type: application/json" -d '{"agentId":"test","event":"text_delta","data":{"content":"<script>alert(1)</script><img src=x onerror=alert(2)>"}}'
```
2. Navigate to monitor view for that agent
3. Verify: HTML tags are escaped, displayed as literal text, no alert dialogs

- [ ] **10.5 XSS in tool cards**

1. Send a tool_use event with malicious toolName:
```bash
curl -X POST http://localhost:3900/api/hook -H "Content-Type: application/json" -d '{"agentId":"test","event":"PreToolUse","data":{"tool_name":"<img src=x onerror=alert(1)>","input":"{}"}}'
```
2. Verify: tool name rendered as escaped text, no script execution

- [ ] **10.6 XSS in agent names**

1. Register an agent with HTML in name:
```bash
curl -X POST http://localhost:3900/api/agents/register -H "Authorization: Bearer <token>" -H "Content-Type: application/json" -d '{"name":"<b>bold</b> agent","id":"xss-test"}'
```
2. Check dashboard
3. Verify: name shows as literal `<b>bold</b> agent`, not bold text

- [ ] **10.7 CSP status**

1. Read `desktop/src-tauri/tauri.conf.json`
2. Check if `"csp"` is null or set
3. Document current CSP status (known: currently null/disabled)
4. Note: this is acceptable for localhost-only app but should be documented

- [ ] **10.8 Input sanitization — large payloads**

1. Send a hook event with 100KB+ content:
```bash
python -c "print('A'*100000)" | curl -X POST http://localhost:3900/api/hook -H "Content-Type: application/json" -d @- --data '{"agentId":"test","event":"text_delta","data":{"content":"'$(python -c "print('A'*100000)")'"}}'
```
2. Verify: server handles gracefully (truncates or accepts, no crash)
3. Verify: UI displays truncated content with "[内容已截断]" marker

- [ ] **10.9 Input sanitization — SQL injection attempts**

1. Try SQL injection in agent ID:
```bash
curl "http://localhost:3900/api/agents/messages?agentId=' OR 1=1--"
```
2. Verify: no data leak, returns empty or error (not all messages)
3. Verify: server logs show no SQL error

- [ ] **10.10 Rate limiting check**

1. Send 100 rapid requests to /api/hook:
```bash
for i in $(seq 1 100); do curl -s -X POST http://localhost:3900/api/hook -H "Content-Type: application/json" -d '{"agentId":"test","event":"text_delta","data":{"content":"test"}}' & done; wait
```
2. Verify: server doesn't crash
3. Verify: all requests processed or gracefully rejected

- [ ] **10.11 Path traversal check**

1. Try path traversal in agent ID:
```bash
curl "http://localhost:3900/api/agents/../../etc/passwd/messages"
```
2. Verify: returns 404 or 400, not file contents

- [ ] **10.12 Security commit**

```bash
git add -A
git commit -m "test(desktop): Phase 10 security verification"
```

---

## Phase 11: Database Integrity (10 cases, ~30min)

**Files under test:**
- `desktop/src-tauri/src/db.rs`
- `desktop/src-tauri/src/server/agent.rs`
- `desktop/src-tauri/src/lib.rs`

- [ ] **11.1 Database file created**

1. Delete `~/.cam-desktop/cam.db` if exists
2. Launch app
3. Verify: `cam.db` file created in `~/.cam-desktop/`
4. Verify: file is valid SQLite (not empty or corrupt)

```bash
sqlite3 ~/.cam-desktop/cam.db ".tables"
```

- [ ] **11.2 WAL mode enabled**

1. Check journal mode:
```bash
sqlite3 ~/.cam-desktop/cam.db "PRAGMA journal_mode;"
```
2. Verify: returns "wal"

- [ ] **11.3 Agent data persists across restart**

1. Register an agent via API
2. Close the desktop app
3. Reopen the app
4. Call GET /api/agents
5. Verify: previously registered agent still present

- [ ] **11.4 Message data persists across restart**

1. Send several hook events to create messages
2. Close and reopen app
3. Call GET /api/agents/:id/messages
4. Verify: all messages still present with correct content and timestamps

- [ ] **11.5 Agent status resets on restart**

1. Have an agent in RUNNING state
2. Close app (simulating crash)
3. Reopen app
4. Verify: agent status is reset to IDLE or ERROR (not stuck in RUNNING)

- [ ] **11.6 Concurrent message writes**

1. Send 50 rapid hook events for the same agent:
```bash
for i in $(seq 1 50); do
  curl -s -X POST http://localhost:3900/api/hook \
    -H "Content-Type: application/json" \
    -d "{\"agentId\":\"concurrent-test\",\"event\":\"text_delta\",\"data\":{\"content\":\"msg-$i\"}}" &
done
wait
```
2. Verify: all 50 messages stored (GET messages returns 50+)
3. Verify: messages are in correct order (by timestamp)

- [ ] **11.7 Large message truncation**

1. Send a message with 64KB content
2. Verify: stored in DB (possibly truncated at 32KB limit)
3. Verify: retrieval works without error
4. Verify: UI shows truncation marker if applicable

- [ ] **11.8 Database integrity check**

```bash
sqlite3 ~/.cam-desktop/cam.db "PRAGMA integrity_check;"
```
1. Verify: returns "ok"

- [ ] **11.9 Message cleanup works**

1. Check if hourly cleanup is configured in `lib.rs`
2. Verify: old messages (if any exist beyond retention period) are cleaned up
3. Verify: agent records are not deleted (only messages)

- [ ] **11.10 Database commit**

```bash
git add -A
git commit -m "test(desktop): Phase 11 database integrity verification"
```

---

## Phase 12: Real Workflow Simulation (14 cases, ~1hr)

**Files under test:** Full stack integration

- [ ] **12.1 Full agent lifecycle — happy path**

1. Start a real Claude Code session with CAM hooks configured
2. Verify: agent appears on dashboard with RUNNING status
3. Verify: messages stream in real-time in monitor view
4. Wait for agent to complete
5. Verify: status transitions RUNNING → COMPLETED
6. Verify: dashboard updates without refresh
7. Verify: notification sent

- [ ] **12.2 Multi-agent concurrent**

1. Start 2+ Claude Code sessions simultaneously
2. Verify: each agent gets a separate card on dashboard
3. Verify: each agent's monitor view shows only its messages
4. Verify: sidebar in monitor view lists all agents
5. Verify: switching agents in sidebar works

- [ ] **12.3 Agent crash recovery**

1. Start a Claude Code session
2. Kill the Claude Code process (simulate crash)
3. Wait 30+ seconds for heartbeat timeout
4. Verify: agent status changes to ERROR
5. Verify: error notification sent
6. Start a new Claude Code session
7. Verify: new agent appears, old agent stays as ERROR

- [ ] **12.4 SSE reconnection**

1. Start monitoring an agent
2. Disconnect network briefly (disable WiFi for 5 seconds)
3. Reconnect network
4. Verify: connection banner appears during disconnect
5. Verify: connection banner disappears after reconnect
6. Verify: messages resume streaming
7. Verify: no duplicate messages

- [ ] **12.5 Dashboard filter and sort**

1. Have agents in different states (RUNNING, COMPLETED, ERROR, IDLE)
2. Click each filter pill (全部, 运行中, 已完成, 错误, 空闲)
3. Verify: correct agents shown for each filter
4. Verify: filter counts update correctly
5. Verify: RUNNING agents appear first in "全部" view

- [ ] **12.6 Monitor view message types**

1. Observe a running agent's monitor view
2. Verify: thinking blocks render with collapse/expand
3. Verify: tool call cards show with blue border, collapsible JSON
4. Verify: tool result cards show with green border
5. Verify: text messages render as bubbles
6. Verify: error messages render with red styling and shake animation

- [ ] **12.7 Copy to clipboard**

1. In monitor view, find a tool card
2. Click the copy button on tool call card
3. Verify: button shows checkmark briefly
4. Paste in notepad
5. Verify: JSON content copied correctly
6. Repeat for tool result card

- [ ] **12.8 Scroll behavior**

1. In monitor view with 100+ messages
2. Scroll up to view history
3. Verify: "新消息" floating button appears
4. Scroll back down
5. Verify: button disappears, auto-scroll resumes
6. Scroll to very top
7. Verify: older messages load (infinite scroll up)

- [ ] **12.9 Keyboard shortcuts**

1. Press Ctrl+1 → verify navigates to dashboard
2. Press Ctrl+2 → verify navigates to monitor (or shows "select agent" state)
3. Press Ctrl+3 → verify navigates to settings
4. On agent card, press Enter → verify navigates to monitor
5. On sidebar item, press Enter → verify switches agent

- [ ] **12.10 Dark mode toggle**

1. Switch Windows to dark mode
2. Verify: entire app theme changes (header, cards, messages, settings)
3. Verify: no white backgrounds or unreadable text
4. Verify: status dots, animations still work
5. Switch back to light mode
6. Verify: everything reverts cleanly

- [ ] **12.11 Window state persistence**

1. Move and resize the app window
2. Close the app
3. Reopen the app
4. Verify: window position and size restored
5. Note: check if `window_state.rs` functions are actually wired (known: all marked `#[allow(dead_code)]`)

- [ ] **12.12 Process detection**

1. Start a Claude Code CLI session (without CAM hooks)
2. Wait 20+ seconds for process scan
3. Verify: detected agent appears on dashboard with "detected-{pid}" ID
4. Kill the CLI process
5. Wait for next scan cycle
6. Verify: detected agent removed from dashboard

- [ ] **12.13 Hook setup and cleanup**

1. Check `~/.claude/settings.json` before launching CAM
2. Launch CAM desktop app
3. Verify: CAM hooks added to settings.json with `cam-auto-hook` marker
4. Close CAM app
5. Verify: CAM hooks removed, other hooks preserved
6. Verify: `cam-auto-hook` marker entries cleaned up

- [ ] **12.14 Real workflow commit**

```bash
git add -A
git commit -m "test(desktop): Phase 12 real workflow simulation complete"
```

---

## Phase 13: Comprehensive Code Review

- [ ] **13.1 TypeScript frontend review**

Review all files in `desktop/src/` for:
- Type safety: no `any` types without justification
- Event listener leaks: all `document.addEventListener` have matching cleanup
- DOM manipulation safety: null checks before `querySelector` results
- Error boundaries: try/catch around async operations
- CSS class usage: no remaining `style.cssText` inline styles
- Accessibility: `aria-label`, `role`, `tabindex` on interactive elements
- Dark mode: no hard-coded hex colors, all via CSS variables

- [ ] **13.2 Rust backend review**

Review all files in `desktop/src-tauri/src/` for:
- `#[allow(dead_code)]`: identify which are actually unused vs. wired but falsely flagged
- Error handling: no `unwrap()` in production code (tests OK)
- SQL injection: all queries use parameterized statements
- Thread safety: `Arc<Mutex<>>` patterns correct
- Memory leaks: proper cleanup of SSE connections, timers
- Logging: tracing used consistently (no `println`)

- [ ] **13.3 CSS review**

Review all files in `desktop/src/styles/` for:
- Variable usage: all colors reference CSS variables, no hard-coded hex
- Dark mode completeness: every light-mode color has a dark-mode override
- Responsive: media queries for key breakpoints (768px, 1200px)
- Animation performance: only `transform` and `opacity` in animations (avoid layout thrash)
- Unused styles: CSS classes that are defined but never used in TS

- [ ] **13.4 Configuration review**

Review:
- `desktop/src-tauri/tauri.conf.json`: window config, CSP, permissions
- `desktop/package.json`: dependencies, scripts
- `desktop/tsconfig.json`: strict mode, paths
- `desktop/vite.config.ts`: build config, aliases

- [ ] **13.5 Generate fix tasks**

For each issue found in 13.1-13.4, create a fix with:
- File path and line number
- Issue description
- Severity (P0/P1/P2/P3)
- Fix code

- [ ] **13.6 Apply all fixes**

Apply P0 and P1 fixes immediately. P2 and P3 in a single batch commit.

- [ ] **13.7 Final verification**

```bash
cd desktop && npx tsc --noEmit
cd desktop/src-tauri && cargo test
cd desktop/src-tauri && cargo clippy -- -D warnings
cd desktop && npm run build
```

- [ ] **13.8 Review commit**

```bash
git add -A
git commit -m "fix(desktop): code review fixes — type safety, dead code, dark mode, accessibility"
```

---

## Final Report

- [ ] **Generate test report**

Create `docs/test-results/phase8-12-report.md` with:
- Test results per phase (pass/fail/skip)
- Bugs discovered and fixed
- Code review findings and resolutions
- Remaining known issues
- Overall assessment

- [ ] **Final commit**

```bash
git add -A
git commit -m "docs(test): Phase 8-12 test report and code review results"
```

---

## Summary

| Phase | Scope | Cases | Est. Time |
|-------|-------|-------|-----------|
| 8 | Settings page UI | 10 | 45min |
| 9 | Notification system | 7 | 30min |
| 10 | Security | 12 | 30min |
| 11 | Database integrity | 10 | 30min |
| 12 | Real workflow | 14 | 1hr |
| 13 | Code review + fixes | 8 | 1hr |
| **Total** | | **61** | **~4.5hr** |
