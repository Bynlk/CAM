import { api } from '../api';
import { showToast } from './toast';

export function createSettings(): HTMLElement {
  const container = document.createElement('div');
  container.style.cssText = 'padding:var(--spacing-lg);max-width:480px;margin:0 auto;';

  container.innerHTML = `
    <h2 style="font-size:20px;font-weight:700;margin-bottom:var(--spacing-lg);">设置</h2>
    <div style="display:flex;flex-direction:column;gap:var(--spacing-md);">
      <div>
        <label style="display:block;font-size:13px;font-weight:600;margin-bottom:4px;">服务器地址</label>
        <input id="settings-url" type="text" placeholder="http://localhost:3000" style="width:100%;padding:8px 12px;border:1px solid var(--border-color);border-radius:var(--radius-sm);font-size:14px;background:var(--bg-card);color:var(--text-primary);">
      </div>
      <div>
        <label style="display:block;font-size:13px;font-weight:600;margin-bottom:4px;">Token</label>
        <div style="display:flex;gap:8px;">
          <input id="settings-token" type="password" placeholder="Bearer token" style="flex:1;padding:8px 12px;border:1px solid var(--border-color);border-radius:var(--radius-sm);font-size:14px;background:var(--bg-card);color:var(--text-primary);">
          <button id="toggle-token" style="padding:8px 12px;border:1px solid var(--border-color);border-radius:var(--radius-sm);font-size:13px;">显示</button>
        </div>
      </div>
      <div style="display:flex;gap:8px;margin-top:var(--spacing-sm);">
        <button id="btn-connect" style="padding:8px 24px;border-radius:var(--radius-sm);background:var(--accent);color:white;font-size:14px;font-weight:600;">连接</button>
        <button id="btn-disconnect" style="padding:8px 24px;border-radius:var(--radius-sm);border:1px solid var(--border-color);font-size:14px;">断开</button>
        <button id="btn-discover" style="padding:8px 24px;border-radius:var(--radius-sm);border:1px solid var(--border-color);font-size:14px;">自动发现</button>
      </div>
      <div id="connection-status" style="font-size:13px;color:var(--text-secondary);margin-top:var(--spacing-sm);"></div>
    </div>
  `;

  const urlInput = container.querySelector('#settings-url') as HTMLInputElement;
  const tokenInput = container.querySelector('#settings-token') as HTMLInputElement;
  const toggleBtn = container.querySelector('#toggle-token') as HTMLButtonElement;
  const connectBtn = container.querySelector('#btn-connect') as HTMLButtonElement;
  const disconnectBtn = container.querySelector('#btn-disconnect') as HTMLButtonElement;
  const discoverBtn = container.querySelector('#btn-discover') as HTMLButtonElement;
  const statusDiv = container.querySelector('#connection-status') as HTMLDivElement;

  api.loadSettings().then(s => {
    urlInput.value = s.serverUrl || '';
    tokenInput.value = s.token || '';
  }).catch(() => {});

  api.getConnectionStatus().then(s => {
    statusDiv.textContent = s.connected ? `已连接: ${s.serverUrl}` : '未连接';
  }).catch(() => {});

  toggleBtn.addEventListener('click', () => {
    const isPassword = tokenInput.type === 'password';
    tokenInput.type = isPassword ? 'text' : 'password';
    toggleBtn.textContent = isPassword ? '隐藏' : '显示';
  });

  connectBtn.addEventListener('click', async () => {
    try {
      await api.saveSettings(urlInput.value, tokenInput.value);
      await api.connectServer(urlInput.value, tokenInput.value);
      showToast('连接成功', 'success');
      statusDiv.textContent = `已连接: ${urlInput.value}`;
    } catch (e) {
      showToast(`连接失败: ${e}`, 'error');
    }
  });

  disconnectBtn.addEventListener('click', async () => {
    try {
      await api.disconnect();
      showToast('已断开', 'success');
      statusDiv.textContent = '未连接';
    } catch (e) {
      showToast(`断开失败: ${e}`, 'error');
    }
  });

  discoverBtn.addEventListener('click', async () => {
    try {
      await api.startDiscovery();
      showToast('正在搜索...', 'success');
    } catch (e) {
      showToast(`搜索失败: ${e}`, 'error');
    }
  });

  return container;
}
