import type { ConnectionStatus } from '../types';
import { api } from '../api';
import { showToast } from './toast';

export function createConnectionBanner(): HTMLElement {
  const banner = document.createElement('div');
  banner.className = 'connection-banner';
  banner.style.cssText = `
    display: none; align-items: center; padding: 8px 16px;
    font-size: 14px; transition: all 0.3s ease;
  `;
  return banner;
}

export function updateConnectionBanner(banner: HTMLElement, status: ConnectionStatus) {
  if (status.connected) {
    banner.style.display = 'none';
    return;
  }
  banner.style.display = 'flex';
  if (status.reconnecting) {
    banner.style.background = '#fef3c7';
    banner.style.color = '#92400e';
    banner.style.animation = 'pulse 1.5s ease-in-out infinite';
    banner.innerHTML = `
      <div style="flex:1;">
        <strong>连接中断</strong>
        <span style="margin-left:8px;font-size:13px;color:#92400e;">正在重新连接...</span>
      </div>
      <button class="banner-action" style="padding:4px 12px;border-radius:var(--radius-sm);font-size:12px;background:#92400e;color:white;cursor:pointer;">取消重连</button>
    `;
    banner.querySelector('.banner-action')!.addEventListener('click', () => {
      api.disconnect();
      banner.style.display = 'none';
    });
  } else {
    banner.style.background = '#fecaca';
    banner.style.color = '#991b1b';
    banner.style.animation = 'none';
    banner.innerHTML = `
      <div style="flex:1;">
        <strong>未连接</strong>
        <span style="margin-left:8px;font-size:13px;color:#991b1b;">请检查服务器状态</span>
      </div>
      <button class="banner-action" style="padding:4px 12px;border-radius:var(--radius-sm);font-size:12px;background:#991b1b;color:white;cursor:pointer;">重新连接</button>
    `;
    banner.querySelector('.banner-action')!.addEventListener('click', async () => {
      try {
        const settings = await api.loadSettings();
        if (settings.serverUrl && settings.token) {
          await api.connectServer(settings.serverUrl, settings.token);
          showToast('重新连接成功', 'success');
        }
      } catch (_) {
        showToast('连接失败', 'error');
      }
    });
  }
}
