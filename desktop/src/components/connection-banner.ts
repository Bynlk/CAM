import type { ConnectionStatus } from '../types';

export function createConnectionBanner(): HTMLElement {
  const banner = document.createElement('div');
  banner.className = 'connection-banner';
  banner.style.cssText = `
    display: none; padding: 8px 16px; text-align: center;
    font-size: 14px; transition: all 0.3s ease;
  `;
  return banner;
}

export function updateConnectionBanner(banner: HTMLElement, status: ConnectionStatus) {
  if (status.connected) {
    banner.style.display = 'none';
    return;
  }
  banner.style.display = 'block';
  if (status.reconnecting) {
    banner.style.background = '#fef3c7';
    banner.style.color = '#92400e';
    banner.textContent = '正在重连...';
    banner.style.animation = 'pulse 1.5s ease-in-out infinite';
  } else {
    banner.style.background = '#fecaca';
    banner.style.color = '#991b1b';
    banner.textContent = '服务器连接已断开';
    banner.style.animation = 'none';
  }
}
