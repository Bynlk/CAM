import { alertIcon, checkIcon } from '../icons';
import { escapeHtml } from '../utils';

type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastOptions {
  type: ToastType;
  message: string;
  duration?: number;
}

let container: HTMLElement | null = null;

function getContainer(): HTMLElement {
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    container.id = 'toast-container';
    container.setAttribute('role', 'status');
    container.setAttribute('aria-live', 'polite');
    document.body.appendChild(container);
  }
  return container;
}

export function showToast(options: ToastOptions): void {
  const { type, message, duration = 3000 } = options;
  const parent = getContainer();

  while (parent.children.length >= 3) {
    parent.removeChild(parent.firstChild!);
  }

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.setAttribute('role', 'alert');

  const iconMap: Record<ToastType, string> = {
    success: checkIcon,
    error: alertIcon,
    warning: alertIcon,
    info: alertIcon,
  };

  toast.innerHTML = `
    <span class="toast-icon">${iconMap[type]}</span>
    <span class="toast-message">${escapeHtml(message)}</span>
    <button class="toast-close" aria-label="关闭">&times;</button>
  `;

  const closeBtn = toast.querySelector('.toast-close')!;
  closeBtn.addEventListener('click', () => dismissToast(toast));

  parent.appendChild(toast);

  if (duration > 0) {
    setTimeout(() => dismissToast(toast), duration);
  }
}

function dismissToast(toast: HTMLElement): void {
  if (!toast.parentElement) return;
  toast.classList.add('dismissing');
  setTimeout(() => toast.remove(), 200);
}
