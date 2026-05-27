import { escapeHtml } from '../utils';

export function createThinkingBlock(): HTMLElement {
  const block = document.createElement('div');
  block.className = 'thinking-block';
  block.style.cssText = `
    background: var(--bg-secondary);
    border-radius: 8px;
    padding: 12px;
    margin: 4px 0;
    animation: fadeIn 0.2s ease;
  `;

  block.innerHTML = `
    <div class="thinking-header" style="display:flex;align-items:center;gap:8px;cursor:pointer;user-select:none;">
      <div class="thinking-spinner" style="display:flex;gap:4px;">
        <span style="width:6px;height:6px;border-radius:50%;background:var(--text-tertiary);animation:bounce 1.2s ease-in-out infinite;"></span>
        <span style="width:6px;height:6px;border-radius:50%;background:var(--text-tertiary);animation:bounce 1.2s ease-in-out infinite 0.15s;"></span>
        <span style="width:6px;height:6px;border-radius:50%;background:var(--text-tertiary);animation:bounce 1.2s ease-in-out infinite 0.3s;"></span>
      </div>
      <span class="thinking-label" style="font-size:13px;color:var(--text-secondary);">思考中...</span>
      <span class="thinking-toggle" style="margin-left:auto;color:var(--text-tertiary);">▸</span>
    </div>
    <div class="thinking-content" style="display:none;margin-top:8px;font-size:13px;color:var(--text-secondary);white-space:pre-wrap;max-height:300px;overflow-y:auto;"></div>
  `;

  const header = block.querySelector('.thinking-header')!;
  const content = block.querySelector('.thinking-content') as HTMLElement;
  const toggle = block.querySelector('.thinking-toggle')!;
  let expanded = false;

  header.addEventListener('click', () => {
    expanded = !expanded;
    content.style.display = expanded ? 'block' : 'none';
    toggle.textContent = expanded ? '▾' : '▸';
  });

  return block;
}

export function appendThinkingContent(block: HTMLElement, delta: string) {
  const content = block.querySelector('.thinking-content') as HTMLElement;
  if (content) {
    content.textContent += delta;
  }
}

export function finishThinking(block: HTMLElement) {
  const spinner = block.querySelector('.thinking-spinner') as HTMLElement;
  const label = block.querySelector('.thinking-label') as HTMLElement;
  if (spinner) spinner.style.display = 'none';
  if (label) label.textContent = '✅ 思考完成';
}
