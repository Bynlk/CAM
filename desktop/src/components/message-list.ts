import type { Message } from '../types';
import { createMessageBubble } from './message-bubble';
import { createThinkingBlock, appendThinkingDelta, finishThinkingBlock } from './thinking-block';
import { createToolCallCard, createToolResultCard } from './tool-card';
import { createErrorBubble } from './error-bubble';
import { api } from '../api';

export function createMessageList(agentId: string): HTMLElement {
  const container = document.createElement('div');
  container.className = 'message-area';
  container.dataset.agentId = agentId;

  let autoScroll = true;
  let currentThinkingBlock: HTMLElement | null = null;
  let loadingMore = false;
  let hasMore = true;
  let oldestTimestamp: number | null = null;
  const MAX_DOM_MESSAGES = 2000;
  let messageCount = 0;
  const pendingMessages: Message[] = [];
  let rafScheduled = false;

  container.addEventListener('scroll', () => {
    const { scrollTop, scrollHeight, clientHeight } = container;
    autoScroll = scrollHeight - scrollTop - clientHeight < 50;

    if (scrollTop < 50 && !loadingMore && hasMore) {
      loadMore();
    }
  });

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    loadingMore = true;
    const prevHeight = container.scrollHeight;
    try {
      const messages = await api.getMessages(agentId, oldestTimestamp || undefined, 50);
      if (messages.length === 0) {
        hasMore = false;
        return;
      }
      for (const msg of messages) {
        const el = createMessageElement(msg);
        if (el) container.insertBefore(el, container.firstChild);
      }
      oldestTimestamp = messages[0].timestamp;
      container.scrollTop = container.scrollHeight - prevHeight;
    } catch (e) {
      console.warn('Failed to load more messages:', e);
    } finally {
      loadingMore = false;
    }
  }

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

  function flushPending() {
    rafScheduled = false;
    const fragment = document.createDocumentFragment();
    for (const msg of pendingMessages) {
      const el = createMessageElement(msg);
      if (el) fragment.appendChild(el);
    }
    pendingMessages.length = 0;
    container.appendChild(fragment);
    messageCount = container.children.length;
    if (messageCount > MAX_DOM_MESSAGES) {
      const excess = messageCount - MAX_DOM_MESSAGES;
      for (let i = 0; i < excess; i++) {
        container.removeChild(container.firstChild!);
      }
    }
    scrollToBottom();
  }

  function createMessageElement(msg: Message): HTMLElement | null {
    switch (msg.eventType) {
      case 'text_delta':
      case 'complete':
        return createMessageBubble(msg);
      case 'tool_use':
        return createToolCallCard(msg);
      case 'tool_result':
        return createToolResultCard(msg);
      case 'error':
        return createErrorBubble(msg);
      default:
        return createMessageBubble(msg);
    }
  }

  function appendMessage(msg: Message) {
    switch (msg.eventType) {
      case 'thinking_start':
        currentThinkingBlock = createThinkingBlock();
        container.appendChild(currentThinkingBlock);
        scrollToBottom();
        return;
      case 'thinking_delta':
        if (currentThinkingBlock) {
          appendThinkingDelta(currentThinkingBlock, msg.content || '');
          scrollToBottom();
          return;
        }
        break;
      case 'thinking_end':
        if (currentThinkingBlock) {
          finishThinkingBlock(currentThinkingBlock);
          currentThinkingBlock = null;
          scrollToBottom();
          return;
        }
        break;
      default:
        currentThinkingBlock = null;
    }

    pendingMessages.push(msg);
    if (!rafScheduled) {
      rafScheduled = true;
      requestAnimationFrame(flushPending);
    }
  }

  (container as any).__appendMessage = appendMessage;

  return container;
}

export function appendMessageTo(container: HTMLElement, msg: Message) {
  const fn = (container as any).__appendMessage;
  if (fn) fn(msg);
}
