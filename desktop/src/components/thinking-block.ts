import { brainIcon, chevronIcon, checkIcon } from '../icons';

export function createThinkingBlock(): HTMLElement {
  const block = document.createElement('div');
  block.className = 'thinking-block';
  block.innerHTML = `
    <div class="thinking-header">
      <span class="thinking-header-icon">${brainIcon}</span>
      <span class="thinking-header-label">思考中...</span>
      <div class="thinking-dots">
        <span></span><span></span><span></span>
      </div>
      <span class="thinking-header-chevron">${chevronIcon}</span>
    </div>
    <div class="thinking-content"></div>
  `;

  const header = block.querySelector('.thinking-header')!;
  header.addEventListener('click', () => {
    block.classList.toggle('expanded');
  });

  return block;
}

export function appendThinkingDelta(block: HTMLElement, content: string): void {
  const contentEl = block.querySelector('.thinking-content');
  if (contentEl) {
    contentEl.textContent += content;
  }
}

export function finishThinkingBlock(block: HTMLElement): void {
  const label = block.querySelector('.thinking-header-label');
  const dots = block.querySelector('.thinking-dots');
  if (label) {
    label.innerHTML = `<span class="thinking-done">${checkIcon} 思考完成</span>`;
  }
  if (dots) dots.remove();
}
