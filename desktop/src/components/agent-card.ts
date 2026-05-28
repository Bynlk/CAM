import type { Agent } from '../types';
import { createStatusDot, updateStatusDot } from './status-dot';
import { formatRelativeTime, formatDuration, escapeHtml } from '../utils';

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

  const runningTime = agent.runningSince ? formatDuration(Date.now() - agent.runningSince) : '';

  const toolInfo = agent.currentTool
    ? `<div class="agent-tool" style="display:flex;align-items:center;gap:4px;font-size:12px;color:var(--accent);margin-top:4px;">
        <span class="tool-icon">🔧</span>
        <span class="tool-name">${escapeHtml(agent.currentTool)}</span>
        ${agent.lastMessage?.content ? `<span class="tool-preview" style="color:var(--text-tertiary);max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">· ${escapeHtml(agent.lastMessage.content)}</span>` : ''}
       </div>`
    : '';

  const stats = [
    agent.messageCount ? `${agent.messageCount} messages` : '',
    formatRelativeTime(agent.lastHeartbeat),
    runningTime ? `running ${runningTime}` : '',
  ].filter(Boolean).join(' · ');

  card.innerHTML = `
    <div class="agent-card-header" style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
      <div class="agent-status-dot"></div>
      <div class="agent-info" style="flex:1;min-width:0;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span class="agent-name" style="font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(agent.name)}</span>
          <span class="agent-status-label" style="font-size:11px;padding:2px 8px;border-radius:10px;font-weight:500;">${agent.status}</span>
        </div>
        <div class="agent-path" style="font-size:12px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">${escapeHtml(agent.projectPath || '未知路径')}</div>
      </div>
    </div>
    ${toolInfo}
    <div class="agent-card-footer" style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;padding-top:6px;border-top:1px solid var(--border-color);">
      <span class="agent-stats" style="font-size:11px;color:var(--text-tertiary);">${stats}</span>
    </div>
  `;

  const dotContainer = card.querySelector('.agent-status-dot')!;
  dotContainer.appendChild(createStatusDot(agent.status));

  // Status label color
  const statusLabel = card.querySelector('.agent-status-label') as HTMLElement;
  if (statusLabel) {
    statusLabel.style.background = `var(--status-${agent.status.toLowerCase()})20`;
    statusLabel.style.color = `var(--status-${agent.status.toLowerCase()})`;
  }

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
  // Update status dot
  const dot = card.querySelector('.status-dot') as HTMLElement;
  if (dot) updateStatusDot(dot, agent.status);

  // Update status label
  const label = card.querySelector('.agent-status-label') as HTMLElement;
  if (label) {
    label.textContent = agent.status;
    label.style.background = `var(--status-${agent.status.toLowerCase()})20`;
    label.style.color = `var(--status-${agent.status.toLowerCase()})`;
  }

  // Update current tool
  const toolEl = card.querySelector('.agent-tool') as HTMLElement;
  if (agent.currentTool) {
    if (toolEl) {
      const toolName = toolEl.querySelector('.tool-name');
      if (toolName) toolName.textContent = agent.currentTool;
      const preview = toolEl.querySelector('.tool-preview');
      if (preview && agent.lastMessage?.content) {
        preview.textContent = `· ${agent.lastMessage.content.slice(0, 40)}`;
      }
    }
  }

  // Update stats line
  const statsEl = card.querySelector('.agent-stats');
  if (statsEl) {
    const runningTime = agent.runningSince ? formatDuration(Date.now() - agent.runningSince) : '';
    statsEl.textContent = [
      agent.messageCount ? `${agent.messageCount} messages` : '',
      formatRelativeTime(agent.lastHeartbeat),
      runningTime ? `running ${runningTime}` : '',
    ].filter(Boolean).join(' · ');
  }

  // Update left border
  card.style.borderLeft = agent.status === 'RUNNING' ? '3px solid var(--status-running)' : '';
}
