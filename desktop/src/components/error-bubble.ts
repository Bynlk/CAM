import type { Message } from '../types';

export function createErrorBubble(message: Message): HTMLElement {
  const bubble = document.createElement('div');
  bubble.className = 'error-bubble';
  bubble.innerHTML = `
    <div class="error-bubble-content">${escapeHtml(message.content || '发生未知错误')}</div>
    <div class="error-bubble-time">${formatTime(message.timestamp)}</div>
  `;
  return bubble;
}

function escapeHtml(str: string): string {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatTime(ts: string | number): string {
  const date = new Date(ts);
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
