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
