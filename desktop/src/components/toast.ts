type ToastType = 'success' | 'error' | 'warning';

const toasts: HTMLElement[] = [];
const MAX_TOASTS = 3;

export function showToast(message: string, type: ToastType = 'success', duration = 3000) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.style.cssText = `
      position: fixed; top: 16px; right: 16px; z-index: 9999;
      display: flex; flex-direction: column; gap: 8px;
    `;
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  const colors = { success: '#22c55e', error: '#ef4444', warning: '#eab308' };
  toast.style.cssText = `
    padding: 12px 20px; border-radius: var(--radius-sm);
    background: ${colors[type]}; color: white; font-size: 14px;
    box-shadow: var(--shadow-md); animation: fadeIn 0.3s ease;
    min-width: 200px; max-width: 400px;
  `;
  toast.textContent = message;
  container.appendChild(toast);
  toasts.push(toast);

  while (toasts.length > MAX_TOASTS) {
    const old = toasts.shift();
    old?.remove();
  }

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.3s ease';
    setTimeout(() => {
      toast.remove();
      const idx = toasts.indexOf(toast);
      if (idx >= 0) toasts.splice(idx, 1);
    }, 300);
  }, duration);
}
