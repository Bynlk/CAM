import { api } from '../api';
import { createAgentCard, updateAgentCard } from './agent-card';
import { createLoadingSkeleton } from './loading-skeleton';
import { createEmptyState } from './empty-state';
import { showToast } from './toast';
import { inboxIcon } from '../icons';
import type { Agent, AgentStatus } from '../types';

type FilterType = 'all' | AgentStatus;

export function createDashboard(): HTMLElement {
  const container = document.createElement('div');
  container.className = 'dashboard';

  const filterBar = document.createElement('div');
  filterBar.className = 'filter-bar';
  filterBar.setAttribute('role', 'group');
  filterBar.setAttribute('aria-label', '筛选 Agent 状态');
  filterBar.innerHTML = `
    <button class="filter-pill active" data-filter="all" aria-pressed="true">全部</button>
    <button class="filter-pill" data-filter="RUNNING" aria-pressed="false">运行中</button>
    <button class="filter-pill" data-filter="COMPLETED" aria-pressed="false">已完成</button>
    <button class="filter-pill" data-filter="ERROR" aria-pressed="false">错误</button>
    <button class="filter-pill" data-filter="IDLE" aria-pressed="false">空闲</button>
  `;

  const grid = document.createElement('div');
  grid.className = 'dashboard-grid';
  grid.id = 'dashboard-grid';

  container.appendChild(filterBar);
  container.appendChild(grid);

  let currentFilter: FilterType = 'all';
  let agents: Agent[] = [];

  // Filter handling
  filterBar.addEventListener('click', (e) => {
    const pill = (e.target as HTMLElement).closest('.filter-pill');
    if (!pill) return;

    filterBar.querySelectorAll('.filter-pill').forEach(p => {
      p.classList.remove('active');
      p.setAttribute('aria-pressed', 'false');
    });
    pill.classList.add('active');
    pill.setAttribute('aria-pressed', 'true');
    currentFilter = (pill as HTMLElement).dataset.filter as FilterType;
    renderAgents();
  });

  function renderAgents(): void {
    const filtered = currentFilter === 'all'
      ? agents
      : agents.filter(a => a.status === currentFilter);

    // Sort: RUNNING first, IDLE last
    const order: Record<string, number> = { RUNNING: 0, RETRYING: 1, ERROR: 2, COMPLETED: 3, IDLE: 4 };
    filtered.sort((a, b) => (order[a.status] ?? 5) - (order[b.status] ?? 5));

    grid.innerHTML = '';
    if (filtered.length === 0) {
      grid.appendChild(createEmptyState(
        inboxIcon,
        '暂无 Agent',
        currentFilter === 'all' ? '等待 Agent 连接...' : '没有匹配的 Agent',
        currentFilter === 'all' ? '了解如何配置' : undefined,
        currentFilter === 'all' ? () => window.open('https://github.com/cam/cam#quick-start', '_blank') : undefined
      ));
      return;
    }

    for (const agent of filtered) {
      grid.appendChild(createAgentCard(agent));
    }

    // Update filter counts
    updateFilterCounts();
  }

  function updateFilterCounts(): void {
    const counts: Record<string, number> = { all: agents.length };
    for (const a of agents) {
      counts[a.status] = (counts[a.status] || 0) + 1;
    }
    filterBar.querySelectorAll('.filter-pill').forEach(pill => {
      const filter = (pill as HTMLElement).dataset.filter || 'all';
      const existing = pill.querySelector('.filter-pill-count');
      if (existing) existing.remove();
      if (counts[filter] !== undefined) {
        const span = document.createElement('span');
        span.className = 'filter-pill-count';
        span.textContent = String(counts[filter]);
        pill.appendChild(span);
      }
    });
  }

  // Load and refresh
  async function loadAgents(): Promise<void> {
    try {
      agents = await api.getAgents();
      renderAgents();
    } catch (err) {
      console.error('Failed to load agents:', err);
      showToast({ type: 'error', message: '加载 Agent 列表失败' });
    }
  }

  // Show skeleton initially
  grid.appendChild(createLoadingSkeleton());

  // Load data
  loadAgents();

  // Refresh every 10s, paused when SSE is connected
  let refreshTimer: ReturnType<typeof setInterval> | null = setInterval(loadAgents, 10000);
  let sseConnected = false;

  function startPolling(): void {
    if (!refreshTimer && !sseConnected && document.visibilityState === 'visible') {
      refreshTimer = setInterval(loadAgents, 10000);
    }
  }

  function stopPolling(): void {
    if (refreshTimer) {
      clearInterval(refreshTimer);
      refreshTimer = null;
    }
  }

  // Listen for SSE connection status
  const handleConnectionChange = (e: Event): void => {
    const status = (e as CustomEvent).detail;
    sseConnected = status?.connected === true;
    if (sseConnected) {
      stopPolling();
    } else {
      startPolling();
    }
  };

  // Pause polling when tab is hidden
  const handleVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      stopPolling();
    } else if (!sseConnected) {
      startPolling();
    }
  };

  document.addEventListener('connection-change', handleConnectionChange);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  // Listen for SSE updates
  const handleAgentUpdate = (e: Event) => {
    const detail = (e as CustomEvent).detail;
    const idx = agents.findIndex(a => a.id === detail.id);
    if (idx >= 0) {
      agents[idx] = { ...agents[idx], ...detail };
      const card = grid.querySelector(`[data-agent-id="${detail.id}"]`) as HTMLElement;
      if (card) {
        updateAgentCard(card, agents[idx]);
      }
    } else {
      agents.push(detail);
      renderAgents();
    }
    updateFilterCounts();
  };

  document.addEventListener('agent-update', handleAgentUpdate);

  // Cleanup on removal
  const observer = new MutationObserver(() => {
    if (!document.body.contains(container)) {
      stopPolling();
      document.removeEventListener('agent-update', handleAgentUpdate);
      document.removeEventListener('connection-change', handleConnectionChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      observer.disconnect();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  return container;
}
