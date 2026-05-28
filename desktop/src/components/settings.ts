import { api } from '../api';
import { showToast } from './toast';
import { router } from '../router';
import QRCode from 'qrcode';

export function createSettings(): HTMLElement {
  const container = document.createElement('div');
  container.style.cssText = 'padding:var(--spacing-lg);max-width:480px;margin:0 auto;';

  container.innerHTML = `
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:var(--spacing-lg);">
      <button id="btn-back" style="padding:6px 12px;border:1px solid var(--border-color);border-radius:var(--radius-sm);font-size:13px;cursor:pointer;">← 返回</button>
      <h2 style="font-size:20px;font-weight:700;">设置</h2>
    </div>
    <div style="display:flex;flex-direction:column;gap:var(--spacing-md);">
      <div id="server-status" style="padding:var(--spacing-md);background:var(--bg-secondary);border-radius:var(--radius-md);border:1px solid var(--border-color);">
        <div style="font-size:13px;font-weight:600;margin-bottom:8px;">内嵌服务器</div>
        <div style="display:flex;align-items:center;gap:8px;">
          <div style="width:8px;height:8px;border-radius:50%;background:#22c55e;"></div>
          <span id="server-info" style="font-size:13px;color:var(--text-secondary);">正在连接...</span>
        </div>
      </div>
      <div id="notification-toggle">
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
          <input type="checkbox" id="notify-enabled" checked>
          <span style="font-size:13px;font-weight:600;">启用系统通知</span>
        </label>
        <p style="font-size:12px;color:var(--text-tertiary);margin-top:4px;">Agent 完成或出错时弹出 Windows 通知</p>
      </div>
      <div id="phone-config" style="margin-top:var(--spacing-lg);padding:var(--spacing-md);background:var(--bg-secondary);border-radius:var(--radius-md);border:1px solid var(--border-color);">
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

  const backBtn = container.querySelector('#btn-back') as HTMLButtonElement;
  const serverInfo = container.querySelector('#server-info') as HTMLElement;
  const phoneUrl = container.querySelector('#phone-url') as HTMLElement;
  const phoneToken = container.querySelector('#phone-token') as HTMLElement;
  const qrContainer = container.querySelector('.qr-container') as HTMLElement;

  backBtn.addEventListener('click', () => router.navigate('dashboard'));

  // Load notification settings
  api.loadSettings().then(s => {
    const notifyCheckbox = container.querySelector('#notify-enabled') as HTMLInputElement;
    if (notifyCheckbox) {
      notifyCheckbox.checked = s.notificationsEnabled !== false;
      notifyCheckbox.addEventListener('change', async () => {
        try {
          await api.saveSettings(undefined, undefined, notifyCheckbox.checked);
          showToast({ type: 'success', message: notifyCheckbox.checked ? '通知已开启' : '通知已关闭' });
        } catch (e) {
          showToast({ type: 'error', message: `保存失败: ${e}` });
        }
      });
    }
  }).catch(() => {});

  // Load server connection info for phone pairing
  api.getConnectInfo().then(async (info) => {
    serverInfo.textContent = `运行中 — ${info.url}`;
    phoneUrl.textContent = info.url;
    phoneToken.textContent = info.token;

    // Generate QR code
    try {
      qrContainer.innerHTML = '';
      const canvas = document.createElement('canvas');
      await QRCode.toCanvas(canvas, JSON.stringify(info), {
        width: 200,
        margin: 2,
        color: { dark: '#000000', light: '#ffffff' },
      });
      qrContainer.appendChild(canvas);
    } catch (e) {
      console.warn('QR code generation failed:', e);
    }
  }).catch(() => {
    serverInfo.textContent = '连接失败';
  });

  return container;
}
