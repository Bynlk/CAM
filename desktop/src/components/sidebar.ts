import { chevronIcon } from '../icons';
import type { Agent } from '../types';

export function createSidebar(agents: Agent[], activeId: string | null, onSwitch: (id: string) => void): HTMLElement {
  const sidebar = document.createElement('aside');
  sidebar.className = 'sidebar';

  sidebar.innerHTML = `
    <div class="sidebar-header">
      <span class="sidebar-title">Agents</span>
      <button class="sidebar-toggle" aria-label="折叠侧边栏">
        ${chevronIcon}
      </button>
    </div>
    <div class="sidebar-list" id="sidebar-list"></div>
  `;

  const toggle = sidebar.querySelector('.sidebar-toggle')!;
  toggle.addEventListener('click', () => {
    sidebar.classList.toggle('collapsed');
  });

  const list = sidebar.querySelector('#sidebar-list')!;

  if (agents.length === 0) {
    list.innerHTML = `<div class="sidebar-empty">暂无 Agent</div>`;
    return sidebar;
  }

  for (const agent of agents) {
    const item = document.createElement('div');
    item.className = `sidebar-item${agent.id === activeId ? ' active' : ''}`;
    item.dataset.agentId = agent.id;
    item.setAttribute('role', 'button');
    item.setAttribute('tabindex', '0');
    item.innerHTML = `
      <span class="status-dot" data-status="${agent.status}"></span>
      <span class="sidebar-item-name">${escapeHtml(agent.name)}</span>
    `;
    item.addEventListener('click', () => onSwitch(agent.id));
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSwitch(agent.id);
      }
    });
    list.appendChild(item);
  }

  return sidebar;
}

function escapeHtml(str: string): string {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
