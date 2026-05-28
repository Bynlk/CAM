import { api } from '../api';
import { createSidebar } from './sidebar';
import { createMessageList } from './message-list';
import { backIcon, messageIcon, clockIcon } from '../icons';
import { formatDuration } from '../utils';
import { router } from '../router';
import type { Message, Agent } from '../types';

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
    router.navigate('dashboard');
  });

  const messageList = createMessageList(agentId);

  main.appendChild(bar);
  main.appendChild(messageList.element);

  const agentsPromise = api.getAgents().catch(err => {
    console.error('Failed to load agents:', err);
    return [] as Agent[];
  });

  agentsPromise.then(agents => {
    const sidebar = createSidebar(agents, agentId, (id) => {
      router.navigate('monitor', { agentId: id });
    });
    container.insertBefore(sidebar, main);

    const agent = agents.find(a => a.id === agentId);
    if (agent) {
      const nameEl = bar.querySelector('#monitor-agent-name')!;
      nameEl.textContent = agent.name;
      if (agent.runningSince) {
        const runningEl = bar.querySelector('#monitor-running-time')!;
        const updateDuration = () => {
          const ms = Date.now() - new Date(agent.runningSince!).getTime();
          runningEl.textContent = formatDuration(ms);
        };
        updateDuration();
        const durationTimer = setInterval(updateDuration, 1000);
        const obs = new MutationObserver(() => {
          if (!document.body.contains(container)) {
            clearInterval(durationTimer);
            obs.disconnect();
          }
        });
        obs.observe(document.body, { childList: true, subtree: true });
      }
    }
  });

  container.appendChild(main);

  let messageCount = 0;
  const msgCountEl = bar.querySelector('#monitor-msg-count')!;

  loadHistory(messageList, agentId, () => {
    messageCount++;
    msgCountEl.textContent = String(messageCount);
  });

  const handleNewMessage = (e: Event) => {
    const msg = (e as CustomEvent).detail as Message;
    if (msg.agentId !== agentId) return;
    messageList.appendMessage(msg);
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

async function loadHistory(messageList: { appendMessage(msg: Message): void }, agentId: string, onMessage?: (msg: Message) => void) {
  try {
    const messages = await api.getMessages(agentId, undefined, 100);
    for (const msg of messages) {
      messageList.appendMessage(msg);
      onMessage?.(msg);
    }
  } catch (e) {
    console.warn('Failed to load history:', e);
  }
}
