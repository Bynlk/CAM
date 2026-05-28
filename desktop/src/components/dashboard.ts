import { api } from '../api';
import { createAgentCard, updateAgentCard } from './agent-card';
import { createLoadingSkeleton } from './loading-skeleton';
import { createEmptyState } from './empty-state';
import { router } from '../router';
import type { Agent } from '../types';

const STATUS_PRIORITY: Record<string, number> = {
  RUNNING: 0, RETRYING: 1, ERROR: 2, COMPLETED: 3, IDLE: 4,
};

export function createDashboard(): HTMLElement {
  const container = document.createElement('div');
  container.className = 'dashboard';

  const filterBar = createFilterBar();
  container.appendChild(filterBar);

  const grid = document.createElement('div');
  grid.className = 'dashboard-grid';
  container.appendChild(grid);

  grid.appendChild(createLoadingSkeleton());

  loadAgents(grid, filterBar);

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

function createFilterBar(): HTMLElement {
  const bar = document.createElement('div');
  bar.className = 'filter-bar';
  bar.style.cssText = 'display:flex;gap:8px;padding:0 var(--spacing-md) var(--spacing-md);';

  const filters = [
    { label: '全部', status: null },
    { label: '运行中', status: 'RUNNING' },
    { label: '完成', status: 'COMPLETED' },
    { label: '出错', status: 'ERROR' },
    { label: '空闲', status: 'IDLE' },
  ];

  for (const f of filters) {
    const btn = document.createElement('button');
    btn.className = 'filter-btn' + (f.status === null ? ' active' : '');
    btn.style.cssText = `
      padding:4px 12px;border-radius:12px;font-size:12px;font-weight:500;
      border:1px solid var(--border-color);background:transparent;color:var(--text-secondary);
      cursor:pointer;transition:all 0.2s;
    `;
    btn.textContent = f.label;
    btn.dataset.status = f.status || 'all';

    if (f.status === null) {
      btn.style.background = 'var(--accent)';
      btn.style.color = 'white';
      btn.style.borderColor = 'var(--accent)';
    }

    btn.addEventListener('click', () => {
      bar.querySelectorAll('.filter-btn').forEach(b => {
        (b as HTMLElement).style.background = 'transparent';
        (b as HTMLElement).style.color = 'var(--text-secondary)';
        (b as HTMLElement).style.borderColor = 'var(--border-color)';
      });
      btn.style.background = 'var(--accent)';
      btn.style.color = 'white';
      btn.style.borderColor = 'var(--accent)';

      const grid = bar.nextElementSibling as HTMLElement;
      if (grid) {
        grid.querySelectorAll('.agent-card').forEach(card => {
          const status = (card as HTMLElement).querySelector('.agent-status-label')?.textContent?.trim();
          (card as HTMLElement).style.display = (!f.status || status === f.status) ? '' : 'none';
        });
      }
    });

    bar.appendChild(btn);
  }

  return bar;
}

async function loadAgents(grid: HTMLElement, _filterBar?: HTMLElement) {
  try {
    const agents = await api.getAgents();
    grid.innerHTML = '';
    if (agents.length === 0) {
      grid.appendChild(createEmptyState('暂无 Agent', '等待 Claude Code 连接...'));
      return;
    }

    // Sort by status priority
    agents.sort((a: Agent, b: Agent) => (STATUS_PRIORITY[a.status] ?? 5) - (STATUS_PRIORITY[b.status] ?? 5));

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
