import { messageIcon, clockIcon, toolIcon } from '../icons';
import type { Agent } from '../types';

export function createAgentCard(agent: Agent): HTMLElement {
  const card = document.createElement('div');
  card.className = `agent-card status-${agent.status.toLowerCase()}`;
  card.dataset.agentId = agent.id;
  card.setAttribute('role', 'button');
  card.setAttribute('tabindex', '0');
  card.setAttribute('aria-label', `Agent: ${agent.name}, Status: ${agent.status}`);

  card.innerHTML = `
    <div class="agent-card-header">
      <span class="status-dot" data-status="${agent.status}"></span>
      <span class="agent-card-name">${escapeHtml(agent.name)}</span>
      <span class="agent-card-status ${agent.status.toLowerCase()}">${statusLabel(agent.status)}</span>
    </div>
    ${agent.projectPath ? `<div class="agent-card-path">${escapeHtml(agent.projectPath)}</div>` : ''}
    ${agent.currentTool ? `
      <div class="agent-card-tool">
        ${toolIcon}
        <span class="agent-card-tool-name">${escapeHtml(agent.currentTool)}</span>
      </div>
    ` : ''}
    <div class="agent-card-footer">
      <span class="agent-card-stat">
        ${messageIcon}
        <span>${agent.messageCount} 条消息</span>
      </span>
      <span class="agent-card-stat">
        ${clockIcon}
        <span>${formatRelativeTime(agent.lastHeartbeat)}</span>
      </span>
      ${agent.runningSince ? `
        <span class="agent-card-duration">${formatDuration(Date.now() - new Date(agent.runningSince).getTime())}</span>
      ` : ''}
    </div>
  `;

  card.addEventListener('click', () => {
    window.location.hash = `#monitor/${agent.id}`;
  });

  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      window.location.hash = `#monitor/${agent.id}`;
    }
  });

  return card;
}

export function updateAgentCard(card: HTMLElement, agent: Agent): void {
  card.className = `agent-card status-${agent.status.toLowerCase()}`;
  card.dataset.agentId = agent.id;

  const statusEl = card.querySelector('.agent-card-status');
  if (statusEl) {
    statusEl.className = `agent-card-status ${agent.status.toLowerCase()}`;
    statusEl.textContent = statusLabel(agent.status);
  }

  const dotEl = card.querySelector('.status-dot') as HTMLElement;
  if (dotEl) dotEl.dataset.status = agent.status;

  const toolEl = card.querySelector('.agent-card-tool');
  if (agent.currentTool) {
    if (toolEl) {
      toolEl.querySelector('.agent-card-tool-name')!.textContent = agent.currentTool;
    } else {
      const footer = card.querySelector('.agent-card-footer');
      if (footer) {
        const tool = document.createElement('div');
        tool.className = 'agent-card-tool';
        tool.innerHTML = `${toolIcon}<span class="agent-card-tool-name">${escapeHtml(agent.currentTool)}</span>`;
        footer.before(tool);
      }
    }
  } else if (toolEl) {
    toolEl.remove();
  }

  const msgCount = card.querySelector('.agent-card-stat:first-child span:last-child');
  if (msgCount) msgCount.textContent = `${agent.messageCount} 条消息`;

  const heartbeat = card.querySelector('.agent-card-stat:nth-child(2) span:last-child');
  if (heartbeat) heartbeat.textContent = formatRelativeTime(agent.lastHeartbeat);

  const duration = card.querySelector('.agent-card-duration');
  if (agent.runningSince) {
    const text = formatDuration(Date.now() - new Date(agent.runningSince).getTime());
    if (duration) {
      duration.textContent = text;
    } else {
      const footer = card.querySelector('.agent-card-footer');
      if (footer) {
        const span = document.createElement('span');
        span.className = 'agent-card-duration';
        span.textContent = text;
        footer.appendChild(span);
      }
    }
  } else if (duration) {
    duration.remove();
  }
}

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    IDLE: '空闲',
    RUNNING: '运行中',
    RETRYING: '重试中',
    COMPLETED: '已完成',
    ERROR: '错误',
  };
  return labels[status] || status;
}

function escapeHtml(str: string): string {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatRelativeTime(ts: string | number): string {
  const now = Date.now();
  const then = typeof ts === 'number' ? ts : new Date(ts).getTime();
  const diff = now - then;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  return `${Math.floor(diff / 86400000)} 天前`;
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${Math.floor(ms / 1000)}s`;
  if (ms < 3600000) return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
  return `${Math.floor(ms / 3600000)}h ${Math.floor((ms % 3600000) / 60000)}m`;
}
