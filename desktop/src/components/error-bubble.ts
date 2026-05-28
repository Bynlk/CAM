import { escapeHtml, formatTime } from '../utils';
import type { Message } from '../types';

export function createErrorBubble(message: Message): HTMLElement {
  const bubble = document.createElement('div');
  bubble.className = 'error-bubble';
  bubble.setAttribute('role', 'alert');
  bubble.innerHTML = `
    <div class="error-bubble-content">${escapeHtml(message.content || '发生未知错误')}</div>
    <div class="error-bubble-time">${formatTime(message.timestamp)}</div>
  `;
  setTimeout(() => bubble.classList.add('shake'), 200);
  return bubble;
}
