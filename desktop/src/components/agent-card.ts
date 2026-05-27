import type { Agent } from '../types';
import { createStatusDot, updateStatusDot } from './status-dot';
import { formatRelativeTime } from '../utils';

export function createAgentCard(agent: Agent, onClick: (id: string) => void): HTMLElement {
  const card = document.createElement('div');
  card.className = 'agent-card';
  card.dataset.agentId = agent.id;
  card.style.cssText = `
    background: var(--bg-card);
    border-radius: var(--radius-md);
    padding: var(--spacing-md);
    box-shadow: var(--shadow-sm);
    cursor: pointer;
    transition: all var(--transition-normal);
    animation: fadeIn 0.3s ease;
    ${agent.status === 'RUNNING' ? 'border-left: 3px solid var(--status-running);' : ''}
  `;

  card.innerHTML = `
    <div class="agent-card-header" style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
      <div class="agent-status-dot"></div>
      <div class="agent-info" style="flex:1;min-width:0;">
        <div class="agent-name" style="font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${agent.name}</div>
        <div class="agent-path" style="font-size:12px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${agent.projectPath || '未知路径'}</div>
      </div>
    </div>
    <div class="agent-card-footer" style="display:flex;justify-content:space-between;align-items:center;">
      <span class="agent-heartbeat" style="font-size:12px;color:var(--text-tertiary);">${formatRelativeTime(agent.lastHeartbeat)}</span>
      <span class="agent-status-label" style="font-size:12px;color:var(--text-secondary);font-weight:500;">${agent.status}</span>
    </div>
  `;

  const dotContainer = card.querySelector('.agent-status-dot')!;
  dotContainer.appendChild(createStatusDot(agent.status));

  card.addEventListener('mouseenter', () => {
    card.style.boxShadow = 'var(--shadow-md)';
    card.style.transform = 'translateY(-2px)';
  });
  card.addEventListener('mouseleave', () => {
    card.style.boxShadow = 'var(--shadow-sm)';
    card.style.transform = 'translateY(0)';
  });

  card.addEventListener('click', () => onClick(agent.id));

  return card;
}

export function updateAgentCard(card: HTMLElement, agent: Agent) {
  const dot = card.querySelector('.status-dot') as HTMLElement;
  if (dot) updateStatusDot(dot, agent.status);
  const label = card.querySelector('.agent-status-label');
  if (label) label.textContent = agent.status;
  const hb = card.querySelector('.agent-heartbeat');
  if (hb) hb.textContent = formatRelativeTime(agent.lastHeartbeat);
}
