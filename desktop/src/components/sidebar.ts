import { api } from '../api';
import { createStatusDot } from './status-dot';
import type { Agent } from '../types';

export function createSidebar(currentAgentId: string, onSwitch: (id: string) => void): HTMLElement {
  const sidebar = document.createElement('aside');
  sidebar.className = 'monitor-sidebar';

  const toggleBtn = document.createElement('button');
  toggleBtn.textContent = '◀';
  toggleBtn.style.cssText = `
    width:100%;padding:8px;font-size:12px;color:var(--text-tertiary);
    border-bottom:1px solid var(--border-color);
  `;
  let collapsed = false;
  toggleBtn.addEventListener('click', () => {
    collapsed = !collapsed;
    sidebar.classList.toggle('collapsed', collapsed);
    toggleBtn.textContent = collapsed ? '▶' : '◀';
  });
  sidebar.appendChild(toggleBtn);

  const list = document.createElement('div');
  list.className = 'sidebar-list';
  sidebar.appendChild(list);

  loadAgentList(list, currentAgentId, onSwitch);

  return sidebar;
}

async function loadAgentList(list: HTMLElement, currentId: string, onSwitch: (id: string) => void) {
  try {
    const agents = await api.getAgents();
    for (const agent of agents) {
      const item = document.createElement('div');
      item.className = 'sidebar-item' + (agent.id === currentId ? ' active' : '');
      item.style.cssText = `
        display:flex;align-items:center;gap:8px;padding:8px 12px;cursor:pointer;
        transition:background var(--transition-fast);
        ${agent.id === currentId ? 'background:var(--bg-hover);' : ''}
      `;
      item.appendChild(createStatusDot(agent.status));
      const name = document.createElement('span');
      name.className = 'sidebar-item-name';
      name.style.cssText = 'font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
      name.textContent = agent.name;
      item.appendChild(name);
      item.addEventListener('mouseenter', () => { item.style.background = 'var(--bg-hover)'; });
      item.addEventListener('mouseleave', () => {
        if (agent.id !== currentId) item.style.background = '';
      });
      item.addEventListener('click', () => onSwitch(agent.id));
      list.appendChild(item);
    }
  } catch (e) {
    list.innerHTML = '<div style="padding:12px;font-size:12px;color:var(--text-tertiary);">加载失败</div>';
  }
}
