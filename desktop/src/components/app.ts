import { router } from '../router';
import { initServerConnection, api } from '../api';
import { subscribeToEvents } from '../events';
import { createHeader } from './header';
import { createConnectionBanner, showConnectionBanner, hideConnectionBanner } from './connection-banner';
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
  main.setAttribute('role', 'main');
  app.appendChild(main);

  // Counter to detect stale navigation after async imports
  let navigationId = 0;

  router.on('dashboard', async () => {
    const nav = ++navigationId;
    const { createDashboard } = await import('./dashboard');
    if (nav !== navigationId) return; // stale navigation
    main.innerHTML = '';
    main.appendChild(createDashboard());
  });

  router.on('monitor', async (params) => {
    if (!params.agentId) { router.navigate('dashboard'); return; }
    const nav = ++navigationId;
    const { createMonitor } = await import('./monitor');
    if (nav !== navigationId) return; // stale navigation
    main.innerHTML = '';
    main.appendChild(createMonitor(params.agentId));
  });

  router.on('settings', async () => {
    const nav = ++navigationId;
    const { createSettings } = await import('./settings');
    if (nav !== navigationId) return; // stale navigation
    main.innerHTML = '';
    main.appendChild(createSettings());
  });

  // Connect to embedded server (always on localhost)
  try {
    const { port } = await initServerConnection();
    showToast({ type: 'success', message: `内嵌服务器已启动 (端口 ${port})` });
  } catch (e) {
    console.warn('Server connection failed:', e);
    showToast({ type: 'error', message: '服务器连接失败' });
  }

  // Subscribe to SSE events
  subscribeToEvents({
    onAgentUpdate: (agent) => {
      document.dispatchEvent(new CustomEvent('agent-update', { detail: agent }));
    },
    onConnectionStatus: (status) => {
      const s = status as ConnectionStatus;
      if (s.connected) {
        hideConnectionBanner();
      } else {
        showConnectionBanner();
      }
      document.dispatchEvent(new CustomEvent('connection-change', { detail: status }));
    },
    onMessage: (msg) => {
      document.dispatchEvent(new CustomEvent('new-message', { detail: msg }));
    },
    onNotification: async (payload: { title: string; body: string }) => {
      const settings = await api.loadSettings();
      if (settings.notificationsEnabled === false) return;
      sendNotification({ title: payload.title, body: payload.body });
    },
  });

  router.init();
  router.navigate('dashboard');
}
