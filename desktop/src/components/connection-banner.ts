import type { ConnectionStatus } from '../types';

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
  banner.style.background = '#fef3c7';
  banner.style.color = '#92400e';
  banner.style.animation = 'pulse 1.5s ease-in-out infinite';
  banner.innerHTML = `
    <div style="flex:1;">
      <strong>连接中断</strong>
      <span style="margin-left:8px;font-size:13px;color:#92400e;">正在自动重新连接...</span>
    </div>
  `;
}
