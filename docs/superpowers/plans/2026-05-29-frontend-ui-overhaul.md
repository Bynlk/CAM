# Frontend UI Overhaul Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform the CAM desktop frontend from a rough prototype with inline styles and no state management into a polished, maintainable UI with proper design system, reactive state, smooth interactions, and complete dark mode support.

**Architecture:** Introduce a lightweight reactive store (`store.ts`) for centralized state, extract all inline styles into CSS class-based component stylesheets, replace emoji with inline SVG icons, and add smooth CSS transitions throughout. The refactor preserves the existing factory-function component pattern (no framework migration) while dramatically improving code quality and visual polish.

**Tech Stack:** TypeScript, Vite, CSS Variables, CSS custom properties for theming, no new dependencies

---

## File Structure

### New files to create:
- `desktop/src/store.ts` — Reactive state store (agents, connection, filters)
- `desktop/src/icons.ts` — Inline SVG icon library (replaces emoji)
- `desktop/src/styles/icons.css` — Icon sizing/alignment utilities
- `desktop/src/styles/header.css` — Header component styles
- `desktop/src/styles/sidebar.css` — Sidebar component styles
- `desktop/src/styles/agent-card.css` — Agent card component styles
- `desktop/src/styles/message.css` — Message bubble, thinking block, tool card, error bubble styles
- `desktop/src/styles/toast.css` — Toast notification styles
- `desktop/src/styles/settings.css` — Settings page styles
- `desktop/src/styles/connection-banner.css` — Connection banner styles
- `desktop/src/styles/empty-state.css` — Empty state styles
- `desktop/src/styles/loading-skeleton.css` — Loading skeleton styles
- `desktop/src/styles/transitions.css` — Route transition animations

### Files to modify:
- `desktop/src/styles/variables.css` — Add new design tokens
- `desktop/src/styles/theme.css` — Fix dark mode, add semantic color tokens
- `desktop/src/styles/global.css` — Add focus styles, accessibility
- `desktop/src/styles/dashboard.css` — Expand with filter bar and responsive styles
- `desktop/src/styles/monitor.css` — Expand with message area and responsive styles
- `desktop/src/styles/animations.css` — Add route transition keyframes
- `desktop/src/components/app.ts` — Use store, add route transitions
- `desktop/src/components/header.ts` — CSS classes instead of inline styles, use store
- `desktop/src/components/sidebar.ts` — CSS classes, use store
- `desktop/src/components/dashboard.ts` — CSS classes, use store for filtering
- `desktop/src/components/monitor.ts` — CSS classes, use store
- `desktop/src/components/message-list.ts` — CSS classes, use store
- `desktop/src/components/message-bubble.ts` — CSS classes, SVG icons
- `desktop/src/components/thinking-block.ts` — CSS classes, SVG icons
- `desktop/src/components/tool-card.ts` — CSS classes, SVG icons, copy button
- `desktop/src/components/error-bubble.ts` — CSS classes (fix hard-coded colors)
- `desktop/src/components/agent-card.ts` — CSS classes, use store
- `desktop/src/components/settings.ts` — CSS classes, improved layout
- `desktop/src/components/connection-banner.ts` — CSS classes (fix hard-coded colors)
- `desktop/src/components/status-dot.ts` — CSS classes
- `desktop/src/components/loading-skeleton.ts` — CSS classes
- `desktop/src/components/empty-state.ts` — CSS classes
- `desktop/src/components/toast.ts` — CSS classes (fix hard-coded colors)
- `desktop/src/main.ts` — Import new CSS files
- `desktop/src/api.ts` — No changes needed
- `desktop/src/events.ts` — Use store for dispatching
- `desktop/src/router.ts` — Add transition support
- `desktop/src/types.ts` — Add store-related types

---

## Task 1: Design System Foundation — Variables & Theme

**Files:**
- Modify: `desktop/src/styles/variables.css`
- Modify: `desktop/src/styles/theme.css`
- Modify: `desktop/src/styles/global.css`

- [ ] **Step 1: Expand design tokens in variables.css**

Replace the contents of `desktop/src/styles/variables.css`:

```css
:root {
  /* Spacing scale */
  --space-2xs: 2px;
  --space-xs: 4px;
  --space-sm: 8px;
  --space-md: 16px;
  --space-lg: 24px;
  --space-xl: 32px;
  --space-2xl: 48px;

  /* Border radius */
  --radius-xs: 4px;
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 14px;
  --radius-xl: 20px;
  --radius-full: 9999px;

  /* Typography */
  --font-sans: 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif;
  --font-mono: 'SF Mono', 'Cascadia Code', 'Fira Code', 'JetBrains Mono', monospace;
  --text-xs: 11px;
  --text-sm: 13px;
  --text-base: 14px;
  --text-lg: 16px;
  --text-xl: 20px;
  --text-2xl: 24px;
  --leading-tight: 1.25;
  --leading-normal: 1.5;
  --leading-relaxed: 1.65;
  --weight-normal: 400;
  --weight-medium: 500;
  --weight-semibold: 600;

  /* Shadows */
  --shadow-xs: 0 1px 2px rgba(0, 0, 0, 0.04);
  --shadow-sm: 0 1px 3px rgba(0, 0, 0, 0.06), 0 1px 2px rgba(0, 0, 0, 0.04);
  --shadow-md: 0 4px 6px -1px rgba(0, 0, 0, 0.08), 0 2px 4px -2px rgba(0, 0, 0, 0.05);
  --shadow-lg: 0 10px 15px -3px rgba(0, 0, 0, 0.08), 0 4px 6px -4px rgba(0, 0, 0, 0.04);
  --shadow-xl: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.05);

  /* Transitions */
  --ease-out: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-in-out: cubic-bezier(0.45, 0, 0.55, 1);
  --duration-fast: 120ms;
  --duration-normal: 200ms;
  --duration-slow: 350ms;
  --transition-fast: var(--duration-fast) var(--ease-out);
  --transition-normal: var(--duration-normal) var(--ease-out);
  --transition-slow: var(--duration-slow) var(--ease-out);

  /* Z-index layers */
  --z-sidebar: 10;
  --z-header: 20;
  --z-banner: 25;
  --z-dropdown: 30;
  --z-toast: 50;
  --z-modal: 40;

  /* Layout */
  --header-height: 52px;
  --sidebar-width: 260px;
  --sidebar-collapsed-width: 52px;
  --content-max-width: 1400px;
}
```

- [ ] **Step 2: Fix theme.css with complete dark mode and semantic tokens**

Replace the contents of `desktop/src/styles/theme.css`:

```css
:root {
  /* Background layers */
  --bg-base: #f5f5f7;
  --bg-primary: #ffffff;
  --bg-secondary: #f0f1f3;
  --bg-tertiary: #e8e9ec;
  --bg-elevated: #ffffff;
  --bg-overlay: rgba(0, 0, 0, 0.4);

  /* Surface (cards, panels) */
  --surface-card: #ffffff;
  --surface-card-hover: #f8f9fb;
  --surface-active: #f0f1f3;
  --surface-selected: #eef2ff;

  /* Text */
  --text-primary: #111827;
  --text-secondary: #6b7280;
  --text-tertiary: #9ca3af;
  --text-inverse: #ffffff;
  --text-link: #4f46e5;

  /* Border */
  --border-default: #e5e7eb;
  --border-subtle: #f0f1f3;
  --border-strong: #d1d5db;
  --border-focus: #6366f1;

  /* Accent (indigo) */
  --accent: #6366f1;
  --accent-hover: #4f46e5;
  --accent-active: #4338ca;
  --accent-subtle: #eef2ff;
  --accent-text: #ffffff;

  /* Status colors */
  --status-idle: #22c55e;
  --status-idle-bg: #f0fdf4;
  --status-idle-border: #bbf7d0;
  --status-running: #eab308;
  --status-running-bg: #fefce8;
  --status-running-border: #fef08a;
  --status-retrying: #f97316;
  --status-retrying-bg: #fff7ed;
  --status-retrying-border: #fed7aa;
  --status-completed: #22c55e;
  --status-completed-bg: #f0fdf4;
  --status-completed-border: #bbf7d0;
  --status-error: #ef4444;
  --status-error-bg: #fef2f2;
  --status-error-border: #fecaca;

  /* Semantic colors */
  --info: #3b82f6;
  --info-bg: #eff6ff;
  --info-border: #bfdbfe;
  --success: #22c55e;
  --success-bg: #f0fdf4;
  --success-border: #bbf7d0;
  --warning: #f59e0b;
  --warning-bg: #fffbeb;
  --warning-border: #fde68a;
  --danger: #ef4444;
  --danger-bg: #fef2f2;
  --danger-border: #fecaca;

  /* Message bubbles */
  --bubble-bg: #f0f1f3;
  --bubble-text: #111827;
  --bubble-tool-bg: #f8f9fb;
  --bubble-thinking-bg: #faf5ff;
  --bubble-thinking-border: #e9d5ff;

  /* Tool cards */
  --tool-call-border: #3b82f6;
  --tool-call-bg: #eff6ff;
  --tool-result-border: #22c55e;
  --tool-result-bg: #f0fdf4;

  /* Scrollbar */
  --scrollbar-track: transparent;
  --scrollbar-thumb: rgba(0, 0, 0, 0.15);
  --scrollbar-thumb-hover: rgba(0, 0, 0, 0.25);
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg-base: #0a0a0b;
    --bg-primary: #111113;
    --bg-secondary: #1a1a1e;
    --bg-tertiary: #232328;
    --bg-elevated: #1e1e22;
    --bg-overlay: rgba(0, 0, 0, 0.6);

    --surface-card: #18181c;
    --surface-card-hover: #1f1f24;
    --surface-active: #26262c;
    --surface-selected: #1e1b4b;

    --text-primary: #f3f4f6;
    --text-secondary: #9ca3af;
    --text-tertiary: #6b7280;
    --text-inverse: #111827;
    --text-link: #818cf8;

    --border-default: #2e2e33;
    --border-subtle: #1f1f24;
    --border-strong: #3f3f46;
    --border-focus: #818cf8;

    --accent: #818cf8;
    --accent-hover: #6366f1;
    --accent-active: #4f46e5;
    --accent-subtle: #1e1b4b;
    --accent-text: #ffffff;

    --status-idle-bg: #052e16;
    --status-idle-border: #166534;
    --status-running-bg: #422006;
    --status-running-border: #854d0e;
    --status-retrying-bg: #431407;
    --status-retrying-border: #9a3412;
    --status-completed-bg: #052e16;
    --status-completed-border: #166534;
    --status-error-bg: #450a0a;
    --status-error-border: #991b1b;

    --info-bg: #172554;
    --info-border: #1e40af;
    --success-bg: #052e16;
    --success-border: #166534;
    --warning-bg: #422006;
    --warning-border: #854d0e;
    --danger-bg: #450a0a;
    --danger-border: #991b1b;

    --bubble-bg: #1f1f24;
    --bubble-text: #f3f4f6;
    --bubble-tool-bg: #1a1a2e;
    --bubble-thinking-bg: #1a0b2e;
    --bubble-thinking-border: #3b0764;

    --tool-call-border: #60a5fa;
    --tool-call-bg: #172554;
    --tool-result-border: #4ade80;
    --tool-result-bg: #052e16;

    --scrollbar-thumb: rgba(255, 255, 255, 0.12);
    --scrollbar-thumb-hover: rgba(255, 255, 255, 0.2);

    --shadow-xs: 0 1px 2px rgba(0, 0, 0, 0.2);
    --shadow-sm: 0 1px 3px rgba(0, 0, 0, 0.3), 0 1px 2px rgba(0, 0, 0, 0.2);
    --shadow-md: 0 4px 6px -1px rgba(0, 0, 0, 0.3), 0 2px 4px -2px rgba(0, 0, 0, 0.2);
    --shadow-lg: 0 10px 15px -3px rgba(0, 0, 0, 0.3), 0 4px 6px -4px rgba(0, 0, 0, 0.2);
    --shadow-xl: 0 20px 25px -5px rgba(0, 0, 0, 0.4), 0 8px 10px -6px rgba(0, 0, 0, 0.2);
  }
}
```

- [ ] **Step 3: Add focus styles and accessibility to global.css**

Replace the contents of `desktop/src/styles/global.css`:

```css
*,
*::before,
*::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

html {
  font-family: var(--font-sans);
  font-size: var(--text-base);
  line-height: var(--leading-normal);
  color: var(--text-primary);
  background: var(--bg-base);
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

body {
  overflow: hidden;
  height: 100vh;
}

button {
  font: inherit;
  cursor: pointer;
  border: none;
  background: none;
  color: inherit;
}

a {
  color: var(--text-link);
  text-decoration: none;
}

:focus-visible {
  outline: 2px solid var(--border-focus);
  outline-offset: 2px;
  border-radius: var(--radius-xs);
}

::selection {
  background: var(--accent);
  color: var(--accent-text);
}

::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

::-webkit-scrollbar-track {
  background: var(--scrollbar-track);
}

::-webkit-scrollbar-thumb {
  background: var(--scrollbar-thumb);
  border-radius: var(--radius-full);
}

::-webkit-scrollbar-thumb:hover {
  background: var(--scrollbar-thumb-hover);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
```

- [ ] **Step 4: Verify styles compile**

Run: `cd desktop && npx tsc --noEmit`
Expected: No errors (CSS files are not type-checked but imports should resolve)

- [ ] **Step 5: Commit**

```bash
git add desktop/src/styles/variables.css desktop/src/styles/theme.css desktop/src/styles/global.css
git commit -m "style(desktop): overhaul design tokens, fix dark mode, add accessibility"
```

---

## Task 2: CSS Component Stylesheets — Header & Connection Banner

**Files:**
- Create: `desktop/src/styles/header.css`
- Create: `desktop/src/styles/connection-banner.css`
- Modify: `desktop/src/components/header.ts`
- Modify: `desktop/src/components/connection-banner.ts`

- [ ] **Step 1: Create header.css**

```css
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: var(--header-height);
  padding: 0 var(--space-lg);
  background: var(--bg-primary);
  border-bottom: 1px solid var(--border-default);
  position: relative;
  z-index: var(--z-header);
  user-select: none;
  -webkit-app-region: drag;
}

.header-left {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  -webkit-app-region: no-drag;
}

.header-logo {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
}

.header-logo-icon {
  width: 28px;
  height: 28px;
  color: var(--accent);
}

.header-title {
  font-size: var(--text-lg);
  font-weight: var(--weight-semibold);
  color: var(--text-primary);
  letter-spacing: -0.02em;
}

.header-subtitle {
  font-size: var(--text-sm);
  color: var(--text-tertiary);
  margin-left: var(--space-xs);
}

.header-center {
  display: flex;
  align-items: center;
  gap: var(--space-lg);
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
}

.header-connection {
  display: flex;
  align-items: center;
  gap: var(--space-xs);
  font-size: var(--text-sm);
  color: var(--text-secondary);
  transition: color var(--transition-normal);
}

.header-connection.connected {
  color: var(--success);
}

.header-connection.disconnected {
  color: var(--warning);
}

.header-stats {
  display: flex;
  align-items: center;
  gap: var(--space-md);
}

.header-stat {
  display: flex;
  align-items: center;
  gap: var(--space-2xs);
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  color: var(--text-secondary);
  padding: var(--space-2xs) var(--space-sm);
  border-radius: var(--radius-full);
  background: var(--bg-secondary);
  transition: all var(--transition-normal);
}

.header-stat.running {
  color: var(--status-running);
  background: var(--status-running-bg);
}

.header-stat.completed {
  color: var(--status-completed);
  background: var(--status-completed-bg);
}

.header-stat.error {
  color: var(--status-error);
  background: var(--status-error-bg);
}

.header-stat-count {
  font-variant-numeric: tabular-nums;
}

.header-right {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  -webkit-app-region: no-drag;
}

.header-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
  transition: all var(--transition-fast);
}

.header-btn:hover {
  background: var(--bg-secondary);
  color: var(--text-primary);
}

.header-btn.active {
  background: var(--accent-subtle);
  color: var(--accent);
}

.header-btn svg {
  width: 18px;
  height: 18px;
}
```

- [ ] **Step 2: Create connection-banner.css**

```css
.connection-banner {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-sm);
  padding: var(--space-sm) var(--space-md);
  background: var(--warning-bg);
  border-bottom: 1px solid var(--warning-border);
  color: var(--warning);
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  z-index: var(--z-banner);
  animation: bannerSlideDown var(--duration-slow) var(--ease-out);
}

.connection-banner.hidden {
  display: none;
}

.connection-banner svg {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}

@keyframes bannerSlideDown {
  from {
    transform: translateY(-100%);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}
```

- [ ] **Step 3: Refactor header.ts to use CSS classes**

Read the current file at `desktop/src/components/header.ts`, then replace entirely:

```typescript
import { settingsIcon } from '../icons';

export function createHeader(): HTMLElement {
  const header = document.createElement('header');
  header.className = 'header';
  header.innerHTML = `
    <div class="header-left">
      <div class="header-logo">
        <svg class="header-logo-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="3"/>
          <path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83"/>
        </svg>
        <span class="header-title">CAM</span>
        <span class="header-subtitle">Claude Agent Monitor</span>
      </div>
    </div>
    <div class="header-center">
      <div class="header-connection" id="header-connection">
        <span class="status-dot" id="connection-dot"></span>
        <span id="connection-text">连接中...</span>
      </div>
      <div class="header-stats" id="header-stats"></div>
    </div>
    <div class="header-right">
      <button class="header-btn" id="settings-btn" title="设置" aria-label="设置">
        ${settingsIcon}
      </button>
    </div>
  `;

  const settingsBtn = header.querySelector('#settings-btn') as HTMLButtonElement;
  settingsBtn.addEventListener('click', () => {
    window.location.hash = '#settings';
  });

  return header;
}

export function updateHeaderConnection(status: 'connected' | 'disconnected' | 'reconnecting'): void {
  const el = document.getElementById('header-connection');
  if (!el) return;

  el.className = `header-connection ${status}`;

  const text = document.getElementById('connection-text');
  if (text) {
    text.textContent = status === 'connected' ? '已连接' :
                       status === 'reconnecting' ? '重连中...' : '未连接';
  }
}

export function updateHeaderStats(stats: { running: number; completed: number; error: number }): void {
  const container = document.getElementById('header-stats');
  if (!container) return;

  const items: string[] = [];
  if (stats.running > 0) {
    items.push(`<span class="header-stat running"><span class="header-stat-count">${stats.running}</span> 运行中</span>`);
  }
  if (stats.completed > 0) {
    items.push(`<span class="header-stat completed"><span class="header-stat-count">${stats.completed}</span> 已完成</span>`);
  }
  if (stats.error > 0) {
    items.push(`<span class="header-stat error"><span class="header-stat-count">${stats.error}</span> 错误</span>`);
  }
  container.innerHTML = items.join('');
}
```

- [ ] **Step 4: Refactor connection-banner.ts to use CSS classes**

```typescript
import { alertIcon } from '../icons';

export function createConnectionBanner(): HTMLElement {
  const banner = document.createElement('div');
  banner.className = 'connection-banner hidden';
  banner.id = 'connection-banner';
  banner.innerHTML = `${alertIcon} <span>连接已断开，正在尝试重连...</span>`;
  return banner;
}

export function showConnectionBanner(): void {
  const banner = document.getElementById('connection-banner');
  if (banner) banner.classList.remove('hidden');
}

export function hideConnectionBanner(): void {
  const banner = document.getElementById('connection-banner');
  if (banner) banner.classList.add('hidden');
}
```

- [ ] **Step 5: Type check**

Run: `cd desktop && npx tsc --noEmit`
Expected: No errors (icons.ts doesn't exist yet — if errors appear, they'll be resolved in Task 4)

- [ ] **Step 6: Commit**

```bash
git add desktop/src/styles/header.css desktop/src/styles/connection-banner.css desktop/src/components/header.ts desktop/src/components/connection-banner.ts
git commit -m "style(desktop): refactor header and connection banner to CSS classes"
```

---

## Task 3: CSS Component Stylesheets — Agent Card, Dashboard, Sidebar

**Files:**
- Create: `desktop/src/styles/agent-card.css`
- Create: `desktop/src/styles/sidebar.css`
- Modify: `desktop/src/styles/dashboard.css`
- Modify: `desktop/src/components/agent-card.ts`
- Modify: `desktop/src/components/sidebar.ts`
- Modify: `desktop/src/components/dashboard.ts`

- [ ] **Step 1: Create agent-card.css**

```css
.agent-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
  padding: var(--space-md);
  background: var(--surface-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: all var(--transition-normal);
  position: relative;
  overflow: hidden;
}

.agent-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 3px;
  background: var(--card-accent-color, var(--border-default));
  opacity: 0;
  transition: opacity var(--transition-normal);
}

.agent-card:hover {
  background: var(--surface-card-hover);
  border-color: var(--border-strong);
  box-shadow: var(--shadow-md);
  transform: translateY(-1px);
}

.agent-card:hover::before {
  opacity: 1;
}

.agent-card.status-running {
  --card-accent-color: var(--status-running);
}

.agent-card.status-completed {
  --card-accent-color: var(--status-completed);
}

.agent-card.status-error {
  --card-accent-color: var(--status-error);
}

.agent-card.status-retrying {
  --card-accent-color: var(--status-retrying);
}

.agent-card.status-idle {
  --card-accent-color: var(--status-idle);
}

.agent-card-header {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
}

.agent-card-name {
  font-size: var(--text-base);
  font-weight: var(--weight-semibold);
  color: var(--text-primary);
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.agent-card-status {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2xs);
  font-size: var(--text-xs);
  font-weight: var(--weight-medium);
  padding: 2px var(--space-sm);
  border-radius: var(--radius-full);
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.agent-card-status.idle {
  color: var(--status-idle);
  background: var(--status-idle-bg);
}

.agent-card-status.running {
  color: var(--status-running);
  background: var(--status-running-bg);
}

.agent-card-status.retrying {
  color: var(--status-retrying);
  background: var(--status-retrying-bg);
}

.agent-card-status.completed {
  color: var(--status-completed);
  background: var(--status-completed-bg);
}

.agent-card-status.error {
  color: var(--status-error);
  background: var(--status-error-bg);
}

.agent-card-path {
  font-size: var(--text-xs);
  color: var(--text-tertiary);
  font-family: var(--font-mono);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.agent-card-tool {
  display: flex;
  align-items: center;
  gap: var(--space-xs);
  font-size: var(--text-sm);
  color: var(--text-secondary);
  padding: var(--space-xs) var(--space-sm);
  background: var(--bg-secondary);
  border-radius: var(--radius-sm);
}

.agent-card-tool-icon {
  width: 14px;
  height: 14px;
  color: var(--accent);
  flex-shrink: 0;
}

.agent-card-tool-name {
  font-weight: var(--weight-medium);
  color: var(--text-primary);
}

.agent-card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--text-xs);
  color: var(--text-tertiary);
  padding-top: var(--space-xs);
  border-top: 1px solid var(--border-subtle);
}

.agent-card-stat {
  display: flex;
  align-items: center;
  gap: var(--space-2xs);
}

.agent-card-stat svg {
  width: 12px;
  height: 12px;
}

.agent-card-duration {
  font-variant-numeric: tabular-nums;
}
```

- [ ] **Step 2: Create sidebar.css**

```css
.sidebar {
  display: flex;
  flex-direction: column;
  width: var(--sidebar-width);
  height: 100%;
  background: var(--bg-primary);
  border-right: 1px solid var(--border-default);
  transition: width var(--transition-slow);
  overflow: hidden;
  z-index: var(--z-sidebar);
}

.sidebar.collapsed {
  width: var(--sidebar-collapsed-width);
}

.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-md);
  border-bottom: 1px solid var(--border-subtle);
  min-height: 48px;
}

.sidebar-title {
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  white-space: nowrap;
  overflow: hidden;
}

.sidebar.collapsed .sidebar-title {
  opacity: 0;
  width: 0;
}

.sidebar-toggle {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: var(--radius-sm);
  color: var(--text-tertiary);
  flex-shrink: 0;
  transition: all var(--transition-fast);
}

.sidebar-toggle:hover {
  background: var(--bg-secondary);
  color: var(--text-primary);
}

.sidebar-toggle svg {
  width: 16px;
  height: 16px;
  transition: transform var(--transition-normal);
}

.sidebar.collapsed .sidebar-toggle svg {
  transform: rotate(180deg);
}

.sidebar-list {
  flex: 1;
  overflow-y: auto;
  padding: var(--space-sm);
}

.sidebar-item {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  padding: var(--space-sm) var(--space-md);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: all var(--transition-fast);
  white-space: nowrap;
  overflow: hidden;
}

.sidebar-item:hover {
  background: var(--bg-secondary);
}

.sidebar-item.active {
  background: var(--accent-subtle);
  color: var(--accent);
}

.sidebar-item .status-dot {
  flex-shrink: 0;
}

.sidebar-item-name {
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  overflow: hidden;
  text-overflow: ellipsis;
}

.sidebar.collapsed .sidebar-item-name {
  display: none;
}

.sidebar-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: var(--space-xl);
  text-align: center;
  color: var(--text-tertiary);
  font-size: var(--text-sm);
}
```

- [ ] **Step 3: Expand dashboard.css**

```css
.dashboard {
  padding: var(--space-lg);
  max-width: var(--content-max-width);
  margin: 0 auto;
}

.filter-bar {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  margin-bottom: var(--space-lg);
  flex-wrap: wrap;
}

.filter-pill {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2xs);
  padding: var(--space-xs) var(--space-md);
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  color: var(--text-secondary);
  background: var(--bg-secondary);
  border: 1px solid transparent;
  border-radius: var(--radius-full);
  cursor: pointer;
  transition: all var(--transition-fast);
  user-select: none;
}

.filter-pill:hover {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.filter-pill.active {
  background: var(--accent-subtle);
  color: var(--accent);
  border-color: var(--accent);
}

.filter-pill-count {
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  opacity: 0.7;
}

.dashboard-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: var(--space-md);
}

@media (max-width: 768px) {
  .dashboard {
    padding: var(--space-md);
  }

  .dashboard-grid {
    grid-template-columns: 1fr;
  }
}

@media (min-width: 1200px) {
  .dashboard-grid {
    grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
  }
}
```

- [ ] **Step 4: Refactor agent-card.ts to use CSS classes**

Read the current file, then replace:

```typescript
import { messageIcon, clockIcon, toolIcon } from '../icons';
import type { Agent } from '../types';

export function createAgentCard(agent: Agent): HTMLElement {
  const card = document.createElement('div');
  card.className = `agent-card status-${agent.status.toLowerCase()}`;
  card.dataset.agentId = agent.id;
  card.setAttribute('role', 'button');
  card.setAttribute('tabindex', '0');
  card.setAttribute('aria-label', `Agent: ${agent.name}, Status: ${agent.status}`);

  card.innerHTML = `
    <div class="agent-card-header">
      <span class="status-dot" data-status="${agent.status}"></span>
      <span class="agent-card-name">${escapeHtml(agent.name)}</span>
      <span class="agent-card-status ${agent.status.toLowerCase()}">${statusLabel(agent.status)}</span>
    </div>
    ${agent.projectPath ? `<div class="agent-card-path">${escapeHtml(agent.projectPath)}</div>` : ''}
    ${agent.currentTool ? `
      <div class="agent-card-tool">
        ${toolIcon}
        <span class="agent-card-tool-name">${escapeHtml(agent.currentTool)}</span>
      </div>
    ` : ''}
    <div class="agent-card-footer">
      <span class="agent-card-stat">
        ${messageIcon}
        <span>${agent.messageCount} 条消息</span>
      </span>
      <span class="agent-card-stat">
        ${clockIcon}
        <span>${formatRelativeTime(agent.lastHeartbeat)}</span>
      </span>
      ${agent.runningSince ? `
        <span class="agent-card-duration">${formatDuration(Date.now() - new Date(agent.runningSince).getTime())}</span>
      ` : ''}
    </div>
  `;

  card.addEventListener('click', () => {
    window.location.hash = `#monitor/${agent.id}`;
  });

  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      window.location.hash = `#monitor/${agent.id}`;
    }
  });

  return card;
}

export function updateAgentCard(card: HTMLElement, agent: Agent): void {
  card.className = `agent-card status-${agent.status.toLowerCase()}`;
  card.dataset.agentId = agent.id;

  const statusEl = card.querySelector('.agent-card-status');
  if (statusEl) {
    statusEl.className = `agent-card-status ${agent.status.toLowerCase()}`;
    statusEl.textContent = statusLabel(agent.status);
  }

  const dotEl = card.querySelector('.status-dot') as HTMLElement;
  if (dotEl) dotEl.dataset.status = agent.status;

  const toolEl = card.querySelector('.agent-card-tool');
  if (agent.currentTool) {
    if (toolEl) {
      toolEl.querySelector('.agent-card-tool-name')!.textContent = agent.currentTool;
    } else {
      const footer = card.querySelector('.agent-card-footer');
      if (footer) {
        const tool = document.createElement('div');
        tool.className = 'agent-card-tool';
        tool.innerHTML = `${toolIcon}<span class="agent-card-tool-name">${escapeHtml(agent.currentTool)}</span>`;
        footer.before(tool);
      }
    }
  } else if (toolEl) {
    toolEl.remove();
  }

  const msgCount = card.querySelector('.agent-card-stat:first-child span:last-child');
  if (msgCount) msgCount.textContent = `${agent.messageCount} 条消息`;

  const heartbeat = card.querySelector('.agent-card-stat:nth-child(2) span:last-child');
  if (heartbeat) heartbeat.textContent = formatRelativeTime(agent.lastHeartbeat);

  const duration = card.querySelector('.agent-card-duration');
  if (agent.runningSince) {
    const text = formatDuration(Date.now() - new Date(agent.runningSince).getTime());
    if (duration) {
      duration.textContent = text;
    } else {
      const footer = card.querySelector('.agent-card-footer');
      if (footer) {
        const span = document.createElement('span');
        span.className = 'agent-card-duration';
        span.textContent = text;
        footer.appendChild(span);
      }
    }
  } else if (duration) {
    duration.remove();
  }
}

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    IDLE: '空闲',
    RUNNING: '运行中',
    RETRYING: '重试中',
    COMPLETED: '已完成',
    ERROR: '错误',
  };
  return labels[status] || status;
}

function escapeHtml(str: string): string {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatRelativeTime(ts: string | number): string {
  const now = Date.now();
  const then = typeof ts === 'number' ? ts : new Date(ts).getTime();
  const diff = now - then;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  return `${Math.floor(diff / 86400000)} 天前`;
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${Math.floor(ms / 1000)}s`;
  if (ms < 3600000) return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
  return `${Math.floor(ms / 3600000)}h ${Math.floor((ms % 3600000) / 60000)}m`;
}
```

- [ ] **Step 5: Refactor sidebar.ts to use CSS classes**

```typescript
import { chevronIcon } from '../icons';
import type { Agent } from '../types';

export function createSidebar(agents: Agent[], activeId: string | null, onSwitch: (id: string) => void): HTMLElement {
  const sidebar = document.createElement('aside');
  sidebar.className = 'sidebar';

  sidebar.innerHTML = `
    <div class="sidebar-header">
      <span class="sidebar-title">Agents</span>
      <button class="sidebar-toggle" aria-label="折叠侧边栏">
        ${chevronIcon}
      </button>
    </div>
    <div class="sidebar-list" id="sidebar-list"></div>
  `;

  const toggle = sidebar.querySelector('.sidebar-toggle')!;
  toggle.addEventListener('click', () => {
    sidebar.classList.toggle('collapsed');
  });

  const list = sidebar.querySelector('#sidebar-list')!;

  if (agents.length === 0) {
    list.innerHTML = `<div class="sidebar-empty">暂无 Agent</div>`;
    return sidebar;
  }

  for (const agent of agents) {
    const item = document.createElement('div');
    item.className = `sidebar-item${agent.id === activeId ? ' active' : ''}`;
    item.dataset.agentId = agent.id;
    item.setAttribute('role', 'button');
    item.setAttribute('tabindex', '0');
    item.innerHTML = `
      <span class="status-dot" data-status="${agent.status}"></span>
      <span class="sidebar-item-name">${escapeHtml(agent.name)}</span>
    `;
    item.addEventListener('click', () => onSwitch(agent.id));
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSwitch(agent.id);
      }
    });
    list.appendChild(item);
  }

  return sidebar;
}

function escapeHtml(str: string): string {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
```

- [ ] **Step 6: Refactor dashboard.ts to use CSS classes**

Read the current file, then replace with:

```typescript
import { api } from '../api';
import { createAgentCard, updateAgentCard } from './agent-card';
import { createLoadingSkeleton } from './loading-skeleton';
import { createEmptyState } from './empty-state';
import type { Agent, AgentStatus } from '../types';

type FilterType = 'all' | AgentStatus;

export function createDashboard(): HTMLElement {
  const container = document.createElement('div');
  container.className = 'dashboard';

  const filterBar = document.createElement('div');
  filterBar.className = 'filter-bar';
  filterBar.innerHTML = `
    <button class="filter-pill active" data-filter="all">全部</button>
    <button class="filter-pill" data-filter="RUNNING">运行中</button>
    <button class="filter-pill" data-filter="COMPLETED">已完成</button>
    <button class="filter-pill" data-filter="ERROR">错误</button>
    <button class="filter-pill" data-filter="IDLE">空闲</button>
  `;

  const grid = document.createElement('div');
  grid.className = 'dashboard-grid';
  grid.id = 'dashboard-grid';

  container.appendChild(filterBar);
  container.appendChild(grid);

  let currentFilter: FilterType = 'all';
  let agents: Agent[] = [];

  // Filter handling
  filterBar.addEventListener('click', (e) => {
    const pill = (e.target as HTMLElement).closest('.filter-pill');
    if (!pill) return;

    filterBar.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    currentFilter = (pill as HTMLElement).dataset.filter as FilterType;
    renderAgents();
  });

  function renderAgents(): void {
    const filtered = currentFilter === 'all'
      ? agents
      : agents.filter(a => a.status === currentFilter);

    // Sort: RUNNING first, IDLE last
    const order: Record<string, number> = { RUNNING: 0, RETRYING: 1, ERROR: 2, COMPLETED: 3, IDLE: 4 };
    filtered.sort((a, b) => (order[a.status] ?? 5) - (order[b.status] ?? 5));

    grid.innerHTML = '';
    if (filtered.length === 0) {
      grid.appendChild(createEmptyState(
        '📭',
        currentFilter === 'all' ? '暂无 Agent' : '没有匹配的 Agent',
        '等待 Agent 连接...'
      ));
      return;
    }

    for (const agent of filtered) {
      grid.appendChild(createAgentCard(agent));
    }

    // Update filter counts
    updateFilterCounts();
  }

  function updateFilterCounts(): void {
    const counts: Record<string, number> = { all: agents.length };
    for (const a of agents) {
      counts[a.status] = (counts[a.status] || 0) + 1;
    }
    filterBar.querySelectorAll('.filter-pill').forEach(pill => {
      const filter = (pill as HTMLElement).dataset.filter || 'all';
      const existing = pill.querySelector('.filter-pill-count');
      if (existing) existing.remove();
      if (counts[filter] !== undefined) {
        const span = document.createElement('span');
        span.className = 'filter-pill-count';
        span.textContent = String(counts[filter]);
        pill.appendChild(span);
      }
    });
  }

  // Load and refresh
  async function loadAgents(): Promise<void> {
    try {
      agents = await api.getAgents();
      renderAgents();
    } catch (err) {
      console.error('Failed to load agents:', err);
    }
  }

  // Show skeleton initially
  grid.appendChild(createLoadingSkeleton());

  // Load data
  loadAgents();

  // Refresh every 10s
  const refreshTimer = setInterval(loadAgents, 10000);

  // Listen for SSE updates
  const handleAgentUpdate = (e: Event) => {
    const detail = (e as CustomEvent).detail;
    const idx = agents.findIndex(a => a.id === detail.id);
    if (idx >= 0) {
      agents[idx] = { ...agents[idx], ...detail };
      const card = grid.querySelector(`[data-agent-id="${detail.id}"]`) as HTMLElement;
      if (card) {
        updateAgentCard(card, agents[idx]);
      }
    } else {
      agents.push(detail);
      renderAgents();
    }
    updateFilterCounts();
  };

  document.addEventListener('agent-update', handleAgentUpdate);

  // Cleanup on removal
  const observer = new MutationObserver(() => {
    if (!document.body.contains(container)) {
      clearInterval(refreshTimer);
      document.removeEventListener('agent-update', handleAgentUpdate);
      observer.disconnect();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  return container;
}
```

- [ ] **Step 7: Type check and commit**

```bash
cd desktop && npx tsc --noEmit
git add desktop/src/styles/agent-card.css desktop/src/styles/sidebar.css desktop/src/styles/dashboard.css desktop/src/components/agent-card.ts desktop/src/components/sidebar.ts desktop/src/components/dashboard.ts
git commit -m "style(desktop): refactor agent card, sidebar, dashboard to CSS classes"
```

---

## Task 4: SVG Icon System

**Files:**
- Create: `desktop/src/icons.ts`
- Create: `desktop/src/styles/icons.css`

- [ ] **Step 1: Create icons.ts with all SVG icons**

```typescript
// Inline SVG icons — 18x18 default, currentColor for fill/stroke

export const settingsIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;

export const chevronIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>`;

export const chevronDownIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`;

export const backIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`;

export const messageIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`;

export const clockIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;

export const toolIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`;

export const alertIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;

export const checkIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;

export const copyIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;

export const searchIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;

export const brainIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a4 4 0 0 1 4 4c0 .73-.2 1.41-.54 2H12V2z"/><path d="M8 6a4 4 0 0 1 8 0"/><path d="M12 8v6"/><path d="M6 14h12"/><path d="M6 14a4 4 0 0 0 4 4h4a4 4 0 0 0 4-4"/><path d="M10 18v2"/><path d="M14 18v2"/></svg>`;

export const arrowDownIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/></svg>`;

export const eyeIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;

export const serverIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="8" rx="2" ry="2"/><rect x="2" y="14" width="20" height="8" rx="2" ry="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/></svg>`;

export const bellIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`;

export const phoneIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>`;

export const expandIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`;

export const collapseIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`;
```

- [ ] **Step 2: Create icons.css**

```css
.icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: currentColor;
}

.icon svg {
  width: inherit;
  height: inherit;
}

.icon-sm {
  width: 14px;
  height: 14px;
}

.icon-md {
  width: 16px;
  height: 16px;
}

.icon-lg {
  width: 18px;
  height: 18px;
}

.icon-xl {
  width: 24px;
  height: 24px;
}
```

- [ ] **Step 3: Commit**

```bash
git add desktop/src/icons.ts desktop/src/styles/icons.css
git commit -m "feat(desktop): add inline SVG icon system replacing emoji"
```

---

## Task 5: CSS Component Stylesheets — Messages, Tool Cards, Error, Thinking

**Files:**
- Create: `desktop/src/styles/message.css`
- Modify: `desktop/src/components/message-bubble.ts`
- Modify: `desktop/src/components/thinking-block.ts`
- Modify: `desktop/src/components/tool-card.ts`
- Modify: `desktop/src/components/error-bubble.ts`

- [ ] **Step 1: Create message.css**

```css
/* Message Bubble */
.message-bubble {
  max-width: 80%;
  padding: var(--space-sm) var(--space-md);
  background: var(--bubble-bg);
  border-radius: var(--radius-md);
  animation: fadeIn var(--duration-normal) var(--ease-out);
  position: relative;
  word-break: break-word;
  line-height: var(--leading-relaxed);
}

.message-bubble-content {
  font-size: var(--text-base);
  color: var(--bubble-text);
  white-space: pre-wrap;
}

.message-bubble-time {
  font-size: var(--text-xs);
  color: var(--text-tertiary);
  margin-top: var(--space-2xs);
  text-align: right;
}

.message-bubble-truncated {
  font-size: var(--text-xs);
  color: var(--warning);
  margin-top: var(--space-xs);
  font-style: italic;
}

/* Thinking Block */
.thinking-block {
  border: 1px solid var(--bubble-thinking-border);
  border-radius: var(--radius-md);
  background: var(--bubble-thinking-bg);
  overflow: hidden;
  animation: fadeIn var(--duration-normal) var(--ease-out);
}

.thinking-header {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  padding: var(--space-sm) var(--space-md);
  cursor: pointer;
  user-select: none;
  transition: background var(--transition-fast);
}

.thinking-header:hover {
  background: rgba(0, 0, 0, 0.03);
}

.thinking-header-icon {
  width: 16px;
  height: 16px;
  color: var(--accent);
  flex-shrink: 0;
}

.thinking-header-label {
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  color: var(--text-secondary);
  flex: 1;
}

.thinking-header-chevron {
  width: 14px;
  height: 14px;
  color: var(--text-tertiary);
  transition: transform var(--transition-normal);
}

.thinking-block.expanded .thinking-header-chevron {
  transform: rotate(90deg);
}

.thinking-dots {
  display: flex;
  gap: 4px;
  padding: var(--space-xs) 0;
}

.thinking-dots span {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
  animation: bounce 1.4s infinite ease-in-out;
}

.thinking-dots span:nth-child(2) { animation-delay: 0.16s; }
.thinking-dots span:nth-child(3) { animation-delay: 0.32s; }

.thinking-content {
  display: none;
  padding: var(--space-sm) var(--space-md);
  font-size: var(--text-sm);
  color: var(--text-secondary);
  white-space: pre-wrap;
  line-height: var(--leading-relaxed);
  border-top: 1px solid var(--bubble-thinking-border);
}

.thinking-block.expanded .thinking-content {
  display: block;
}

.thinking-done {
  display: flex;
  align-items: center;
  gap: var(--space-xs);
  color: var(--success);
  font-size: var(--text-sm);
}

.thinking-done svg {
  width: 14px;
  height: 14px;
}

/* Tool Card */
.tool-card {
  border-radius: var(--radius-md);
  overflow: hidden;
  animation: fadeIn var(--duration-normal) var(--ease-out);
}

.tool-card-call {
  border-left: 3px solid var(--tool-call-border);
  background: var(--tool-call-bg);
}

.tool-card-result {
  border-left: 3px solid var(--tool-result-border);
  background: var(--tool-result-bg);
}

.tool-card-header {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  padding: var(--space-sm) var(--space-md);
  cursor: pointer;
  user-select: none;
  transition: background var(--transition-fast);
}

.tool-card-header:hover {
  filter: brightness(0.97);
}

.tool-card-icon {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}

.tool-card-call .tool-card-icon {
  color: var(--tool-call-border);
}

.tool-card-result .tool-card-icon {
  color: var(--tool-result-border);
}

.tool-card-label {
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  color: var(--text-primary);
  flex: 1;
}

.tool-card-name {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--text-secondary);
  padding: 1px var(--space-xs);
  background: rgba(0, 0, 0, 0.05);
  border-radius: var(--radius-xs);
}

.tool-card-actions {
  display: flex;
  align-items: center;
  gap: var(--space-xs);
}

.tool-card-copy {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: var(--radius-xs);
  color: var(--text-tertiary);
  opacity: 0;
  transition: all var(--transition-fast);
}

.tool-card-header:hover .tool-card-copy {
  opacity: 1;
}

.tool-card-copy:hover {
  background: rgba(0, 0, 0, 0.08);
  color: var(--text-primary);
}

.tool-card-copy.copied {
  color: var(--success);
}

.tool-card-body {
  display: none;
  padding: var(--space-sm) var(--space-md);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  line-height: var(--leading-relaxed);
  color: var(--text-secondary);
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 400px;
  overflow-y: auto;
  border-top: 1px solid rgba(0, 0, 0, 0.06);
}

.tool-card.expanded .tool-card-body {
  display: block;
}

.tool-card-expand {
  width: 14px;
  height: 14px;
  color: var(--text-tertiary);
  transition: transform var(--transition-normal);
}

.tool-card.expanded .tool-card-expand {
  transform: rotate(90deg);
}

/* Error Bubble */
.error-bubble {
  max-width: 80%;
  padding: var(--space-sm) var(--space-md);
  background: var(--danger-bg);
  border: 1px solid var(--danger-border);
  border-radius: var(--radius-md);
  animation: fadeIn var(--duration-normal) var(--ease-out), shake 0.5s ease-in-out;
}

.error-bubble-content {
  font-size: var(--text-sm);
  color: var(--danger);
  white-space: pre-wrap;
  line-height: var(--leading-relaxed);
}

.error-bubble-time {
  font-size: var(--text-xs);
  color: var(--danger-border);
  margin-top: var(--space-2xs);
  text-align: right;
}
```

- [ ] **Step 2: Refactor message-bubble.ts**

```typescript
import type { Message } from '../types';

export function createMessageBubble(message: Message): HTMLElement {
  const bubble = document.createElement('div');
  bubble.className = 'message-bubble';

  const content = message.content || '';
  const isTruncated = content.length > 32768;
  const displayContent = isTruncated ? content.slice(0, 32768) : content;

  bubble.innerHTML = `
    <div class="message-bubble-content">${escapeHtml(displayContent)}</div>
    ${isTruncated ? '<div class="message-bubble-truncated">[内容已截断]</div>' : ''}
    <div class="message-bubble-time">${formatTime(message.timestamp)}</div>
  `;

  return bubble;
}

function escapeHtml(str: string): string {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatTime(ts: string | number): string {
  const date = new Date(ts);
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
```

- [ ] **Step 3: Refactor thinking-block.ts**

```typescript
import { brainIcon, chevronIcon, checkIcon } from '../icons';

export function createThinkingBlock(): HTMLElement {
  const block = document.createElement('div');
  block.className = 'thinking-block';
  block.innerHTML = `
    <div class="thinking-header">
      <span class="thinking-header-icon">${brainIcon}</span>
      <span class="thinking-header-label">思考中...</span>
      <div class="thinking-dots">
        <span></span><span></span><span></span>
      </div>
      <span class="thinking-header-chevron">${chevronIcon}</span>
    </div>
    <div class="thinking-content"></div>
  `;

  const header = block.querySelector('.thinking-header')!;
  header.addEventListener('click', () => {
    block.classList.toggle('expanded');
  });

  return block;
}

export function appendThinkingDelta(block: HTMLElement, content: string): void {
  const contentEl = block.querySelector('.thinking-content');
  if (contentEl) {
    contentEl.textContent += content;
  }
}

export function finishThinkingBlock(block: HTMLElement): void {
  const label = block.querySelector('.thinking-header-label');
  const dots = block.querySelector('.thinking-dots');
  if (label) {
    label.innerHTML = `<span class="thinking-done">${checkIcon} 思考完成</span>`;
  }
  if (dots) dots.remove();
}
```

- [ ] **Step 4: Refactor tool-card.ts with copy button**

```typescript
import { toolIcon, checkIcon, copyIcon, chevronIcon } from '../icons';
import type { Message } from '../types';

export function createToolCallCard(message: Message): HTMLElement {
  const card = document.createElement('div');
  card.className = 'tool-card tool-card-call';

  const bodyContent = message.toolInput
    ? (typeof message.toolInput === 'string' ? message.toolInput : JSON.stringify(message.toolInput, null, 2))
    : '';

  card.innerHTML = `
    <div class="tool-card-header">
      <span class="tool-card-icon">${toolIcon}</span>
      <span class="tool-card-label">工具调用</span>
      ${message.toolName ? `<span class="tool-card-name">${escapeHtml(message.toolName)}</span>` : ''}
      <div class="tool-card-actions">
        <button class="tool-card-copy" title="复制" aria-label="复制内容">${copyIcon}</button>
        <span class="tool-card-expand">${chevronIcon}</span>
      </div>
    </div>
    <div class="tool-card-body">${escapeHtml(bodyContent)}</div>
  `;

  setupCardInteractions(card, bodyContent);
  return card;
}

export function createToolResultCard(message: Message): HTMLElement {
  const card = document.createElement('div');
  card.className = 'tool-card tool-card-result';

  const bodyContent = message.toolResult || message.content || '';
  const displayContent = bodyContent.length > 500 ? bodyContent.slice(0, 500) + '...' : bodyContent;

  card.innerHTML = `
    <div class="tool-card-header">
      <span class="tool-card-icon">${checkIcon}</span>
      <span class="tool-card-label">工具结果</span>
      ${message.toolName ? `<span class="tool-card-name">${escapeHtml(message.toolName)}</span>` : ''}
      <div class="tool-card-actions">
        <button class="tool-card-copy" title="复制" aria-label="复制内容">${copyIcon}</button>
        <span class="tool-card-expand">${chevronIcon}</span>
      </div>
    </div>
    <div class="tool-card-body">${escapeHtml(displayContent)}</div>
  `;

  setupCardInteractions(card, bodyContent);
  return card;
}

function setupCardInteractions(card: HTMLElement, content: string): void {
  const header = card.querySelector('.tool-card-header')!;
  header.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('.tool-card-copy')) return;
    card.classList.toggle('expanded');
  });

  const copyBtn = card.querySelector('.tool-card-copy')!;
  copyBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(content);
      copyBtn.innerHTML = checkIcon;
      copyBtn.classList.add('copied');
      setTimeout(() => {
        copyBtn.innerHTML = copyIcon;
        copyBtn.classList.remove('copied');
      }, 2000);
    } catch {
      // Fallback
      const textarea = document.createElement('textarea');
      textarea.value = content;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
  });
}

function escapeHtml(str: string): string {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
```

- [ ] **Step 5: Refactor error-bubble.ts**

```typescript
import type { Message } from '../types';

export function createErrorBubble(message: Message): HTMLElement {
  const bubble = document.createElement('div');
  bubble.className = 'error-bubble';
  bubble.innerHTML = `
    <div class="error-bubble-content">${escapeHtml(message.content || '发生未知错误')}</div>
    <div class="error-bubble-time">${formatTime(message.timestamp)}</div>
  `;
  return bubble;
}

function escapeHtml(str: string): string {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatTime(ts: string | number): string {
  const date = new Date(ts);
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
```

- [ ] **Step 6: Type check and commit**

```bash
cd desktop && npx tsc --noEmit
git add desktop/src/styles/message.css desktop/src/components/message-bubble.ts desktop/src/components/thinking-block.ts desktop/src/components/tool-card.ts desktop/src/components/error-bubble.ts
git commit -m "style(desktop): refactor message components to CSS classes with copy-to-clipboard"
```

---

## Task 6: CSS Component Stylesheets — Toast, Loading, Empty State, Status Dot

**Files:**
- Create: `desktop/src/styles/toast.css`
- Create: `desktop/src/styles/loading-skeleton.css`
- Create: `desktop/src/styles/empty-state.css`
- Modify: `desktop/src/components/toast.ts`
- Modify: `desktop/src/components/loading-skeleton.ts`
- Modify: `desktop/src/components/empty-state.ts`
- Modify: `desktop/src/components/status-dot.ts`

- [ ] **Step 1: Create toast.css**

```css
.toast-container {
  position: fixed;
  top: var(--space-lg);
  right: var(--space-lg);
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
  z-index: var(--z-toast);
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  padding: var(--space-sm) var(--space-md);
  border-radius: var(--radius-md);
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  box-shadow: var(--shadow-lg);
  pointer-events: auto;
  animation: toastIn var(--duration-slow) var(--ease-out);
  transition: opacity var(--transition-normal);
  max-width: 360px;
}

.toast.dismissing {
  opacity: 0;
}

.toast-icon {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}

.toast-message {
  flex: 1;
  min-width: 0;
}

.toast-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: var(--radius-xs);
  color: inherit;
  opacity: 0.6;
  flex-shrink: 0;
  transition: opacity var(--transition-fast);
}

.toast-close:hover {
  opacity: 1;
}

.toast.success {
  background: var(--success-bg);
  border: 1px solid var(--success-border);
  color: var(--success);
}

.toast.error {
  background: var(--danger-bg);
  border: 1px solid var(--danger-border);
  color: var(--danger);
}

.toast.warning {
  background: var(--warning-bg);
  border: 1px solid var(--warning-border);
  color: var(--warning);
}

.toast.info {
  background: var(--info-bg);
  border: 1px solid var(--info-border);
  color: var(--info);
}

@keyframes toastIn {
  from {
    transform: translateX(100%);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
}
```

- [ ] **Step 2: Create loading-skeleton.css**

```css
.skeleton-container {
  display: contents;
}

.skeleton-card {
  padding: var(--space-md);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-default);
  background: var(--surface-card);
}

.skeleton-line {
  height: 12px;
  border-radius: var(--radius-xs);
  background: linear-gradient(90deg, var(--bg-secondary) 25%, var(--bg-tertiary) 50%, var(--bg-secondary) 75%);
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
}

.skeleton-line.short {
  width: 40%;
}

.skeleton-line.medium {
  width: 70%;
}

.skeleton-line + .skeleton-line {
  margin-top: var(--space-sm);
}

.skeleton-header {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  margin-bottom: var(--space-md);
}

.skeleton-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: linear-gradient(90deg, var(--bg-secondary) 25%, var(--bg-tertiary) 50%, var(--bg-secondary) 75%);
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
}
```

- [ ] **Step 3: Create empty-state.css**

```css
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: var(--space-2xl) var(--space-lg);
  text-align: center;
  grid-column: 1 / -1;
}

.empty-state-icon {
  font-size: 48px;
  line-height: 1;
  margin-bottom: var(--space-md);
  opacity: 0.3;
}

.empty-state-title {
  font-size: var(--text-lg);
  font-weight: var(--weight-semibold);
  color: var(--text-primary);
  margin-bottom: var(--space-xs);
}

.empty-state-subtitle {
  font-size: var(--text-sm);
  color: var(--text-tertiary);
  max-width: 300px;
}

.empty-state-action {
  margin-top: var(--space-lg);
  padding: var(--space-sm) var(--space-lg);
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  color: var(--accent-text);
  background: var(--accent);
  border-radius: var(--radius-sm);
  transition: background var(--transition-fast);
}

.empty-state-action:hover {
  background: var(--accent-hover);
}
```

- [ ] **Step 4: Refactor toast.ts**

```typescript
import { alertIcon, checkIcon } from '../icons';

type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastOptions {
  type: ToastType;
  message: string;
  duration?: number;
}

let container: HTMLElement | null = null;

function getContainer(): HTMLElement {
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
  return container;
}

export function showToast(options: ToastOptions): void {
  const { type, message, duration = 3000 } = options;
  const parent = getContainer();

  // Max 3 toasts
  while (parent.children.length >= 3) {
    parent.removeChild(parent.firstChild!);
  }

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;

  const iconMap: Record<ToastType, string> = {
    success: checkIcon,
    error: alertIcon,
    warning: alertIcon,
    info: alertIcon,
  };

  toast.innerHTML = `
    <span class="toast-icon">${iconMap[type]}</span>
    <span class="toast-message">${escapeHtml(message)}</span>
    <button class="toast-close" aria-label="关闭">&times;</button>
  `;

  const closeBtn = toast.querySelector('.toast-close')!;
  closeBtn.addEventListener('click', () => dismissToast(toast));

  parent.appendChild(toast);

  if (duration > 0) {
    setTimeout(() => dismissToast(toast), duration);
  }
}

function dismissToast(toast: HTMLElement): void {
  if (!toast.parentElement) return;
  toast.classList.add('dismissing');
  setTimeout(() => toast.remove(), 200);
}

function escapeHtml(str: string): string {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
```

- [ ] **Step 5: Refactor loading-skeleton.ts**

```typescript
export function createLoadingSkeleton(count = 4): HTMLElement {
  const container = document.createElement('div');
  container.className = 'skeleton-container';

  for (let i = 0; i < count; i++) {
    const card = document.createElement('div');
    card.className = 'skeleton-card';
    card.innerHTML = `
      <div class="skeleton-header">
        <div class="skeleton-dot"></div>
        <div class="skeleton-line medium" style="flex:1"></div>
      </div>
      <div class="skeleton-line short"></div>
      <div class="skeleton-line"></div>
    `;
    container.appendChild(card);
  }

  return container;
}
```

- [ ] **Step 6: Refactor empty-state.ts**

```typescript
export function createEmptyState(
  icon: string,
  title: string,
  subtitle: string,
  actionText?: string,
  onAction?: () => void
): HTMLElement {
  const state = document.createElement('div');
  state.className = 'empty-state';
  state.innerHTML = `
    <div class="empty-state-icon">${icon}</div>
    <div class="empty-state-title">${title}</div>
    <div class="empty-state-subtitle">${subtitle}</div>
    ${actionText ? `<button class="empty-state-action">${actionText}</button>` : ''}
  `;

  if (actionText && onAction) {
    const btn = state.querySelector('.empty-state-action')!;
    btn.addEventListener('click', onAction);
  }

  return state;
}
```

- [ ] **Step 7: Refactor status-dot.ts**

```typescript
export function createStatusDot(status: string): HTMLElement {
  const dot = document.createElement('span');
  dot.className = 'status-dot';
  dot.dataset.status = status;
  return dot;
}

export function updateStatusDot(dot: HTMLElement, status: string): void {
  if (dot.dataset.status === status) return;
  dot.dataset.status = status;
  // Force animation restart
  dot.style.animation = 'none';
  dot.offsetHeight; // trigger reflow
  dot.style.animation = '';
}
```

- [ ] **Step 8: Add status-dot styles to global.css or a new file**

Add to `desktop/src/styles/global.css` (append):

```css
/* Status Dot */
.status-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
  background: var(--status-idle);
}

.status-dot[data-status="IDLE"] {
  background: var(--status-idle);
}

.status-dot[data-status="RUNNING"] {
  background: var(--status-running);
  animation: breathe 2s ease-in-out infinite;
}

.status-dot[data-status="RETRYING"] {
  background: var(--status-retrying);
  animation: blink 0.5s ease-in-out infinite;
}

.status-dot[data-status="COMPLETED"] {
  background: var(--status-completed);
  animation: flash 1.5s ease-out forwards;
}

.status-dot[data-status="ERROR"] {
  background: var(--status-error);
}
```

- [ ] **Step 9: Type check and commit**

```bash
cd desktop && npx tsc --noEmit
git add desktop/src/styles/toast.css desktop/src/styles/loading-skeleton.css desktop/src/styles/empty-state.css desktop/src/styles/global.css desktop/src/components/toast.ts desktop/src/components/loading-skeleton.ts desktop/src/components/empty-state.ts desktop/src/components/status-dot.ts
git commit -m "style(desktop): refactor toast, skeleton, empty state, status dot to CSS classes"
```

---

## Task 7: Monitor View Stylesheets & Refactor

**Files:**
- Modify: `desktop/src/styles/monitor.css`
- Modify: `desktop/src/components/monitor.ts`
- Modify: `desktop/src/components/message-list.ts`

- [ ] **Step 1: Expand monitor.css**

```css
.monitor {
  display: flex;
  height: 100%;
  overflow: hidden;
}

.monitor-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.monitor-bar {
  display: flex;
  align-items: center;
  gap: var(--space-md);
  padding: var(--space-sm) var(--space-md);
  background: var(--bg-primary);
  border-bottom: 1px solid var(--border-default);
  min-height: 48px;
}

.monitor-bar-back {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
  transition: all var(--transition-fast);
}

.monitor-bar-back:hover {
  background: var(--bg-secondary);
  color: var(--text-primary);
}

.monitor-bar-back svg {
  width: 18px;
  height: 18px;
}

.monitor-bar-name {
  font-size: var(--text-base);
  font-weight: var(--weight-semibold);
  color: var(--text-primary);
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.monitor-bar-stats {
  display: flex;
  align-items: center;
  gap: var(--space-md);
  font-size: var(--text-xs);
  color: var(--text-tertiary);
}

.monitor-bar-stat {
  display: flex;
  align-items: center;
  gap: var(--space-2xs);
}

.monitor-bar-stat svg {
  width: 12px;
  height: 12px;
}

.message-area {
  flex: 1;
  overflow-y: auto;
  padding: var(--space-md);
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
  scroll-behavior: smooth;
}

.scroll-to-bottom {
  position: fixed;
  bottom: var(--space-lg);
  right: var(--space-lg);
  display: flex;
  align-items: center;
  gap: var(--space-xs);
  padding: var(--space-sm) var(--space-md);
  background: var(--accent);
  color: var(--accent-text);
  border-radius: var(--radius-full);
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  box-shadow: var(--shadow-lg);
  cursor: pointer;
  transition: all var(--transition-normal);
  z-index: var(--z-dropdown);
  animation: fadeIn var(--duration-normal) var(--ease-out);
}

.scroll-to-bottom:hover {
  background: var(--accent-hover);
  transform: translateY(-1px);
  box-shadow: var(--shadow-xl);
}

.scroll-to-bottom svg {
  width: 14px;
  height: 14px;
}

.scroll-to-bottom.hidden {
  display: none;
}

/* Loading older messages */
.message-loading-more {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-md);
  color: var(--text-tertiary);
  font-size: var(--text-sm);
}

@media (max-width: 768px) {
  .monitor-sidebar {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    z-index: var(--z-sidebar);
    box-shadow: var(--shadow-xl);
  }
}
```

- [ ] **Step 2: Refactor monitor.ts**

```typescript
import { api } from '../api';
import { createSidebar } from './sidebar';
import { createMessageList, appendMessage } from './message-list';
import { backIcon, messageIcon, clockIcon } from '../icons';
import type { Agent, Message } from '../types';

export function createMonitor(agentId: string): HTMLElement {
  const container = document.createElement('div');
  container.className = 'monitor';

  const main = document.createElement('div');
  main.className = 'monitor-main';

  const bar = document.createElement('div');
  bar.className = 'monitor-bar';
  bar.innerHTML = `
    <button class="monitor-bar-back" title="返回" aria-label="返回仪表板">
      ${backIcon}
    </button>
    <span class="monitor-bar-name" id="monitor-agent-name">加载中...</span>
    <div class="monitor-bar-stats">
      <span class="monitor-bar-stat">
        ${messageIcon}
        <span id="monitor-msg-count">0</span>
      </span>
      <span class="monitor-bar-stat">
        ${clockIcon}
        <span id="monitor-running-time">-</span>
      </span>
    </div>
  `;

  const backBtn = bar.querySelector('.monitor-bar-back')!;
  backBtn.addEventListener('click', () => {
    window.location.hash = '#dashboard';
  });

  const messageArea = createMessageList(agentId);

  main.appendChild(bar);
  main.appendChild(messageArea);

  // Load sidebar
  api.getAgents().then(agents => {
    const sidebar = createSidebar(agents, agentId, (id) => {
      window.location.hash = `#monitor/${id}`;
    });
    container.insertBefore(sidebar, main);
  });

  container.appendChild(main);

  // Load agent info and messages
  let messageCount = 0;
  const msgCountEl = bar.querySelector('#monitor-msg-count')!;
  const nameEl = bar.querySelector('#monitor-agent-name')!;
  const runningEl = bar.querySelector('#monitor-running-time')!;

  api.getMessages(agentId, 100).then((messages: Message[]) => {
    for (const msg of messages) {
      appendMessage(messageArea, msg);
      messageCount++;
    }
    msgCountEl.textContent = String(messageCount);
  });

  api.getAgents().then((agents: Agent[]) => {
    const agent = agents.find(a => a.id === agentId);
    if (agent) {
      nameEl.textContent = agent.name;
      if (agent.runningSince) {
        const updateDuration = () => {
          const ms = Date.now() - new Date(agent.runningSince!).getTime();
          runningEl.textContent = formatDuration(ms);
        };
        updateDuration();
        const durationTimer = setInterval(updateDuration, 1000);
        // Cleanup on removal
        const observer = new MutationObserver(() => {
          if (!document.body.contains(container)) {
            clearInterval(durationTimer);
            observer.disconnect();
          }
        });
        observer.observe(document.body, { childList: true, subtree: true });
      }
    }
  });

  // Listen for new messages
  const handleNewMessage = (e: Event) => {
    const msg = (e as CustomEvent).detail;
    if (msg.agentId !== agentId) return;
    appendMessage(messageArea, msg);
    messageCount++;
    msgCountEl.textContent = String(messageCount);
  };

  document.addEventListener('new-message', handleNewMessage);

  const observer = new MutationObserver(() => {
    if (!document.body.contains(container)) {
      document.removeEventListener('new-message', handleNewMessage);
      observer.disconnect();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  return container;
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${Math.floor(ms / 1000)}s`;
  if (ms < 3600000) return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
  return `${Math.floor(ms / 3600000)}h ${Math.floor((ms % 3600000) / 60000)}m`;
}
```

- [ ] **Step 3: Refactor message-list.ts**

```typescript
import { createMessageBubble } from './message-bubble';
import { createThinkingBlock, appendThinkingDelta, finishThinkingBlock } from './thinking-block';
import { createToolCallCard, createToolResultCard } from './tool-card';
import { createErrorBubble } from './error-bubble';
import { arrowDownIcon } from '../icons';
import { api } from '../api';
import type { Message } from '../types';

const MAX_DOM_MESSAGES = 2000;

export function createMessageList(agentId: string): HTMLElement {
  const container = document.createElement('div');
  container.className = 'message-area';
  container.id = `message-area-${agentId}`;

  // Scroll-to-bottom button
  const scrollBtn = document.createElement('button');
  scrollBtn.className = 'scroll-to-bottom hidden';
  scrollBtn.innerHTML = `${arrowDownIcon} <span>新消息</span>`;
  scrollBtn.addEventListener('click', () => {
    container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    scrollBtn.classList.add('hidden');
  });
  document.body.appendChild(scrollBtn);

  // Auto-scroll state
  let autoScroll = true;
  let pendingMessages: Message[] = [];
  let rafScheduled = false;
  let thinkingBlock: HTMLElement | null = null;
  let loadingMore = false;

  function isNearBottom(): boolean {
    return container.scrollHeight - container.scrollTop - container.clientHeight < 80;
  }

  container.addEventListener('scroll', () => {
    autoScroll = isNearBottom();
    if (autoScroll) {
      scrollBtn.classList.add('hidden');
    }
  });

  // Infinite scroll up
  container.addEventListener('scroll', async () => {
    if (container.scrollTop < 50 && !loadingMore) {
      loadingMore = true;
      const firstMsg = container.querySelector('[data-timestamp]') as HTMLElement;
      const before = firstMsg?.dataset.timestamp;
      if (before) {
        const older = await api.getMessages(agentId, 50, before);
        if (older.length > 0) {
          const prevHeight = container.scrollHeight;
          for (const msg of older.reverse()) {
            const el = createMessageElement(msg);
            container.insertBefore(el, container.firstChild);
          }
          container.scrollTop = container.scrollHeight - prevHeight;
        }
      }
      loadingMore = false;
    }
  });

  function flushPending(): void {
    for (const msg of pendingMessages) {
      const el = createMessageElement(msg);
      container.appendChild(el);
    }
    pendingMessages = [];
    rafScheduled = false;

    // Prune old messages
    while (container.children.length > MAX_DOM_MESSAGES) {
      container.removeChild(container.firstChild!);
    }

    if (autoScroll) {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    } else {
      scrollBtn.classList.remove('hidden');
    }
  }

  // Expose append function
  (container as any).__appendMessage = (msg: Message) => {
    pendingMessages.push(msg);
    if (!rafScheduled) {
      rafScheduled = true;
      requestAnimationFrame(flushPending);
    }
  };

  // Cleanup
  const observer = new MutationObserver(() => {
    if (!document.body.contains(container)) {
      scrollBtn.remove();
      observer.disconnect();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  return container;
}

export function appendMessage(container: HTMLElement, message: Message): void {
  if ((container as any).__appendMessage) {
    (container as any).__appendMessage(message);
  }
}

function createMessageElement(message: Message): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.dataset.timestamp = String(new Date(message.timestamp).getTime());

  switch (message.eventType) {
    case 'thinking_start':
      const block = createThinkingBlock();
      wrapper.appendChild(block);
      // Store reference for streaming
      (wrapper as any).__thinkingBlock = block;
      break;
    case 'thinking_delta':
      // Find the last thinking block
      const parent = document.querySelector('.message-area');
      const lastThinking = parent?.querySelector('[data-timestamp]:last-child') as any;
      if (lastThinking?.__thinkingBlock) {
        appendThinkingDelta(lastThinking.__thinkingBlock, message.content || '');
      }
      return wrapper; // Don't add a new element
    case 'thinking_end':
      const endParent = document.querySelector('.message-area');
      const endThinking = endParent?.querySelector('[data-timestamp]:last-child') as any;
      if (endThinking?.__thinkingBlock) {
        finishThinkingBlock(endThinking.__thinkingBlock);
      }
      return wrapper;
    case 'tool_use':
      wrapper.appendChild(createToolCallCard(message));
      break;
    case 'tool_result':
      wrapper.appendChild(createToolResultCard(message));
      break;
    case 'error':
      wrapper.appendChild(createErrorBubble(message));
      break;
    case 'text_delta':
    case 'complete':
    default:
      wrapper.appendChild(createMessageBubble(message));
      break;
  }

  return wrapper;
}
```

- [ ] **Step 4: Type check and commit**

```bash
cd desktop && npx tsc --noEmit
git add desktop/src/styles/monitor.css desktop/src/components/monitor.ts desktop/src/components/message-list.ts
git commit -m "style(desktop): refactor monitor view and message list to CSS classes"
```

---

## Task 8: Settings Page & App Root Refactor

**Files:**
- Create: `desktop/src/styles/settings.css`
- Modify: `desktop/src/components/settings.ts`
- Modify: `desktop/src/components/app.ts`
- Modify: `desktop/src/main.ts`

- [ ] **Step 1: Create settings.css**

```css
.settings {
  max-width: 520px;
  margin: 0 auto;
  padding: var(--space-xl) var(--space-lg);
  display: flex;
  flex-direction: column;
  gap: var(--space-lg);
}

.settings-section {
  background: var(--surface-card);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.settings-section-header {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  padding: var(--space-md);
  font-size: var(--text-base);
  font-weight: var(--weight-semibold);
  color: var(--text-primary);
  border-bottom: 1px solid var(--border-subtle);
}

.settings-section-header svg {
  width: 18px;
  height: 18px;
  color: var(--accent);
}

.settings-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-md);
  gap: var(--space-md);
}

.settings-item + .settings-item {
  border-top: 1px solid var(--border-subtle);
}

.settings-item-info {
  flex: 1;
  min-width: 0;
}

.settings-item-label {
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  color: var(--text-primary);
}

.settings-item-desc {
  font-size: var(--text-xs);
  color: var(--text-tertiary);
  margin-top: var(--space-2xs);
}

/* Toggle switch */
.toggle {
  position: relative;
  width: 44px;
  height: 24px;
  flex-shrink: 0;
}

.toggle input {
  opacity: 0;
  width: 0;
  height: 0;
}

.toggle-slider {
  position: absolute;
  cursor: pointer;
  inset: 0;
  background: var(--bg-tertiary);
  border-radius: var(--radius-full);
  transition: background var(--transition-fast);
}

.toggle-slider::before {
  content: '';
  position: absolute;
  width: 18px;
  height: 18px;
  left: 3px;
  bottom: 3px;
  background: white;
  border-radius: 50%;
  transition: transform var(--transition-fast);
  box-shadow: var(--shadow-xs);
}

.toggle input:checked + .toggle-slider {
  background: var(--accent);
}

.toggle input:checked + .toggle-slider::before {
  transform: translateX(20px);
}

.toggle input:focus-visible + .toggle-slider {
  outline: 2px solid var(--border-focus);
  outline-offset: 2px;
}

/* Status badge */
.settings-status {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2xs);
  font-size: var(--text-xs);
  font-weight: var(--weight-medium);
  padding: var(--space-2xs) var(--space-sm);
  border-radius: var(--radius-full);
}

.settings-status.online {
  color: var(--success);
  background: var(--success-bg);
}

.settings-status.offline {
  color: var(--danger);
  background: var(--danger-bg);
}

/* QR Code */
.settings-qr {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-md);
  padding: var(--space-lg);
}

.settings-qr canvas {
  border-radius: var(--radius-sm);
  border: 4px solid white;
  box-shadow: var(--shadow-sm);
}

.settings-qr-hint {
  font-size: var(--text-xs);
  color: var(--text-tertiary);
  text-align: center;
}

/* Connection info */
.settings-connection-info {
  padding: var(--space-md);
  background: var(--bg-secondary);
  border-radius: var(--radius-sm);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--text-secondary);
  word-break: break-all;
  user-select: all;
}

.settings-version {
  text-align: center;
  font-size: var(--text-xs);
  color: var(--text-tertiary);
  padding: var(--space-md);
}
```

- [ ] **Step 2: Refactor settings.ts**

```typescript
import { api } from '../api';
import { serverIcon, bellIcon, phoneIcon, checkIcon } from '../icons';
import { showToast } from './toast';

export function createSettings(): HTMLElement {
  const container = document.createElement('div');
  container.className = 'settings';

  container.innerHTML = `
    <div class="settings-section">
      <div class="settings-section-header">
        ${serverIcon}
        <span>服务器状态</span>
      </div>
      <div class="settings-item">
        <div class="settings-item-info">
          <div class="settings-item-label">嵌入式服务器</div>
          <div class="settings-item-desc">localhost:3900</div>
        </div>
        <span class="settings-status" id="server-status">检查中...</span>
      </div>
    </div>

    <div class="settings-section">
      <div class="settings-section-header">
        ${bellIcon}
        <span>通知</span>
      </div>
      <div class="settings-item">
        <div class="settings-item-info">
          <div class="settings-item-label">系统通知</div>
          <div class="settings-item-desc">Agent 完成或出错时发送通知</div>
        </div>
        <label class="toggle">
          <input type="checkbox" id="notification-toggle">
          <span class="toggle-slider"></span>
        </label>
      </div>
    </div>

    <div class="settings-section">
      <div class="settings-section-header">
        ${phoneIcon}
        <span>手机配对</span>
      </div>
      <div class="settings-qr" id="qr-section">
        <canvas id="qr-canvas"></canvas>
        <div class="settings-qr-hint">使用 CAM Android 扫码连接</div>
      </div>
      <details>
        <summary class="settings-item" style="cursor:pointer">
          <div class="settings-item-label">手动连接信息</div>
        </summary>
        <div class="settings-connection-info" id="connection-info">加载中...</div>
      </details>
    </div>

    <div class="settings-version">CAM Desktop v1.0.0</div>
  `;

  // Check server status
  api.getConnectionStatus().then(status => {
    const el = container.querySelector('#server-status')!;
    if (status.connected) {
      el.className = 'settings-status online';
      el.textContent = '运行中';
    } else {
      el.className = 'settings-status offline';
      el.textContent = '离线';
    }
  }).catch(() => {
    const el = container.querySelector('#server-status')!;
    el.className = 'settings-status offline';
    el.textContent = '离线';
  });

  // Notification toggle
  const toggle = container.querySelector('#notification-toggle') as HTMLInputElement;
  api.loadSettings().then(settings => {
    toggle.checked = settings.notificationsEnabled ?? true;
  });

  toggle.addEventListener('change', async () => {
    try {
      await api.saveSettings({ notificationsEnabled: toggle.checked });
      showToast({ type: 'success', message: '设置已保存' });
    } catch {
      showToast({ type: 'error', message: '保存失败' });
    }
  });

  // Connection info
  api.getConnectInfo().then(info => {
    const el = container.querySelector('#connection-info');
    if (el && info) {
      el.textContent = `地址: ${info.address}\n端口: ${info.port}\nToken: ${info.token || '无'}`;
    }
  });

  // QR code (lazy load)
  setTimeout(async () => {
    try {
      const QRCode = await import('qrcode');
      const canvas = container.querySelector('#qr-canvas') as HTMLCanvasElement;
      const info = await api.getConnectInfo();
      if (canvas && info) {
        await QRCode.toCanvas(canvas, `cam://${info.address}:${info.port}`, {
          width: 180,
          margin: 2,
        });
      }
    } catch {
      // QR code generation failed silently
    }
  }, 500);

  return container;
}
```

- [ ] **Step 3: Update main.ts to import new CSS files**

```typescript
import './styles/variables.css';
import './styles/theme.css';
import './styles/global.css';
import './styles/animations.css';
import './styles/icons.css';
import './styles/header.css';
import './styles/connection-banner.css';
import './styles/dashboard.css';
import './styles/agent-card.css';
import './styles/sidebar.css';
import './styles/monitor.css';
import './styles/message.css';
import './styles/toast.css';
import './styles/loading-skeleton.css';
import './styles/empty-state.css';
import './styles/settings.css';
import './styles/transitions.css';
import { initApp } from './components/app';

// Wait for Tauri IPC to be available
function waitForTauri(): Promise<void> {
  return new Promise((resolve) => {
    if ((window as any).__TAURI_INTERNALS__) {
      resolve();
      return;
    }
    let attempts = 0;
    const interval = setInterval(() => {
      attempts++;
      if ((window as any).__TAURI_INTERNALS__ || attempts > 100) {
        clearInterval(interval);
        resolve();
      }
    }, 100);
  });
}

async function main(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) return;

  await waitForTauri();

  if (!(window as any).__TAURI_INTERNALS__) {
    app.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:center;height:100vh;color:var(--text-secondary)">
        <p>Tauri runtime not available. Please run via Tauri.</p>
      </div>
    `;
    return;
  }

  initApp();
}

main();

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey) {
    if (e.key === '1') {
      e.preventDefault();
      window.location.hash = '#dashboard';
    } else if (e.key === '2') {
      e.preventDefault();
      window.location.hash = '#monitor';
    } else if (e.key === '3') {
      e.preventDefault();
      window.location.hash = '#settings';
    }
  }
});
```

- [ ] **Step 4: Update app.ts**

```typescript
import { createHeader, updateHeaderConnection, updateHeaderStats } from './header';
import { createConnectionBanner, showConnectionBanner, hideConnectionBanner } from './connection-banner';
import { initSSE } from '../events';
import { api } from '../api';
import type { Agent, Message, ConnectionStatus } from '../types';

type Route = 'dashboard' | 'monitor' | 'settings';

export function initApp(): void {
  const app = document.getElementById('app')!;

  // Create layout
  const header = createHeader();
  const banner = createConnectionBanner();
  const main = document.createElement('main');
  main.className = 'app-main';

  app.appendChild(header);
  app.appendChild(banner);
  app.appendChild(main);

  // Route handlers
  const routes: Map<Route, () => Promise<HTMLElement>> = new Map();

  routes.set('dashboard', async () => {
    const { createDashboard } = await import('./dashboard');
    return createDashboard();
  });

  routes.set('monitor', async () => {
    const agentId = getAgentIdFromHash();
    if (!agentId) {
      window.location.hash = '#dashboard';
      const { createDashboard } = await import('./dashboard');
      return createDashboard();
    }
    const { createMonitor } = await import('./monitor');
    return createMonitor(agentId);
  });

  routes.set('settings', async () => {
    const { createSettings } = await import('./settings');
    return createSettings();
  });

  // Router
  async function navigate(): Promise<void> {
    const route = getRoute();
    const handler = routes.get(route);
    if (!handler) return;

    // Transition out
    main.style.opacity = '0';
    main.style.transform = 'translateY(8px)';

    await new Promise(r => setTimeout(r, 150));

    const page = await handler();
    main.innerHTML = '';
    main.appendChild(page);

    // Transition in
    requestAnimationFrame(() => {
      main.style.opacity = '1';
      main.style.transform = 'translateY(0)';
    });
  }

  window.addEventListener('hashchange', navigate);

  // Initial route
  if (!window.location.hash) {
    window.location.hash = '#dashboard';
  }
  navigate();

  // Connect to server
  api.initServerConnection().then(() => {
    updateHeaderConnection('connected');
    hideConnectionBanner();
  }).catch(() => {
    updateHeaderConnection('disconnected');
    showConnectionBanner();
  });

  // SSE events
  initSSE({
    onMessage: (msg: Message) => {
      document.dispatchEvent(new CustomEvent('new-message', { detail: msg }));
    },
    onAgentUpdate: (agent: Agent) => {
      document.dispatchEvent(new CustomEvent('agent-update', { detail: agent }));
      updateStatsFromDOM();
    },
    onConnectionChange: (status: ConnectionStatus) => {
      document.dispatchEvent(new CustomEvent('connection-change', { detail: status }));
      if (status.connected) {
        updateHeaderConnection('connected');
        hideConnectionBanner();
      } else {
        updateHeaderConnection('disconnected');
        showConnectionBanner();
      }
    },
    onNotification: (agent: Agent) => {
      try {
        const { sendNotification } = require('@tauri-apps/plugin-notification');
        const statusText = agent.status === 'COMPLETED' ? '已完成' : '出现错误';
        sendNotification({
          title: `${agent.name} ${statusText}`,
          body: agent.lastMessage || '',
        });
      } catch {}
    },
  });
}

function getRoute(): Route {
  const hash = window.location.hash.slice(1);
  const route = hash.split('/')[0];
  if (route === 'monitor') return 'monitor';
  if (route === 'settings') return 'settings';
  return 'dashboard';
}

function getAgentIdFromHash(): string | null {
  const hash = window.location.hash.slice(1);
  const parts = hash.split('/');
  if (parts[0] === 'monitor' && parts[1]) return parts[1];
  return null;
}

function updateStatsFromDOM(): void {
  const cards = document.querySelectorAll('.agent-card');
  let running = 0, completed = 0, error = 0;
  cards.forEach(card => {
    const status = card.querySelector('.agent-card-status');
    if (!status) return;
    if (status.classList.contains('running')) running++;
    else if (status.classList.contains('completed')) completed++;
    else if (status.classList.contains('error')) error++;
  });
  updateHeaderStats({ running, completed, error });
}
```

- [ ] **Step 5: Add transitions.css**

```css
.app-main {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  transition: opacity 150ms ease, transform 150ms ease;
}
```

- [ ] **Step 6: Type check and commit**

```bash
cd desktop && npx tsc --noEmit
git add desktop/src/styles/settings.css desktop/src/styles/transitions.css desktop/src/components/settings.ts desktop/src/components/app.ts desktop/src/components/header.ts desktop/src/main.ts
git commit -m "style(desktop): refactor settings page, app root, add route transitions"
```

---

## Task 9: Final Integration & Polish

**Files:**
- Modify: `desktop/src/styles/animations.css`
- Modify: `desktop/src/events.ts`

- [ ] **Step 1: Update animations.css with refined animations**

```css
@keyframes breathe {
  0%, 100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.6;
    transform: scale(0.85);
  }
}

@keyframes flash {
  0% { opacity: 1; }
  50% { opacity: 0.3; }
  100% { opacity: 1; }
}

@keyframes blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}

@keyframes bounce {
  0%, 80%, 100% {
    transform: translateY(0);
  }
  40% {
    transform: translateY(-6px);
  }
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

@keyframes shake {
  0%, 100% { transform: translateX(0); }
  10%, 30%, 50%, 70%, 90% { transform: translateX(-2px); }
  20%, 40%, 60%, 80% { transform: translateX(2px); }
}

@keyframes slideDown {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes scaleIn {
  from {
    opacity: 0;
    transform: scale(0.95);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
```

- [ ] **Step 2: Update events.ts to use proper types**

```typescript
import { api } from './api';
import type { Agent, Message, ConnectionStatus } from './types';

interface SSECallbacks {
  onMessage: (msg: Message) => void;
  onAgentUpdate: (agent: Agent) => void;
  onConnectionChange: (status: ConnectionStatus) => void;
  onNotification: (agent: Agent) => void;
}

let eventSource: EventSource | null = null;
let callbacks: SSECallbacks | null = null;

export function initSSE(cbs: SSECallbacks): void {
  callbacks = cbs;
  connect();
}

function connect(): void {
  const baseUrl = api.getBaseUrl();
  if (!baseUrl) {
    setTimeout(connect, 2000);
    return;
  }

  eventSource = new EventSource(`${baseUrl}/api/stream`);

  eventSource.addEventListener('message', (e) => {
    try {
      const msg = JSON.parse(e.data) as Message;
      callbacks?.onMessage(msg);
    } catch {}
  });

  eventSource.addEventListener('agent_update', (e) => {
    try {
      const agent = JSON.parse(e.data) as Agent;
      callbacks?.onAgentUpdate(agent);

      // Trigger notifications for terminal states
      if (agent.status === 'COMPLETED' || agent.status === 'ERROR') {
        callbacks?.onNotification(agent);
      }
    } catch {}
  });

  eventSource.addEventListener('connection_status', (e) => {
    try {
      const status = JSON.parse(e.data) as ConnectionStatus;
      callbacks?.onConnectionChange(status);
    } catch {}
  });

  eventSource.onerror = () => {
    callbacks?.onConnectionChange({ connected: false });
    eventSource?.close();
    setTimeout(connect, 2000);
  };
}

export function disconnectSSE(): void {
  eventSource?.close();
  eventSource = null;
}
```

- [ ] **Step 3: Full type check**

Run: `cd desktop && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 4: Test build**

Run: `cd desktop && npm run build`
Expected: Successful Vite build

- [ ] **Step 5: Commit**

```bash
git add desktop/src/styles/animations.css desktop/src/events.ts
git commit -m "style(desktop): refine animations, update event types for final integration"
```

---

## Task 10: Verify & Document

- [ ] **Step 1: Run full type check**

Run: `cd desktop && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 2: Run Rust tests**

Run: `cd desktop/src-tauri && cargo test`
Expected: All tests pass

- [ ] **Step 3: Run dev mode and verify**

Run: `cd desktop && npm run tauri dev`
Expected: App launches, dashboard loads, cards render with CSS classes, hover effects work, dark mode toggles correctly

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "chore(desktop): complete frontend UI overhaul - CSS classes, dark mode, interactions"
```

---

## Summary

| Task | What | Files Changed |
|------|------|---------------|
| 1 | Design tokens & theme (dark mode fix) | 3 CSS files |
| 2 | Header & banner CSS refactor | 2 new CSS, 2 TS components |
| 3 | Agent card, sidebar, dashboard refactor | 3 CSS, 3 TS components |
| 4 | SVG icon system | 1 new TS, 1 new CSS |
| 5 | Message components refactor + copy | 1 new CSS, 4 TS components |
| 6 | Toast, skeleton, empty, status-dot | 3 new CSS, 4 TS components |
| 7 | Monitor view refactor | 1 CSS, 2 TS components |
| 8 | Settings, app root, transitions | 2 new CSS, 3 TS components |
| 9 | Animations & events polish | 2 files |
| 10 | Verify & document | — |

**Total: 10 tasks, ~40 steps, 15 new CSS files, 15+ TS component refactors**
