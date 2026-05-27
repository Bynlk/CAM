import { api } from '../api';
import { router } from '../router';
import { createSidebar } from './sidebar';
import { createMessageList, appendMessageTo } from './message-list';
import type { Message } from '../types';

export function createMonitor(agentId: string): HTMLElement {
  const container = document.createElement('div');
  container.className = 'monitor';

  const sidebar = createSidebar(agentId, (newId) => {
    router.navigate('monitor', { agentId: newId });
  });
  container.appendChild(sidebar);

  const main = document.createElement('div');
  main.className = 'monitor-main';

  const bar = document.createElement('div');
  bar.className = 'monitor-bar';
  bar.style.cssText = `
    display:flex;align-items:center;gap:8px;padding:8px 16px;
    border-bottom:1px solid var(--border-color);flex-shrink:0;
  `;
  bar.innerHTML = `<button class="btn-back" style="font-size:13px;color:var(--accent);padding:4px 8px;border-radius:var(--radius-sm);">← 返回</button><span class="monitor-agent-name" style="font-size:14px;font-weight:600;"></span>`;
  bar.querySelector('.btn-back')!.addEventListener('click', () => router.navigate('dashboard'));
  main.appendChild(bar);

  const messageList = createMessageList(agentId);
  main.appendChild(messageList);

  container.appendChild(main);

  loadHistory(messageList, agentId);

  const handler = (e: Event) => {
    const msg = (e as CustomEvent).detail as Message;
    if (msg.agentId === agentId) {
      appendMessageTo(messageList, msg);
    }
  };
  document.addEventListener('new-message', handler);

  return container;
}

async function loadHistory(messageList: HTMLElement, agentId: string) {
  try {
    const messages = await api.getMessages(agentId, undefined, 100);
    for (const msg of messages) {
      appendMessageTo(messageList, msg);
    }
  } catch (e) {
    console.warn('Failed to load history:', e);
  }
}
