import type { Message } from '../types';
import { formatTime, escapeHtml } from '../utils';

export function createMessageBubble(msg: Message): HTMLElement {
  const bubble = document.createElement('div');
  bubble.className = 'message-bubble';
  bubble.dataset.messageId = msg.id;

  let content = msg.content || '';
  const wasTruncated = msg.truncated || content.length > 32768;
  if (content.length > 32768) content = content.slice(0, 32768);

  bubble.style.cssText = `
    background: var(--bg-secondary);
    border-radius: 8px;
    padding: 12px;
    max-width: 80%;
    white-space: pre-wrap;
    word-break: break-word;
    animation: fadeIn 0.2s ease;
    position: relative;
  `;

  bubble.innerHTML = `
    <div class="bubble-content">${escapeHtml(content)}${wasTruncated ? '<span class="truncated-mark" style="color:var(--text-tertiary);font-size:12px;"> [truncated]</span>' : ''}</div>
    <div class="bubble-time" style="font-size:11px;color:var(--text-tertiary);margin-top:4px;text-align:right;">${formatTime(msg.timestamp)}</div>
  `;

  return bubble;
}
