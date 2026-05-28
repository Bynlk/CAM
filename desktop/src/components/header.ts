import { router } from '../router';
import type { ConnectionStatus } from '../types';

export function createHeader(): HTMLElement {
  const header = document.createElement('header');
  header.className = 'app-header';
  header.style.cssText = `
    display: flex; align-items: center; justify-content: space-between;
    height: 56px; padding: 0 var(--spacing-md);
    border-bottom: 1px solid var(--border-color);
    background: var(--bg-primary); flex-shrink: 0;
  `;
  header.innerHTML = `
    <div class="header-left" style="display:flex;align-items:center;gap:8px;">
      <h1 class="header-title" style="font-size:18px;font-weight:700;">CAM</h1>
      <span class="header-subtitle" style="font-size:13px;color:var(--text-secondary);">Claude Agent Monitor</span>
    </div>
    <div class="header-center" style="display:flex;align-items:center;gap:12px;">
      <div class="connection-indicator" style="display:flex;align-items:center;gap:6px;">
        <div class="connection-dot" style="width:8px;height:8px;border-radius:50%;background:var(--text-tertiary);transition:background 0.3s ease;"></div>
        <span class="connection-text" style="font-size:13px;color:var(--text-secondary);">未连接</span>
      </div>
      <div class="header-stats" style="display:flex;align-items:center;gap:8px;font-size:12px;">
        <span class="stat-running" style="display:none;">
          <span style="color:var(--status-running);">●</span>
          <span class="stat-running-count">0</span>
        </span>
        <span class="stat-completed" style="display:none;">
          <span style="color:var(--status-completed);">●</span>
          <span class="stat-completed-count">0</span>
        </span>
        <span class="stat-error" style="display:none;">
          <span style="color:var(--status-error);">●</span>
          <span class="stat-error-count">0</span>
        </span>
      </div>
    </div>
    <div class="header-right" style="display:flex;align-items:center;gap:8px;">
      <button class="btn-icon settings-btn" title="设置" style="font-size:20px;padding:4px 8px;border-radius:var(--radius-sm);">⚙</button>
    </div>
  `;

  header.querySelector('.settings-btn')!.addEventListener('click', () => {
    router.navigate('settings');
  });

  // Listen for connection status changes
  document.addEventListener('connection-change', ((e: CustomEvent) => {
    updateHeaderConnection(header, e.detail as ConnectionStatus);
  }) as EventListener);

  // Listen for agent updates to refresh stats
  document.addEventListener('agent-update', (() => {
    updateHeaderStats(header);
  }) as EventListener);

  return header;
}

export function updateHeaderConnection(header: HTMLElement, status: ConnectionStatus) {
  const dot = header.querySelector('.connection-dot') as HTMLElement;
  const text = header.querySelector('.connection-text') as HTMLElement;
  if (!dot || !text) return;

  if (status.connected) {
    dot.style.background = 'var(--status-idle)';
    text.textContent = '已连接';
    text.style.color = 'var(--status-idle)';
  } else if (status.reconnecting) {
    dot.style.background = 'var(--status-running)';
    dot.style.animation = 'pulse 1s ease-in-out infinite';
    text.textContent = '重连中...';
    text.style.color = 'var(--status-running)';
  } else {
    dot.style.background = 'var(--text-tertiary)';
    dot.style.animation = 'none';
    text.textContent = '未连接';
    text.style.color = 'var(--text-secondary)';
  }
}

function updateHeaderStats(header: HTMLElement) {
  const cards = document.querySelectorAll('.agent-card');
  let running = 0, completed = 0, error = 0;
  cards.forEach(card => {
    const label = card.querySelector('.agent-status-label');
    if (label) {
      const status = label.textContent?.trim();
      if (status === 'RUNNING') running++;
      else if (status === 'COMPLETED') completed++;
      else if (status === 'ERROR') error++;
    }
  });

  const updateStat = (cls: string, count: number) => {
    const el = header.querySelector(cls) as HTMLElement;
    if (el) {
      el.style.display = count > 0 ? 'inline-flex' : 'none';
      el.querySelector('span:last-child')!.textContent = String(count);
    }
  };
  updateStat('.stat-running', running);
  updateStat('.stat-completed', completed);
  updateStat('.stat-error', error);
}
