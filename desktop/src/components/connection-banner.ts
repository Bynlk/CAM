import { alertIcon } from '../icons';

export function createConnectionBanner(): HTMLElement {
  const banner = document.createElement('div');
  banner.className = 'connection-banner hidden';
  banner.id = 'connection-banner';
  banner.setAttribute('role', 'alert');
  banner.setAttribute('aria-live', 'assertive');
  banner.innerHTML = `${alertIcon} <span>连接已断开，正在尝试重连...</span>`;
  return banner;
}

export function showConnectionBanner(): void {
  const banner = document.getElementById('connection-banner');
  if (banner) banner.classList.remove('hidden');
}

export function hideConnectionBanner(): void {
  const banner = document.getElementById('connection-banner');
  if (banner) banner.classList.add('hidden');
}
