import { alertIcon } from '../icons';

export function createConnectionBanner(): HTMLElement {
  const banner = document.createElement('div');
  banner.className = 'connection-banner hidden';
  banner.id = 'connection-banner';
  banner.setAttribute('role', 'alert');
  banner.setAttribute('aria-live', 'assertive');
  banner.innerHTML = `${alertIcon} <span>连接已断开，正在尝试重连...</span> <button class="connection-banner-close" aria-label="关闭">×</button>`;

  const closeBtn = banner.querySelector('.connection-banner-close')!;
  closeBtn.addEventListener('click', () => {
    banner.classList.add('hidden');
    banner.dataset.dismissed = 'true';
  });

  return banner;
}

export function showConnectionBanner(): void {
  const banner = document.getElementById('connection-banner');
  if (banner) {
    banner.classList.remove('hidden');
    delete banner.dataset.dismissed;
  }
}

export function hideConnectionBanner(): void {
  const banner = document.getElementById('connection-banner');
  if (banner) banner.classList.add('hidden');
}
