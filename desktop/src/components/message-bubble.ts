import { escapeHtml, formatTime } from '../utils';
import type { Message } from '../types';

export function createMessageBubble(message: Message): HTMLElement {
  const bubble = document.createElement('div');
  bubble.className = 'message-bubble';

  const content = message.content || '';
  const isTruncated = content.length > 32768;
  const displayContent = isTruncated ? content.slice(0, 32768) : content;

  bubble.innerHTML = `
    <div class="message-bubble-content">${escapeHtml(displayContent)}</div>
    ${isTruncated ? '<div class="message-bubble-truncated">[内容已截断]</div>' : ''}
    <div class="message-bubble-time">${formatTime(message.timestamp)}</div>
  `;

  return bubble;
}
