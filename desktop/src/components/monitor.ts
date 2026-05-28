import { api } from '../api';
import { router } from '../router';
import { createSidebar } from './sidebar';
import { createMessageList, appendMessageTo } from './message-list';
import type { Message } from '../types';

export function createMonitor(agentId: string): HTMLElement {
  const container = document.createElement('div');
  container.className = 'monitor';

  // Load sidebar with agents
  api.getAgents().then(agents => {
    const sidebar = createSidebar(agents, agentId, (newId) => {
      window.location.hash = `#monitor/${newId}`;
    });
    container.insertBefore(sidebar, container.firstChild);
  });

  const main = document.createElement('div');
  main.className = 'monitor-main';

  const bar = document.createElement('div');
  bar.className = 'monitor-bar';
  bar.style.cssText = `
    display:flex;align-items:center;gap:8px;padding:8px 16px;
    border-bottom:1px solid var(--border-color);flex-shrink:0;
  `;
  bar.innerHTML = `
    <button class="btn-back" style="font-size:13px;color:var(--accent);padding:4px 8px;border-radius:var(--radius-sm);">← 返回</button>
    <span class="monitor-agent-name" style="font-size:14px;font-weight:600;"></span>
    <div class="monitor-stats" style="margin-left:auto;display:flex;gap:8px;font-size:12px;color:var(--text-tertiary);"></div>
  `;
  bar.querySelector('.btn-back')!.addEventListener('click', () => router.navigate('dashboard'));
  main.appendChild(bar);

  // Update stats on new messages
  const statsEl = bar.querySelector('.monitor-stats') as HTMLElement;
  const stats = { total: 0, text: 0, tool: 0, thinking: 0, error: 0 };
  const updateStats = (msg: Message) => {
    stats.total++;
    if (msg.eventType === 'text_delta' || msg.eventType === 'complete') stats.text++;
    else if (msg.eventType === 'tool_use' || msg.eventType === 'tool_result') stats.tool++;
    else if (msg.eventType.startsWith('thinking')) stats.thinking++;
    else if (msg.eventType === 'error') stats.error++;
    statsEl.textContent = `${stats.total} messages  \u{1F4DD}${stats.text} \u{1F527}${stats.tool} \u{1F4AD}${stats.thinking} ❌${stats.error}`;
  };

  const messageList = createMessageList(agentId);
  main.appendChild(messageList);

  container.appendChild(main);

  loadHistory(messageList, agentId, updateStats);

  const handler = (e: Event) => {
    const msg = (e as CustomEvent).detail as Message;
    if (msg.agentId === agentId) {
      appendMessageTo(messageList, msg);
      updateStats(msg);
    }
  };
  document.addEventListener('new-message', handler);

  return container;
}

async function loadHistory(messageList: HTMLElement, agentId: string, onMessage?: (msg: Message) => void) {
  try {
    const messages = await api.getMessages(agentId, undefined, 100);
    for (const msg of messages) {
      appendMessageTo(messageList, msg);
      onMessage?.(msg);
    }
  } catch (e) {
    console.warn('Failed to load history:', e);
  }
}
