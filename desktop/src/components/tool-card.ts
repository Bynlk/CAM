import { toolIcon, checkIcon, copyIcon, chevronIcon } from '../icons';
import { escapeHtml } from '../utils';
import type { Message } from '../types';

export function createToolCallCard(message: Message): HTMLElement {
  const card = document.createElement('div');
  card.className = 'tool-card tool-card-call';

  const bodyContent = message.toolInput
    ? (typeof message.toolInput === 'string' ? message.toolInput : JSON.stringify(message.toolInput, null, 2))
    : '';

  card.innerHTML = `
    <div class="tool-card-header">
      <span class="tool-card-icon">${toolIcon}</span>
      <span class="tool-card-label">工具调用</span>
      ${message.toolName ? `<span class="tool-card-name">${escapeHtml(message.toolName)}</span>` : ''}
      <div class="tool-card-actions">
        <button class="tool-card-copy" title="复制" aria-label="复制内容">${copyIcon}</button>
        <button class="tool-card-expand-btn" aria-expanded="false" aria-label="展开/折叠">${chevronIcon}</button>
      </div>
    </div>
    <div class="tool-card-body">${escapeHtml(bodyContent)}</div>
  `;

  setupCardInteractions(card, bodyContent);
  return card;
}

export function createToolResultCard(message: Message): HTMLElement {
  const card = document.createElement('div');
  card.className = 'tool-card tool-card-result';

  const bodyContent = message.toolResult || message.content || '';
  const displayContent = bodyContent.length > 500 ? bodyContent.slice(0, 500) + '...' : bodyContent;

  card.innerHTML = `
    <div class="tool-card-header">
      <span class="tool-card-icon">${checkIcon}</span>
      <span class="tool-card-label">工具结果</span>
      ${message.toolName ? `<span class="tool-card-name">${escapeHtml(message.toolName)}</span>` : ''}
      <div class="tool-card-actions">
        <button class="tool-card-copy" title="复制" aria-label="复制内容">${copyIcon}</button>
        <button class="tool-card-expand-btn" aria-expanded="false" aria-label="展开/折叠">${chevronIcon}</button>
      </div>
    </div>
    <div class="tool-card-body">${escapeHtml(displayContent)}</div>
  `;

  setupCardInteractions(card, bodyContent);
  return card;
}

function setupCardInteractions(card: HTMLElement, content: string): void {
  const header = card.querySelector('.tool-card-header')!;
  const expandBtn = card.querySelector('.tool-card-expand-btn') as HTMLElement | null;
  header.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('.tool-card-copy')) return;
    card.classList.toggle('expanded');
    if (expandBtn) {
      expandBtn.setAttribute('aria-expanded', card.classList.contains('expanded') ? 'true' : 'false');
    }
  });

  const copyBtn = card.querySelector('.tool-card-copy')!;
  copyBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(content);
      copyBtn.innerHTML = checkIcon;
      copyBtn.classList.add('copied');
      setTimeout(() => {
        copyBtn.innerHTML = copyIcon;
        copyBtn.classList.remove('copied');
      }, 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = content;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
  });
}

