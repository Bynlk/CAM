import { createMessageBubble } from './message-bubble';
import { createThinkingBlock, appendThinkingDelta, finishThinkingBlock } from './thinking-block';
import { createToolCallCard, createToolResultCard } from './tool-card';
import { createErrorBubble } from './error-bubble';
import { arrowDownIcon } from '../icons';
import { api } from '../api';
import type { Message } from '../types';

const MAX_DOM_MESSAGES = 2000;

export function createMessageList(agentId: string): HTMLElement {
  const container = document.createElement('div');
  container.className = 'message-area';
  container.id = `message-area-${agentId}`;

  const scrollBtn = document.createElement('button');
  scrollBtn.className = 'scroll-to-bottom hidden';
  scrollBtn.innerHTML = `${arrowDownIcon} <span>新消息</span>`;
  scrollBtn.addEventListener('click', () => {
    container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    scrollBtn.classList.add('hidden');
  });
  document.body.appendChild(scrollBtn);

  let autoScroll = true;
  let pendingMessages: Message[] = [];
  let rafScheduled = false;
  let loadingMore = false;

  function isNearBottom(): boolean {
    return container.scrollHeight - container.scrollTop - container.clientHeight < 80;
  }

  container.addEventListener('scroll', () => {
    autoScroll = isNearBottom();
    if (autoScroll) {
      scrollBtn.classList.add('hidden');
    }
  });

  container.addEventListener('scroll', async () => {
    if (container.scrollTop < 50 && !loadingMore) {
      loadingMore = true;
      try {
        const firstMsg = container.querySelector('[data-timestamp]') as HTMLElement;
        const before = firstMsg?.dataset.timestamp;
        if (before) {
          const older = await api.getMessages(agentId, Number(before));
          if (older.length > 0) {
            const prevHeight = container.scrollHeight;
            for (const msg of older.reverse()) {
              const el = createMessageElement(msg);
              container.insertBefore(el, container.firstChild);
            }
            container.scrollTop = container.scrollHeight - prevHeight;
          }
        }
      } catch {
        // Failed to load older messages — will retry on next scroll
      } finally {
        loadingMore = false;
      }
    }
  });

  function flushPending(): void {
    for (const msg of pendingMessages) {
      const el = createMessageElement(msg);
      container.appendChild(el);
    }
    pendingMessages = [];
    rafScheduled = false;

    while (container.children.length > MAX_DOM_MESSAGES) {
      container.removeChild(container.firstChild!);
    }

    if (autoScroll) {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    } else {
      scrollBtn.classList.remove('hidden');
    }
  }

  (container as any).__appendMessage = (msg: Message) => {
    pendingMessages.push(msg);
    if (!rafScheduled) {
      rafScheduled = true;
      requestAnimationFrame(flushPending);
    }
  };

  const observer = new MutationObserver(() => {
    if (!document.body.contains(container)) {
      scrollBtn.remove();
      observer.disconnect();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  return container;
}

export function appendMessageTo(container: HTMLElement, message: Message): void {
  if ((container as any).__appendMessage) {
    (container as any).__appendMessage(message);
  }
}

function createMessageElement(message: Message): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.dataset.timestamp = String(new Date(message.timestamp).getTime());

  switch (message.eventType) {
    case 'thinking_start':
      const block = createThinkingBlock();
      wrapper.appendChild(block);
      (wrapper as any).__thinkingBlock = block;
      break;
    case 'thinking_delta':
      const parent = document.querySelector('.message-area');
      const lastThinking = parent?.querySelector('[data-timestamp]:last-child') as any;
      if (lastThinking?.__thinkingBlock) {
        appendThinkingDelta(lastThinking.__thinkingBlock, message.content || '');
      }
      return wrapper;
    case 'thinking_end':
      const endParent = document.querySelector('.message-area');
      const endThinking = endParent?.querySelector('[data-timestamp]:last-child') as any;
      if (endThinking?.__thinkingBlock) {
        finishThinkingBlock(endThinking.__thinkingBlock);
      }
      return wrapper;
    case 'tool_use':
      wrapper.appendChild(createToolCallCard(message));
      break;
    case 'tool_result':
      wrapper.appendChild(createToolResultCard(message));
      break;
    case 'error':
      wrapper.appendChild(createErrorBubble(message));
      break;
    case 'text_delta':
    case 'complete':
    default:
      wrapper.appendChild(createMessageBubble(message));
      break;
  }

  return wrapper;
}
