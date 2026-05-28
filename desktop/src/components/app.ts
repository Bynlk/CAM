import { router } from '../router';
import { api } from '../api';
import { subscribeToEvents } from '../events';
import { createHeader } from './header';
import { createConnectionBanner, updateConnectionBanner } from './connection-banner';
import { showToast } from './toast';
import { sendNotification } from '@tauri-apps/plugin-notification';
import type { ConnectionStatus } from '../types';

export async function initApp() {
  const app = document.querySelector<HTMLDivElement>('#app')!;
  app.innerHTML = '';

  const header = createHeader();
  app.appendChild(header);

  const banner = createConnectionBanner();
  app.appendChild(banner);

  const main = document.createElement('main');
  main.className = 'app-main';
  main.style.cssText = 'flex:1;overflow-y:auto;';
  app.appendChild(main);

  router.on('dashboard', async () => {
    const { createDashboard } = await import('./dashboard');
    main.innerHTML = '';
    main.appendChild(createDashboard());
  });

  router.on('monitor', async (params) => {
    const { createMonitor } = await import('./monitor');
    main.innerHTML = '';
    main.appendChild(createMonitor(params.agentId));
  });

  router.on('settings', async () => {
    const { createSettings } = await import('./settings');
    main.innerHTML = '';
    main.appendChild(createSettings());
  });

  async function doConnect(serverUrl: string, token: string) {
    await api.saveSettings(serverUrl, token);
    await api.connectServer(serverUrl, token);
    document.dispatchEvent(new CustomEvent('connection-change', {
      detail: { connected: true, serverUrl, reconnecting: false, agentCount: 0 }
    }));
  }

  async function tryAutoConnect(): Promise<boolean> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const config = await fetch('http://localhost:3900/api/config', {
        signal: controller.signal,
      }).then(r => r.json());
      clearTimeout(timeout);
      if (config.token) {
        await doConnect(`http://localhost:${config.port}`, config.token);
        showToast('自动连接成功', 'success');
        return true;
      }
    } catch (_) {
      clearTimeout(timeout);
    }
    return false;
  }

  try {
    const settings = await api.loadSettings();
    if (settings.serverUrl && settings.token) {
      await doConnect(settings.serverUrl, settings.token);
      showToast('已连接到服务器', 'success');
    } else {
      if (await tryAutoConnect()) return;
      showOnboarding(main);
    }
  } catch (e) {
    console.warn('Auto-connect failed:', e);
    if (await tryAutoConnect()) return;
    showOnboarding(main);
  }

  subscribeToEvents({
    onAgentUpdate: (agent) => {
      document.dispatchEvent(new CustomEvent('agent-update', { detail: agent }));
    },
    onConnectionStatus: (status) => {
      updateConnectionBanner(banner, status as ConnectionStatus);
      document.dispatchEvent(new CustomEvent('connection-change', { detail: status }));
    },
    onMessage: (msg) => {
      document.dispatchEvent(new CustomEvent('new-message', { detail: msg }));
    },
    onNotification: (payload: any) => {
      sendNotification({
        title: payload.title,
        body: payload.body,
      });
    },
  });

  router.init();
  router.navigate('dashboard');
}

function showOnboarding(main: HTMLElement) {
  main.innerHTML = '';
  const onboard = document.createElement('div');
  onboard.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;gap:24px;padding:32px;';
  onboard.innerHTML = `
    <div style="text-align:center;">
      <h2 style="font-size:24px;font-weight:700;margin-bottom:8px;">欢迎使用 CAM</h2>
      <p style="font-size:14px;color:var(--text-secondary);">Claude Agent Monitor - 请输入服务器地址和 Token</p>
    </div>
    <div style="display:flex;flex-direction:column;gap:12px;width:100%;max-width:360px;">
      <input id="onboard-url" type="text" placeholder="服务器地址 (http://localhost:3000)" style="padding:10px 14px;border:1px solid var(--border-color);border-radius:var(--radius-sm);font-size:14px;background:var(--bg-card);color:var(--text-primary);">
      <input id="onboard-token" type="password" placeholder="Token" style="padding:10px 14px;border:1px solid var(--border-color);border-radius:var(--radius-sm);font-size:14px;background:var(--bg-card);color:var(--text-primary);">
      <button id="onboard-submit" style="padding:10px 24px;border-radius:var(--radius-sm);background:var(--accent);color:white;font-size:14px;font-weight:600;">连接</button>
    </div>
  `;
  main.appendChild(onboard);

  onboard.querySelector('#onboard-submit')!.addEventListener('click', async () => {
    const url = (onboard.querySelector('#onboard-url') as HTMLInputElement).value;
    const token = (onboard.querySelector('#onboard-token') as HTMLInputElement).value;
    if (!url || !token) {
      showToast('请填写完整信息', 'warning');
      return;
    }
    try {
      await api.saveSettings(url, token);
      await api.connectServer(url, token);
      showToast('连接成功', 'success');
      router.navigate('dashboard');
    } catch (e) {
      showToast(`连接失败: ${e}`, 'error');
    }
  });
}
