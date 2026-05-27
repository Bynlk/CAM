import type { Message } from '../types';
import { createMessageBubble } from './message-bubble';
import { createThinkingBlock, appendThinkingContent, finishThinking } from './thinking-block';
import { createToolCallCard, createToolResultCard } from './tool-card';
import { createErrorBubble } from './error-bubble';

export function createMessageList(agentId: string): HTMLElement {
  const container = document.createElement('div');
  container.className = 'message-area';
  container.dataset.agentId = agentId;

  let autoScroll = true;
  let currentThinkingBlock: HTMLElement | null = null;

  container.addEventListener('scroll', () => {
    const { scrollTop, scrollHeight, clientHeight } = container;
    autoScroll = scrollHeight - scrollTop - clientHeight < 50;
  });

  const scrollBtn = document.createElement('button');
  scrollBtn.className = 'scroll-bottom-btn';
  scrollBtn.textContent = '↓ 新消息';
  scrollBtn.style.cssText = `
    display:none; position:fixed; bottom:20px; right:20px;
    padding:8px 16px; border-radius:var(--radius-sm);
    background:var(--accent); color:white; font-size:13px;
    box-shadow:var(--shadow-md); z-index:100;
  `;
  scrollBtn.addEventListener('click', () => {
    container.scrollTop = container.scrollHeight;
    autoScroll = true;
    scrollBtn.style.display = 'none';
  });
  document.body.appendChild(scrollBtn);

  function scrollToBottom() {
    if (autoScroll) {
      container.scrollTop = container.scrollHeight;
    } else {
      scrollBtn.style.display = 'block';
    }
  }

  function appendMessage(msg: Message) {
    let el: HTMLElement;

    switch (msg.eventType) {
      case 'text_delta':
      case 'complete':
        el = createMessageBubble(msg);
        currentThinkingBlock = null;
        break;
      case 'thinking_start':
        currentThinkingBlock = createThinkingBlock();
        el = currentThinkingBlock;
        break;
      case 'thinking_delta':
        if (currentThinkingBlock) {
          appendThinkingContent(currentThinkingBlock, msg.content || '');
          scrollToBottom();
          return;
        }
        el = createMessageBubble(msg);
        break;
      case 'thinking_end':
        if (currentThinkingBlock) {
          finishThinking(currentThinkingBlock);
          currentThinkingBlock = null;
          scrollToBottom();
          return;
        }
        el = createMessageBubble(msg);
        break;
      case 'tool_use':
        el = createToolCallCard(msg);
        currentThinkingBlock = null;
        break;
      case 'tool_result':
        el = createToolResultCard(msg);
        currentThinkingBlock = null;
        break;
      case 'error':
        el = createErrorBubble(msg);
        currentThinkingBlock = null;
        break;
      default:
        el = createMessageBubble(msg);
        currentThinkingBlock = null;
    }

    container.appendChild(el);
    scrollToBottom();
  }

  (container as any).__appendMessage = appendMessage;

  return container;
}

export function appendMessageTo(container: HTMLElement, msg: Message) {
  const fn = (container as any).__appendMessage;
  if (fn) fn(msg);
}
