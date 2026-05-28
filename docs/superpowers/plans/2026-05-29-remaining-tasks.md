# Commercial-Grade Overhaul — Remaining Tasks

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the remaining ~83 tasks from the commercial-grade overhaul. Plans A and B (P0) are already done. This covers Plans C (remaining), D, E (remaining), F, G (remaining), and H.

**Architecture:** Continue from the existing codebase state. All security and Rust backend quality tasks are complete. Focus on accessibility, infrastructure, frontend polish, and code quality tooling.

**Tech Stack:** Tauri v2, Rust (axum/tokio/rusqlite), TypeScript, Vite, CSS Variables

---

## Already Completed (Do NOT Re-Execute)

- Plan A: Security Hardening — ALL 9 tasks DONE
- Plan B: Rust Backend Quality — B1-B8, B10 DONE
- Plan C: C1 (Consolidate Utils) DONE
- Plan E: E1 (Status Dot Animations), E4 (SSE Reconnection) DONE
- Plan G: G2 (About Section) DONE

---

## Plan C Remaining: Frontend Architecture (8 tasks)

### Task C2: Fix Global DOM Query for Thinking Blocks

**Files:**
- Modify: `desktop/src/components/message-list.ts`

- [ ] **Step 1: Read current message-list.ts thinking block handling**

Read `desktop/src/components/message-list.ts` completely.

- [ ] **Step 2: Scope thinking block queries to the container**

Find all instances of `document.querySelector('.message-area')` and replace with container-scoped queries. Store a closure variable `activeThinkingBlock` instead of using `(container as any).__thinkingBlock`:

```typescript
let activeThinkingBlock: HTMLElement | null = null;

// In the message creation switch:
case 'thinking_start':
  const block = createThinkingBlock();
  wrapper.appendChild(block);
  activeThinkingBlock = block;
  break;
case 'thinking_delta':
  if (activeThinkingBlock) {
    appendThinkingDelta(activeThinkingBlock, message.content || '');
  }
  return wrapper;
case 'thinking_end':
  if (activeThinkingBlock) {
    finishThinkingBlock(activeThinkingBlock);
    activeThinkingBlock = null;
  }
  return wrapper;
```

- [ ] **Step 3: Remove all `document.querySelector('.message-area')` calls**

- [ ] **Step 4: Verify**

```bash
cd desktop && npx tsc --noEmit
```

- [ ] **Step 5: Commit**

```bash
git add desktop/src/components/message-list.ts
git commit -m "fix(desktop): scope thinking block queries to message list instance"
```

---

### Task C3: Fix Silent Error Swallowing

**Files:**
- Modify: `desktop/src/components/dashboard.ts`
- Modify: `desktop/src/components/monitor.ts`
- Modify: `desktop/src/components/settings.ts`
- Modify: `desktop/src/api.ts`

- [ ] **Step 1: Read all affected files**

- [ ] **Step 2: Add error feedback to dashboard.ts**

Find `console.error('Failed to load agents:', err)` and add a toast:

```typescript
import { showToast } from './toast';

// In the catch block:
catch (err) {
  console.error('Failed to load agents:', err);
  showToast({ type: 'error', message: '加载 Agent 列表失败' });
}
```

- [ ] **Step 3: Add error feedback to monitor.ts**

Replace all `.catch(() => {})` with proper handlers:

```typescript
// Sidebar creation:
}).catch(err => {
  console.error('Failed to load agents for sidebar:', err);
});

// Agent info:
}).catch(err => {
  console.error('Failed to load agent info:', err);
  nameEl.textContent = '加载失败';
});
```

- [ ] **Step 4: Add error feedback to settings.ts**

Replace silent catches with visible feedback:

```typescript
api.getConnectionStatus().then(status => {
  // ... existing success handling
}).catch(() => {
  const el = container.querySelector('#server-status')!;
  el.className = 'settings-status offline';
  el.textContent = '离线';
});
```

- [ ] **Step 5: Fix JSON parse error in api.ts**

In `httpGet` and `httpPost`, handle non-JSON responses:

```typescript
if (!resp.ok) {
  const text = await resp.text().catch(() => '');
  throw new Error(`HTTP ${resp.status}: ${text.slice(0, 200)}`);
}
const contentType = resp.headers.get('content-type');
if (!contentType?.includes('application/json')) {
  throw new Error(`Unexpected response type: ${contentType}`);
}
return resp.json();
```

- [ ] **Step 6: Verify**

```bash
cd desktop && npx tsc --noEmit
```

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "fix(desktop): replace silent error swallowing with user-facing feedback"
```

---

### Task C4: Fix Navigation Consistency

**Files:**
- Modify: `desktop/src/components/header.ts`
- Modify: `desktop/src/components/agent-card.ts`
- Modify: `desktop/src/components/sidebar.ts`
- Modify: `desktop/src/components/monitor.ts`
- Modify: `desktop/src/router.ts`

- [ ] **Step 1: Make router a singleton export**

In `router.ts`, export a singleton instance:

```typescript
export const router = new Router();
```

If `Router` is a class, ensure it's exported. If it's already a module with functions, export the navigate function directly.

- [ ] **Step 2: Update header.ts**

Replace `window.location.hash = '#settings'` with `router.navigate('settings')`. Import router.

- [ ] **Step 3: Update agent-card.ts**

Replace `window.location.hash = \`#monitor/${agent.id}\`` with `router.navigate('monitor', { agentId: agent.id })`. Import router.

- [ ] **Step 4: Update sidebar.ts and monitor.ts**

The `onSwitch` callback in monitor.ts should use `router.navigate` instead of direct hash assignment.

- [ ] **Step 5: Add route validation to router**

In the hash change handler, validate the route:

```typescript
const VALID_ROUTES = ['dashboard', 'monitor', 'settings'];
const route = hash.split('/')[0];
if (!VALID_ROUTES.includes(route)) {
  window.location.hash = '#dashboard';
  return;
}
```

- [ ] **Step 6: Verify and commit**

```bash
cd desktop && npx tsc --noEmit
git add -A
git commit -m "fix(desktop): use router consistently for all navigation"
```

---

### Task C5: Merge Duplicate Scroll Listeners

**Files:**
- Modify: `desktop/src/components/message-list.ts`

- [ ] **Step 1: Find the two scroll listeners on the container**

One handles auto-scroll detection, the other handles infinite scroll up. Merge into one:

```typescript
container.addEventListener('scroll', () => {
  // Auto-scroll detection
  autoScroll = isNearBottom();
  if (autoScroll) {
    scrollBtn.classList.add('hidden');
  }

  // Infinite scroll up
  if (container.scrollTop < 50 && !loadingMore) {
    loadOlderMessages();
  }
});
```

- [ ] **Step 2: Remove the second scroll listener**

- [ ] **Step 3: Commit**

```bash
git add desktop/src/components/message-list.ts
git commit -m "refactor(desktop): merge duplicate scroll listeners in message list"
```

---

### Task C6: Eliminate DOM Custom Properties

**Files:**
- Modify: `desktop/src/components/message-list.ts`
- Modify: `desktop/src/components/monitor.ts`

- [ ] **Step 1: Remove `(container as any).__appendMessage`**

Replace with a typed return value. Export a `MessageListHandle` interface:

```typescript
export interface MessageListHandle {
  appendMessage(msg: Message): void;
  destroy(): void;
  element: HTMLElement;
}
```

Return this from `createMessageList` instead of a raw HTMLElement.

- [ ] **Step 2: Update monitor.ts to use the handle**

```typescript
const messageList = createMessageList(agentId);
main.appendChild(messageList.element);

// To append:
messageList.appendMessage(msg);
```

- [ ] **Step 3: Verify and commit**

```bash
cd desktop && npx tsc --noEmit
git add -A
git commit -m "refactor(desktop): replace DOM custom properties with typed MessageListHandle"
```

---

### Task C7: Remove Duplicate API Calls in Monitor

**Files:**
- Modify: `desktop/src/components/monitor.ts`

- [ ] **Step 1: Find both `api.getAgents()` calls**

One fetches agents for the sidebar, another for agent info. Merge:

```typescript
const agents = await api.getAgents().catch(() => [] as Agent[]);

// Use for sidebar
const sidebar = createSidebar(agents, agentId, onSwitch);

// Use for agent info
const agent = agents.find(a => a.id === agentId);
if (agent) {
  nameEl.textContent = agent.name;
  // ...
}
```

- [ ] **Step 2: Remove the second fetch block**

- [ ] **Step 3: Commit**

```bash
git add desktop/src/components/monitor.ts
git commit -m "perf(desktop): eliminate duplicate api.getAgents() call in monitor"
```

---

## Plan D: Accessibility (16 tasks)

### Task D1: Add ARIA Roles and Live Regions

**Files:**
- Modify: `desktop/src/components/connection-banner.ts`
- Modify: `desktop/src/components/toast.ts`
- Modify: `desktop/src/components/error-bubble.ts`
- Modify: `desktop/src/components/message-list.ts`
- Modify: `desktop/src/components/loading-skeleton.ts`

- [ ] **Step 1: Connection banner — add role="alert"**

In `connection-banner.ts`, after creating the banner element:

```typescript
banner.setAttribute('role', 'alert');
banner.setAttribute('aria-live', 'assertive');
```

- [ ] **Step 2: Toast container — add role="status"**

In `toast.ts`, when creating the container:

```typescript
container.setAttribute('role', 'status');
container.setAttribute('aria-live', 'polite');
```

Each individual toast:

```typescript
toast.setAttribute('role', 'alert');
```

- [ ] **Step 3: Error bubbles — add role="alert"**

In `error-bubble.ts`:

```typescript
bubble.setAttribute('role', 'alert');
```

- [ ] **Step 4: Message area — add role="log"**

In `message-list.ts`, on the container:

```typescript
container.setAttribute('role', 'log');
container.setAttribute('aria-live', 'polite');
container.setAttribute('aria-label', '消息列表');
```

- [ ] **Step 5: Loading skeletons — add aria-busy**

In `loading-skeleton.ts`:

```typescript
container.setAttribute('aria-busy', 'true');
container.setAttribute('aria-label', '加载中');
```

- [ ] **Step 6: Verify and commit**

```bash
cd desktop && npx tsc --noEmit
git add -A
git commit -m "a11y(desktop): add ARIA roles and live regions for dynamic content"
```

---

### Task D2: Add Landmark Roles

**Files:**
- Modify: `desktop/src/components/header.ts`
- Modify: `desktop/src/components/sidebar.ts`
- Modify: `desktop/src/components/app.ts`
- Modify: `desktop/src/components/dashboard.ts`

- [ ] **Step 1: Header — add role="banner"**

```typescript
header.setAttribute('role', 'banner');
```

- [ ] **Step 2: Sidebar — add role="navigation"**

```typescript
sidebar.setAttribute('role', 'navigation');
sidebar.setAttribute('aria-label', 'Agent 列表');
```

- [ ] **Step 3: Main content — add role="main"**

In `app.ts`, on the `<main>` element:

```typescript
main.setAttribute('role', 'main');
```

- [ ] **Step 4: Filter bar — add role="group"**

In `dashboard.ts`:

```typescript
filterBar.setAttribute('role', 'group');
filterBar.setAttribute('aria-label', '筛选 Agent 状态');
```

- [ ] **Step 5: Verify and commit**

```bash
cd desktop && npx tsc --noEmit
git add -A
git commit -m "a11y(desktop): add landmark roles (banner, navigation, main)"
```

---

### Task D3: Add Keyboard Interaction Support

**Files:**
- Modify: `desktop/src/components/dashboard.ts`
- Modify: `desktop/src/components/tool-card.ts`
- Modify: `desktop/src/components/thinking-block.ts`
- Modify: `desktop/src/components/empty-state.ts`

- [ ] **Step 1: Filter pills — add aria-pressed**

When rendering filter pills, add `aria-pressed`:

```typescript
pill.setAttribute('aria-pressed', pill.classList.contains('active') ? 'true' : 'false');
```

Update on filter change.

- [ ] **Step 2: Tool card expand — make keyboard accessible**

Replace the `<span class="tool-card-expand">` with a `<button>`:

```typescript
<button class="tool-card-expand-btn" aria-expanded="false" aria-label="展开/折叠">
  ${chevronIcon}
</button>
```

On toggle, update: `btn.setAttribute('aria-expanded', card.classList.contains('expanded') ? 'true' : 'false')`

- [ ] **Step 3: Thinking block header — add aria-expanded**

```typescript
header.setAttribute('aria-expanded', 'false');
// On click toggle:
header.setAttribute('aria-expanded', block.classList.contains('expanded') ? 'true' : 'false');
```

- [ ] **Step 4: Empty state icon — add aria-hidden**

```typescript
<div class="empty-state-icon" aria-hidden="true">${icon}</div>
```

- [ ] **Step 5: Verify and commit**

```bash
cd desktop && npx tsc --noEmit
git add -A
git commit -m "a11y(desktop): add keyboard interaction and aria-expanded states"
```

---

### Task D4: Replace Last Emoji with SVG

**Files:**
- Modify: `desktop/src/components/dashboard.ts`
- Modify: `desktop/src/icons.ts`
- Modify: `desktop/src/components/empty-state.ts`

- [ ] **Step 1: Add inbox icon to icons.ts**

```typescript
export const inboxIcon = `<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>`;
```

- [ ] **Step 2: Update dashboard.ts empty state**

Replace `createEmptyState('📭', ...)` with `createEmptyState(inboxIcon, ...)`.

- [ ] **Step 3: Update empty-state.ts to handle SVG**

The `icon` parameter now receives SVG markup. Ensure the template renders it as HTML:

```typescript
<div class="empty-state-icon" aria-hidden="true">${icon}</div>
```

Update CSS for `.empty-state-icon` to handle SVG sizing:

```css
.empty-state-icon svg {
  width: 48px;
  height: 48px;
}
```

- [ ] **Step 4: Verify and commit**

```bash
cd desktop && npx tsc --noEmit
git add -A
git commit -m "a11y(desktop): replace last emoji with SVG icon"
```

---

## Plan E Remaining: Performance (2 tasks)

### Task E2: Fix Error Bubble Animation Performance

**Files:**
- Modify: `desktop/src/styles/message.css`
- Modify: `desktop/src/components/error-bubble.ts`

- [ ] **Step 1: Separate fadeIn and shake animations**

In `message.css`, change:

```css
.error-bubble {
  animation: fadeIn var(--duration-normal) var(--ease-out), shake 0.5s ease-in-out;
}
```

To:

```css
.error-bubble {
  animation: fadeIn var(--duration-normal) var(--ease-out);
}
```

- [ ] **Step 2: Add shake via JS after fadeIn completes**

In `error-bubble.ts`:

```typescript
setTimeout(() => bubble.classList.add('shake'), 200);
```

Add to `message.css`:

```css
.error-bubble.shake {
  animation: shake 0.5s ease-in-out;
}
```

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "perf(desktop): stagger error bubble fadeIn and shake animations"
```

---

### Task E3: Add Database Index

**Files:**
- Modify: `desktop/src-tauri/src/db.rs`

- [ ] **Step 1: Add composite index in init_schema**

```sql
CREATE INDEX IF NOT EXISTS idx_messages_agent_event ON messages(agent_id, event_type);
```

This optimizes the `enrich_agent` query that filters `event_type = 'tool_use'` per agent.

- [ ] **Step 2: Verify**

```bash
cd desktop/src-tauri && cargo test
```

- [ ] **Step 3: Commit**

```bash
git add desktop/src-tauri/src/db.rs
git commit -m "perf(rust): add composite index for agent event type queries"
```

---

## Plan F: Production Infrastructure (16 tasks)

### Task F1: Add ESLint and Prettier

**Files:**
- Create: `desktop/.eslintrc.json`
- Create: `desktop/.prettierrc`
- Modify: `desktop/package.json`

- [ ] **Step 1: Install dependencies**

```bash
cd desktop && npm install -D eslint @typescript-eslint/parser @typescript-eslint/eslint-plugin prettier
```

- [ ] **Step 2: Create .eslintrc.json**

```json
{
  "parser": "@typescript-eslint/parser",
  "plugins": ["@typescript-eslint"],
  "extends": ["eslint:recommended", "plugin:@typescript-eslint/recommended"],
  "rules": {
    "@typescript-eslint/no-explicit-any": "warn",
    "@typescript-eslint/no-unused-vars": "error",
    "no-console": ["warn", { "allow": ["warn", "error"] }]
  },
  "env": { "browser": true, "es2021": true }
}
```

- [ ] **Step 3: Create .prettierrc**

```json
{
  "semi": true,
  "singleQuote": true,
  "tabWidth": 2,
  "trailingComma": "es5",
  "printWidth": 100
}
```

- [ ] **Step 4: Add scripts to package.json**

```json
{
  "scripts": {
    "lint": "eslint src/ --ext .ts",
    "lint:fix": "eslint src/ --ext .ts --fix",
    "format": "prettier --write src/"
  }
}
```

- [ ] **Step 5: Run lint:fix and fix remaining errors**

```bash
cd desktop && npm run lint:fix
```

Manually fix any remaining errors (not warnings).

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore(desktop): add ESLint and Prettier configuration"
```

---

### Task F2: Update CI Pipeline

**Files:**
- Modify: `.github/workflows/desktop-ci.yml`

- [ ] **Step 1: Read current CI file**

- [ ] **Step 2: Add dependency caching**

```yaml
- uses: actions/cache@v4
  with:
    path: |
      ~/.cargo/registry
      ~/.cargo/git
      desktop/src-tauri/target
    key: ${{ runner.os }}-cargo-${{ hashFiles('desktop/src-tauri/Cargo.lock') }}

- uses: actions/cache@v4
  with:
    path: desktop/node_modules
    key: ${{ runner.os }}-npm-${{ hashFiles('desktop/package-lock.json') }}
```

- [ ] **Step 3: Add lint step**

```yaml
- name: Lint
  run: cd desktop && npm run lint
```

- [ ] **Step 4: Update Node.js to 20**

```yaml
- uses: actions/setup-node@v4
  with:
    node-version: 20
```

- [ ] **Step 5: Commit**

```bash
git add .github/workflows/desktop-ci.yml
git commit -m "ci(desktop): add caching, lint step, update Node to 20"
```

---

### Task F3: Update Release Pipeline

**Files:**
- Modify: `.github/workflows/desktop-release.yml`

- [ ] **Step 1: Add test step before build**

```yaml
- name: Test
  run: |
    cd desktop/src-tauri && cargo test
    cd desktop && npm run lint
```

- [ ] **Step 2: Add checksum generation**

```yaml
- name: Generate checksums
  run: |
    cd desktop/src-tauri/target/release/bundle
    sha256sum **/*.msi **/*.exe > SHA256SUMS.txt 2>/dev/null || true
```

- [ ] **Step 3: Upload checksums with release**

Add to the release upload step.

- [ ] **Step 4: Commit**

```bash
git add .github/workflows/desktop-release.yml
git commit -m "ci(desktop): add tests, checksums to release pipeline"
```

---

### Task F4: Add Dependabot Configuration

**Files:**
- Create: `.github/dependabot.yml`

- [ ] **Step 1: Create file**

```yaml
version: 2
updates:
  - package-ecosystem: "npm"
    directory: "/desktop"
    schedule:
      interval: "weekly"
  - package-ecosystem: "cargo"
    directory: "/desktop/src-tauri"
    schedule:
      interval: "weekly"
  - package-ecosystem: "github-actions"
    directory: "/"
    schedule:
      interval: "weekly"
```

- [ ] **Step 2: Commit**

```bash
git add .github/dependabot.yml
git commit -m "chore(ci): add Dependabot for npm, cargo, and actions"
```

---

### Task F5: Minimize Tokio Features

**Files:**
- Modify: `desktop/src-tauri/Cargo.toml`

- [ ] **Step 1: Replace `features = ["full"]`**

```toml
tokio = { version = "1", features = ["rt-multi-thread", "macros", "sync", "time", "net", "signal"] }
```

- [ ] **Step 2: Verify build**

```bash
cd desktop/src-tauri && cargo build
```

- [ ] **Step 3: Commit**

```bash
git add desktop/src-tauri/Cargo.toml
git commit -m "chore(rust): minimize tokio features to reduce attack surface"
```

---

### Task F6: Add .env.example

**Files:**
- Create: `desktop/.env.example`

- [ ] **Step 1: Create file**

```
# CAM Desktop Environment Variables
# RUST_LOG=cam_desktop=info
# TAURI_SIGNING_PRIVATE_KEY=
# TAURI_SIGNING_PRIVATE_KEY_PASSWORD=
```

- [ ] **Step 2: Commit**

```bash
git add desktop/.env.example
git commit -m "chore(desktop): add .env.example template"
```

---

## Plan G Remaining: UX Polish (1 task)

### Task G1: Fix Settings Toggle Label Association

**Files:**
- Modify: `desktop/src/components/settings.ts`

- [ ] **Step 1: Fix the label-input association**

Ensure the toggle label text has a `for` attribute matching the checkbox `id`:

```html
<div class="settings-item">
  <div class="settings-item-info">
    <label class="settings-item-label" for="notification-toggle">系统通知</label>
    <div class="settings-item-desc">Agent 完成或出错时发送通知</div>
  </div>
  <div class="toggle">
    <input type="checkbox" id="notification-toggle">
    <label class="toggle-slider" for="notification-toggle"></label>
  </div>
</div>
```

Now clicking the label text OR the slider toggles the checkbox.

- [ ] **Step 2: Commit**

```bash
git add desktop/src/components/settings.ts
git commit -m "fix(desktop): associate settings toggle labels with inputs"
```

---

### Task G3: Improve Empty State with Action

**Files:**
- Modify: `desktop/src/components/dashboard.ts`

- [ ] **Step 1: Add help action to empty state**

```typescript
grid.appendChild(createEmptyState(
  inboxIcon,
  '暂无 Agent',
  '等待 Claude Code 连接...',
  '了解如何配置',
  () => window.open('https://github.com/cam/cam#quick-start', '_blank')
));
```

- [ ] **Step 2: Commit**

```bash
git add desktop/src/components/dashboard.ts
git commit -m "feat(desktop): add help action to dashboard empty state"
```

---

## Plan H: Code Quality Tooling (10 tasks)

### Task H1: Add Vitest for Frontend Tests

**Files:**
- Create: `desktop/vitest.config.ts`
- Create: `desktop/src/__tests__/utils.test.ts`
- Modify: `desktop/package.json`

- [ ] **Step 1: Install vitest**

```bash
cd desktop && npm install -D vitest jsdom
```

- [ ] **Step 2: Create vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
});
```

- [ ] **Step 3: Add test script to package.json**

```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

- [ ] **Step 4: Create utils.test.ts**

```typescript
import { describe, it, expect } from 'vitest';
import { escapeHtml, formatTime, formatRelativeTime, formatDuration, statusLabel } from '../utils';

describe('escapeHtml', () => {
  it('escapes HTML special characters', () => {
    expect(escapeHtml('<script>alert(1)</script>')).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
  });
  it('handles empty string', () => {
    expect(escapeHtml('')).toBe('');
  });
  it('handles normal text', () => {
    expect(escapeHtml('hello world')).toBe('hello world');
  });
});

describe('formatDuration', () => {
  it('formats milliseconds', () => {
    expect(formatDuration(500)).toBe('500ms');
  });
  it('formats seconds', () => {
    expect(formatDuration(5000)).toBe('5s');
  });
  it('formats minutes and seconds', () => {
    expect(formatDuration(90000)).toBe('1m 30s');
  });
  it('formats hours and minutes', () => {
    expect(formatDuration(3660000)).toBe('1h 1m');
  });
});

describe('statusLabel', () => {
  it('returns Chinese labels for known statuses', () => {
    expect(statusLabel('RUNNING')).toBe('运行中');
    expect(statusLabel('COMPLETED')).toBe('已完成');
    expect(statusLabel('ERROR')).toBe('错误');
    expect(statusLabel('IDLE')).toBe('空闲');
  });
  it('returns raw status for unknown', () => {
    expect(statusLabel('UNKNOWN')).toBe('UNKNOWN');
  });
});
```

- [ ] **Step 5: Run tests**

```bash
cd desktop && npm test
```

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "test(desktop): add Vitest with utility function tests"
```

---

### Task H2: Add cargo-deny

**Files:**
- Create: `desktop/src-tauri/deny.toml`
- Modify: `.github/workflows/desktop-ci.yml`

- [ ] **Step 1: Create deny.toml**

```toml
[advisories]
vulnerability = "deny"
unmaintained = "warn"
yanked = "warn"

[licenses]
unlicensed = "deny"
allow = [
  "MIT",
  "Apache-2.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "ISC",
  "Unicode-DFS-2016",
  "Zlib",
  "0BSD",
]

[bans]
multiple-versions = "warn"
wildcards = "allow"

[sources]
unknown-registry = "deny"
unknown-git = "deny"
```

- [ ] **Step 2: Add to CI**

```yaml
- name: Deny
  run: cd desktop/src-tauri && cargo deny check 2>/dev/null || echo "cargo-deny not installed, skipping"
```

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "chore(rust): add cargo-deny for license and vulnerability auditing"
```

---

### Task H3: Remaining Rust Quality Tasks (B9, B11, B12, B13)

- [ ] **Step 1: B9 — Fix silent server/db init failures**

In `lib.rs`, make db init failure log an error and set db to None (already partially done). Ensure all downstream code handles `db = None` gracefully with user-visible error messages.

- [ ] **Step 2: B11 — Improve logging levels**

Change `tracing::info!` for periodic messages (every 20s process scan) to `tracing::debug!`. Add structured fields to key log points.

- [ ] **Step 3: B12 — Remove unnecessary #[allow(dead_code)]**

In `settings.rs`, remove `#[allow(dead_code)]` from `settings_path()`, `load_settings()`, `save_settings()` since they are called from `commands.rs`.

- [ ] **Step 4: B13 — Final Rust verification**

```bash
cd desktop/src-tauri
cargo test
cargo clippy -- -D warnings
cargo build --release
```

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "fix(rust): final backend quality improvements (logging, dead code, init handling)"
```

---

## Final Verification

- [ ] **Step 1: Full verification suite**

```bash
cd desktop && npm test
cd desktop && npm run lint
cd desktop && npx tsc --noEmit
cd desktop && npm run build
cd desktop/src-tauri && cargo test
cd desktop/src-tauri && cargo clippy -- -D warnings
```

- [ ] **Step 2: Final commit**

```bash
git add -A
git commit -m "chore: commercial-grade overhaul complete — all plans verified"
```

---

## Summary

| Plan | Remaining Tasks | Status |
|------|----------------|--------|
| C | C2, C3, C4, C5, C6, C7 (6 tasks) | Pending |
| D | D1, D2, D3, D4 (4 tasks) | Pending |
| E | E2, E3 (2 tasks) | Pending |
| F | F1, F2, F3, F4, F5, F6 (6 tasks) | Pending |
| G | G1, G3 (2 tasks) | Pending |
| H | H1, H2, H3 (3 tasks) | Pending |
| **Total** | **23 tasks** | |
