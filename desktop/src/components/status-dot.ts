import type { AgentStatus } from '../types';

export function createStatusDot(status: AgentStatus): HTMLElement {
  const dot = document.createElement('div');
  dot.className = 'status-dot';
  dot.dataset.status = status;
  updateStatusDot(dot, status);
  return dot;
}

export function updateStatusDot(dot: HTMLElement, status: AgentStatus) {
  dot.dataset.status = status;
  dot.style.cssText = `
    width: 12px; height: 12px; border-radius: 50%;
    background: var(--status-${status.toLowerCase()});
    flex-shrink: 0;
  `;
  dot.style.animation = 'none';
  dot.offsetHeight;
  switch (status) {
    case 'RUNNING': dot.style.animation = 'breathe 2s ease-in-out infinite'; break;
    case 'RETRYING': dot.style.animation = 'blink 0.5s ease-in-out infinite'; break;
    case 'COMPLETED': dot.style.animation = 'flash 1.5s ease-in-out 1'; break;
    default: break;
  }
}
