import { settingsIcon } from '../icons';
import { router } from '../router';

export function createHeader(): HTMLElement {
  const header = document.createElement('header');
  header.className = 'header';
  header.setAttribute('role', 'banner');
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
    router.navigate('settings');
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
