import { api } from '../api';
import { showToast } from './toast';
import { router } from '../router';
import QRCode from 'qrcode';

function getLocalIp(): string {
  // In Tauri, we'll use the hostname or a fallback
  // The user can check their PC's IP with ipconfig
  return 'YOUR_PC_IP';
}

export function createSettings(): HTMLElement {
  const container = document.createElement('div');
  container.style.cssText = 'padding:var(--spacing-lg);max-width:480px;margin:0 auto;';

  container.innerHTML = `
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:var(--spacing-lg);">
      <button id="btn-back" style="padding:6px 12px;border:1px solid var(--border-color);border-radius:var(--radius-sm);font-size:13px;cursor:pointer;">← 返回</button>
      <h2 style="font-size:20px;font-weight:700;">设置</h2>
    </div>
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
      <div id="notification-toggle" style="margin-top:var(--spacing-lg);">
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
          <input type="checkbox" id="notify-enabled" checked>
          <span style="font-size:13px;font-weight:600;">启用系统通知</span>
        </label>
        <p style="font-size:12px;color:var(--text-tertiary);margin-top:4px;">Agent 完成或出错时弹出 Windows 通知</p>
      </div>
      <div id="phone-config" style="margin-top:var(--spacing-lg);padding:var(--spacing-md);background:var(--bg-secondary);border-radius:var(--radius-md);border:1px solid var(--border-color);display:none;">
        <div style="font-size:13px;font-weight:600;margin-bottom:var(--spacing-sm);">手机连接</div>
        <div style="text-align:center;margin-bottom:12px;">
          <div class="qr-container" style="display:inline-block;padding:8px;background:white;border-radius:8px;"></div>
          <p style="font-size:12px;color:var(--text-tertiary);margin-top:8px;">用 Android App 扫描二维码自动连接</p>
        </div>
        <details style="font-size:12px;">
          <summary style="cursor:pointer;color:var(--text-secondary);">手动连接信息</summary>
          <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:12px;color:var(--text-tertiary);width:60px;">地址：</span>
              <code id="phone-url" style="flex:1;padding:4px 8px;background:var(--bg-card);border-radius:4px;font-size:13px;user-select:all;"></code>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:12px;color:var(--text-tertiary);width:60px;">Token：</span>
              <code id="phone-token" style="flex:1;padding:4px 8px;background:var(--bg-card);border-radius:4px;font-size:13px;user-select:all;"></code>
            </div>
          </div>
        </details>
      </div>
    </div>
  `;

  const urlInput = container.querySelector('#settings-url') as HTMLInputElement;
  const tokenInput = container.querySelector('#settings-token') as HTMLInputElement;
  const toggleBtn = container.querySelector('#toggle-token') as HTMLButtonElement;
  const connectBtn = container.querySelector('#btn-connect') as HTMLButtonElement;
  const disconnectBtn = container.querySelector('#btn-disconnect') as HTMLButtonElement;
  const discoverBtn = container.querySelector('#btn-discover') as HTMLButtonElement;
  const statusDiv = container.querySelector('#connection-status') as HTMLDivElement;
  const backBtn = container.querySelector('#btn-back') as HTMLButtonElement;
  const phoneConfig = container.querySelector('#phone-config') as HTMLElement;
  const phoneUrl = container.querySelector('#phone-url') as HTMLElement;
  const phoneToken = container.querySelector('#phone-token') as HTMLElement;

  backBtn.addEventListener('click', () => router.navigate('dashboard'));

  api.loadSettings().then(s => {
    urlInput.value = s.serverUrl || '';
    tokenInput.value = s.token || '';
    const notifyCheckbox = container.querySelector('#notify-enabled') as HTMLInputElement;
    if (notifyCheckbox) {
      notifyCheckbox.checked = s.notificationsEnabled !== false;
      notifyCheckbox.addEventListener('change', async () => {
        try {
          await api.saveSettings(urlInput.value, tokenInput.value, notifyCheckbox.checked);
          showToast(notifyCheckbox.checked ? '通知已开启' : '通知已关闭', 'success');
        } catch (e) {
          showToast(`保存失败: ${e}`, 'error');
        }
      });
    }
  }).catch(() => {});

  api.getConnectionStatus().then(async (s) => {
    statusDiv.textContent = s.connected ? `已连接: ${s.serverUrl}` : '未连接';
    if (s.connected && phoneConfig) {
      phoneConfig.style.display = 'block';
      // Generate QR code from connect-info
      const serverUrl = s.serverUrl || 'http://localhost:3000';
      try {
        const resp = await fetch(`${serverUrl}/api/connect-info`);
        const info = await resp.json();
        const qrContainer = phoneConfig.querySelector('.qr-container') as HTMLElement;
        if (qrContainer) {
          qrContainer.innerHTML = '';
          const canvas = document.createElement('canvas');
          await QRCode.toCanvas(canvas, JSON.stringify(info), {
            width: 200,
            margin: 2,
            color: { dark: '#000000', light: '#ffffff' },
          });
          qrContainer.appendChild(canvas);
        }
        phoneUrl.textContent = info.url;
        phoneToken.textContent = info.token;
      } catch (_) {
        // Fallback: show manual info
        const url = serverUrl;
        phoneUrl.textContent = url.replace('localhost', getLocalIp()).replace('127.0.0.1', getLocalIp());
        api.loadSettings().then(settings => {
          phoneToken.textContent = settings.token || '(auto)';
        });
      }
    }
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
      document.dispatchEvent(new CustomEvent('connection-change', {
        detail: { connected: false, serverUrl: '', reconnecting: false, agentCount: 0 }
      }));
      showToast('已断开', 'success');
      statusDiv.textContent = '未连接';
      if (phoneConfig) phoneConfig.style.display = 'none';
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
