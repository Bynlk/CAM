import type { Message } from '../types';
import { escapeHtml } from '../utils';

export function createToolCallCard(msg: Message): HTMLElement {
  const card = document.createElement('div');
  card.className = 'tool-card tool-call';
  card.style.cssText = `
    background: var(--bg-card);
    border-left: 3px solid #3b82f6;
    border-radius: 4px;
    padding: 8px 12px;
    margin: 4px 0;
    animation: fadeIn 0.2s ease;
  `;

  card.innerHTML = `
    <div class="tool-header" style="display:flex;align-items:center;gap:6px;cursor:pointer;user-select:none;">
      <span class="tool-icon">🔧</span>
      <span class="tool-name" style="font-size:13px;font-weight:600;">${msg.toolName || 'Unknown Tool'}</span>
      <span class="tool-toggle" style="margin-left:auto;color:var(--text-tertiary);">▸</span>
    </div>
    <pre class="tool-body" style="display:none;margin-top:8px;font-size:12px;color:var(--text-secondary);white-space:pre-wrap;max-height:300px;overflow-y:auto;background:var(--bg-secondary);padding:8px;border-radius:4px;"></pre>
  `;

  const body = card.querySelector('.tool-body')!;
  const toggle = card.querySelector('.tool-toggle')!;
  if (msg.toolInput) {
    try { body.textContent = JSON.stringify(JSON.parse(msg.toolInput), null, 2); }
    catch { body.textContent = msg.toolInput; }
  }

  card.querySelector('.tool-header')!.addEventListener('click', () => {
    const hidden = (body as HTMLElement).style.display === 'none';
    (body as HTMLElement).style.display = hidden ? 'block' : 'none';
    toggle.textContent = hidden ? '▾' : '▸';
  });

  return card;
}

export function createToolResultCard(msg: Message): HTMLElement {
  const card = document.createElement('div');
  card.className = 'tool-card tool-result';
  card.style.cssText = `
    background: var(--bg-card);
    border-left: 3px solid #22c55e;
    border-radius: 4px;
    padding: 8px 12px;
    margin: 4px 0;
    animation: fadeIn 0.2s ease;
  `;

  const content = msg.toolResult || '';
  const truncated = content.length > 500;
  card.innerHTML = `
    <div class="tool-header" style="display:flex;align-items:center;gap:6px;cursor:pointer;user-select:none;">
      <span class="tool-icon">✅</span>
      <span class="tool-name" style="font-size:13px;font-weight:600;">${msg.toolName || 'Result'}</span>
      <span class="tool-toggle" style="margin-left:auto;color:var(--text-tertiary);">▸</span>
    </div>
    <pre class="tool-body" style="display:none;margin-top:8px;font-size:12px;color:var(--text-secondary);white-space:pre-wrap;max-height:300px;overflow-y:auto;background:var(--bg-secondary);padding:8px;border-radius:4px;">${escapeHtml(truncated ? content.slice(0, 500) + '...' : content)}</pre>
  `;

  const body = card.querySelector('.tool-body')!;
  const toggle = card.querySelector('.tool-toggle')!;
  card.querySelector('.tool-header')!.addEventListener('click', () => {
    const hidden = (body as HTMLElement).style.display === 'none';
    (body as HTMLElement).style.display = hidden ? 'block' : 'none';
    toggle.textContent = hidden ? '▾' : '▸';
  });

  return card;
}
