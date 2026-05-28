export function createEmptyState(
  icon: string,
  title: string,
  subtitle: string,
  actionText?: string,
  onAction?: () => void
): HTMLElement {
  const state = document.createElement('div');
  state.className = 'empty-state';
  state.innerHTML = `
    <div class="empty-state-icon" aria-hidden="true">${icon}</div>
    <div class="empty-state-title">${title}</div>
    <div class="empty-state-subtitle">${subtitle}</div>
    ${actionText ? `<button class="empty-state-action">${actionText}</button>` : ''}
  `;

  if (actionText && onAction) {
    const btn = state.querySelector('.empty-state-action')!;
    btn.addEventListener('click', onAction);
  }

  return state;
}
