import { api } from '../api';
import { createAgentCard, updateAgentCard } from './agent-card';
import { createLoadingSkeleton } from './loading-skeleton';
import { createEmptyState } from './empty-state';
import { router } from '../router';
import type { Agent } from '../types';

export function createDashboard(): HTMLElement {
  const container = document.createElement('div');
  container.className = 'dashboard';

  const grid = document.createElement('div');
  grid.className = 'dashboard-grid';
  container.appendChild(grid);

  grid.appendChild(createLoadingSkeleton());

  loadAgents(grid);

  const handler = (e: Event) => {
    const agent = (e as CustomEvent).detail;
    const card = grid.querySelector(`[data-agent-id="${agent.agentId}"]`) as HTMLElement;
    if (card) updateAgentCard(card, agent as Agent);
  };
  document.addEventListener('agent-update', handler);

  // Refresh running agents every 10 seconds for live runtime display
  const refreshTimer = setInterval(async () => {
    try {
      const agents = await api.getAgents();
      for (const agent of agents) {
        const card = grid.querySelector(`[data-agent-id="${agent.id}"]`) as HTMLElement;
        if (card) updateAgentCard(card, agent);
      }
    } catch (_) {
      // ignore refresh errors
    }
  }, 10000);

  // Cleanup when container is removed from DOM
  const observer = new MutationObserver(() => {
    if (!document.body.contains(container)) {
      clearInterval(refreshTimer);
      document.removeEventListener('agent-update', handler);
      observer.disconnect();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  return container;
}

async function loadAgents(grid: HTMLElement) {
  try {
    const agents = await api.getAgents();
    grid.innerHTML = '';
    if (agents.length === 0) {
      grid.appendChild(createEmptyState('暂无 Agent', '等待 Claude Code 连接...'));
      return;
    }
    for (const agent of agents) {
      grid.appendChild(createAgentCard(agent, (id) => {
        router.navigate('monitor', { agentId: id });
      }));
    }
  } catch (e) {
    grid.innerHTML = '';
    grid.appendChild(createEmptyState('加载失败', String(e), {
      label: '前往设置',
      onClick: () => router.navigate('settings'),
    }));
  }
}
