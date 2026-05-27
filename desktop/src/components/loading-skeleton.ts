export function createLoadingSkeleton(count = 4): HTMLElement {
  const container = document.createElement('div');
  container.className = 'loading-skeleton';
  container.style.cssText = 'display: contents;';

  for (let i = 0; i < count; i++) {
    const card = document.createElement('div');
    card.className = 'skeleton-card';
    card.style.cssText = `
      background: var(--bg-card);
      border-radius: var(--radius-md);
      padding: var(--spacing-md);
      box-shadow: var(--shadow-sm);
      animation: fadeIn 0.3s ease;
    `;
    card.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;">
        <div style="width:12px;height:12px;border-radius:50%;background:var(--border-color);"></div>
        <div style="height:16px;width:120px;border-radius:4px;background:linear-gradient(90deg,var(--bg-secondary) 25%,var(--bg-hover) 50%,var(--bg-secondary) 75%);background-size:200% 100%;animation:shimmer 1.5s infinite;"></div>
      </div>
      <div style="height:12px;width:80px;border-radius:4px;background:linear-gradient(90deg,var(--bg-secondary) 25%,var(--bg-hover) 50%,var(--bg-secondary) 75%);background-size:200% 100%;animation:shimmer 1.5s infinite;animation-delay:0.1s;"></div>
    `;
    container.appendChild(card);
  }
  return container;
}
