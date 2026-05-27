import { router } from '../router';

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
    <div class="header-center" style="display:flex;align-items:center;gap:6px;">
      <div class="connection-indicator" style="display:flex;align-items:center;gap:6px;">
        <div class="connection-dot" style="width:8px;height:8px;border-radius:50%;background:var(--text-tertiary);"></div>
        <span class="connection-text" style="font-size:13px;color:var(--text-secondary);">未连接</span>
      </div>
    </div>
    <div class="header-right" style="display:flex;align-items:center;gap:8px;">
      <button class="btn-icon settings-btn" title="设置" style="font-size:20px;padding:4px 8px;border-radius:var(--radius-sm);">⚙</button>
    </div>
  `;

  header.querySelector('.settings-btn')!.addEventListener('click', () => {
    router.navigate('settings');
  });

  return header;
}
