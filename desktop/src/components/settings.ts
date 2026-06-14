import { api } from '../api';
import { serverIcon, bellIcon, phoneIcon, backIcon, infoIcon } from '../icons';
import { showToast } from './toast';
import { router } from '../router';

export function createSettings(): HTMLElement {
  const container = document.createElement('div');
  container.className = 'settings';

  container.innerHTML = `
    <button class="settings-back" id="settings-back">
      ${backIcon}
      <span>返回</span>
    </button>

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
          <label class="settings-item-label" for="notification-toggle">系统通知</label>
          <div class="settings-item-desc">Agent 完成或出错时发送通知</div>
        </div>
        <div class="toggle">
          <input type="checkbox" id="notification-toggle">
          <label class="toggle-slider" for="notification-toggle"></label>
        </div>
      </div>
    </div>

    <div class="settings-section">
      <div class="settings-section-header">
        ${phoneIcon}
        <span>手机配对</span>
      </div>
      <div class="settings-qr" id="qr-section">
        <div class="qr-container"></div>
        <div class="settings-qr-hint">使用 CAM Android 扫码连接</div>
      </div>
      <details>
        <summary class="settings-item settings-summary">
          <div class="settings-item-label">手动连接信息</div>
        </summary>
        <div class="settings-connection-info" id="connection-info">加载中...</div>
      </details>
    </div>

    <div class="settings-section">
      <div class="settings-section-header">
        ${infoIcon}
        <span>关于</span>
      </div>
      <div class="settings-item">
        <div class="settings-item-info">
          <div class="settings-item-label">CAM Desktop</div>
          <div class="settings-item-desc">v1.0.0 · Claude Agent Monitor</div>
        </div>
      </div>
      <div class="settings-item">
        <div class="settings-item-info">
          <div class="settings-item-desc">
            实时监控 Claude Code Agent 运行状态<br>
            MIT License · Copyright 2026 CAM
          </div>
        </div>
      </div>
    </div>

    <div class="settings-version">CAM Desktop v1.0.0</div>
  `;

  // Back button
  const backBtn = container.querySelector('#settings-back')!;
  backBtn.addEventListener('click', () => router.navigate('dashboard'));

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
    toggle.checked = settings.notificationsEnabled !== false;
  }).catch(err => {
    console.error('Failed to load settings:', err);
  });

  toggle.addEventListener('change', async () => {
    try {
      await api.saveSettings(undefined, undefined, toggle.checked);
      showToast({ type: 'success', message: toggle.checked ? '通知已开启' : '通知已关闭' });
    } catch {
      showToast({ type: 'error', message: '保存失败' });
    }
  });

  // Connection info
  api.getConnectInfo().then(info => {
    const el = container.querySelector('#connection-info');
    if (el && info) {
      el.textContent = `地址: ${info.url}`;
    }

    // QR code — encode cam://host:port without token (security fix)
    const qrContainer = container.querySelector('.qr-container') as HTMLElement;
    if (qrContainer && info) {
      import('qrcode').then(async (QRCode) => {
        try {
          const canvas = document.createElement('canvas');
          await QRCode.toCanvas(canvas, `cam://${info.host}:${info.port}`, {
            width: 180,
            margin: 2,
          });
          qrContainer.innerHTML = '';
          qrContainer.appendChild(canvas);
        } catch (e) {
          console.warn('[Settings] QR code generation failed:', e);
        }
      }).catch((e) => { console.warn('[Settings] Failed to load qrcode library:', e); });
    }
  }).catch((e) => { console.warn('[Settings] QR code render failed:', e); });

  return container;
}
