export function createEmptyState(title: string, subtitle: string, action?: { label: string; onClick: () => void }): HTMLElement {
  const container = document.createElement('div');
  container.className = 'empty-state';
  container.style.cssText = `
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    padding: 48px 24px; text-align: center; gap: 12px;
  `;
  container.innerHTML = `
    <div style="font-size:48px;opacity:0.3;">📭</div>
    <div style="font-size:18px;font-weight:600;color:var(--text-primary);">${title}</div>
    <div style="font-size:14px;color:var(--text-secondary);">${subtitle}</div>
  `;

  if (action) {
    const btn = document.createElement('button');
    btn.textContent = action.label;
    btn.style.cssText = `
      margin-top:8px;padding:8px 24px;border-radius:var(--radius-sm);
      background:var(--accent);color:white;font-size:14px;
    `;
    btn.addEventListener('click', action.onClick);
    container.appendChild(btn);
  }

  return container;
}
