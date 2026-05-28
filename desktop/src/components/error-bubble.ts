import { escapeHtml, formatTime } from '../utils';
import type { Message } from '../types';

export function createErrorBubble(msg: Message): HTMLElement {
  const bubble = document.createElement('div');
  bubble.className = 'error-bubble';
  bubble.style.cssText = `
    background: #fef2f2;
    border: 1px solid #fecaca;
    border-left: 3px solid #ef4444;
    border-radius: 8px;
    padding: 12px;
    max-width: 80%;
    animation: shake 0.3s ease-in-out;
  `;

  bubble.innerHTML = `
    <div class="error-content" style="color:#991b1b;font-size:13px;white-space:pre-wrap;word-break:break-word;">${escapeHtml(msg.content || 'Unknown error')}</div>
    <div class="error-time" style="font-size:11px;color:#b91c1c;margin-top:4px;text-align:right;">${formatTime(msg.timestamp)}</div>
  `;

  return bubble;
}
