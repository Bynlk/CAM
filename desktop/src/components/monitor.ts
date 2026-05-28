import { api } from '../api';
import { createSidebar } from './sidebar';
import { createMessageList, appendMessageTo } from './message-list';
import { backIcon, messageIcon, clockIcon } from '../icons';
import type { Message } from '../types';

export function createMonitor(agentId: string): HTMLElement {
  const container = document.createElement('div');
  container.className = 'monitor';

  const main = document.createElement('div');
  main.className = 'monitor-main';

  const bar = document.createElement('div');
  bar.className = 'monitor-bar';
  bar.innerHTML = `
    <button class="monitor-bar-back" title="返回" aria-label="返回仪表板">
      ${backIcon}
    </button>
    <span class="monitor-bar-name" id="monitor-agent-name">加载中...</span>
    <div class="monitor-bar-stats">
      <span class="monitor-bar-stat">
        ${messageIcon}
        <span id="monitor-msg-count">0</span>
      </span>
      <span class="monitor-bar-stat">
        ${clockIcon}
        <span id="monitor-running-time">-</span>
      </span>
    </div>
  `;

  const backBtn = bar.querySelector('.monitor-bar-back')!;
  backBtn.addEventListener('click', () => {
    window.location.hash = '#dashboard';
  });

  const messageArea = createMessageList(agentId);

  main.appendChild(bar);
  main.appendChild(messageArea);

  api.getAgents().then(agents => {
    const sidebar = createSidebar(agents, agentId, (id) => {
      window.location.hash = `#monitor/${id}`;
    });
    container.insertBefore(sidebar, main);
  }).catch(() => {});

  container.appendChild(main);

  let messageCount = 0;
  const msgCountEl = bar.querySelector('#monitor-msg-count')!;
  const nameEl = bar.querySelector('#monitor-agent-name')!;
  const runningEl = bar.querySelector('#monitor-running-time')!;

  loadHistory(messageArea, agentId, () => {
    messageCount++;
    msgCountEl.textContent = String(messageCount);
  });

  api.getAgents().then((agents) => {
    const agent = agents.find(a => a.id === agentId);
    if (agent) {
      nameEl.textContent = agent.name;
      if (agent.runningSince) {
        const updateDuration = () => {
          const ms = Date.now() - new Date(agent.runningSince!).getTime();
          runningEl.textContent = formatDuration(ms);
        };
        updateDuration();
        const durationTimer = setInterval(updateDuration, 1000);
        const observer = new MutationObserver(() => {
          if (!document.body.contains(container)) {
            clearInterval(durationTimer);
            observer.disconnect();
          }
        });
        observer.observe(document.body, { childList: true, subtree: true });
      }
    }
  }).catch(() => {});

  const handleNewMessage = (e: Event) => {
    const msg = (e as CustomEvent).detail as Message;
    if (msg.agentId !== agentId) return;
    appendMessageTo(messageArea, msg);
    messageCount++;
    msgCountEl.textContent = String(messageCount);
  };

  document.addEventListener('new-message', handleNewMessage);

  const observer = new MutationObserver(() => {
    if (!document.body.contains(container)) {
      document.removeEventListener('new-message', handleNewMessage);
      observer.disconnect();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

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

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${Math.floor(ms / 1000)}s`;
  if (ms < 3600000) return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
  return `${Math.floor(ms / 3600000)}h ${Math.floor((ms % 3600000) / 60000)}m`;
}
