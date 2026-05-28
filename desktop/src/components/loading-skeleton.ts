export function createLoadingSkeleton(count = 4): HTMLElement {
  const container = document.createElement('div');
  container.className = 'skeleton-container';
  container.setAttribute('aria-busy', 'true');
  container.setAttribute('aria-label', '加载中');

  for (let i = 0; i < count; i++) {
    const card = document.createElement('div');
    card.className = 'skeleton-card';
    card.innerHTML = `
      <div class="skeleton-header">
        <div class="skeleton-dot"></div>
        <div class="skeleton-line medium" style="flex:1"></div>
      </div>
      <div class="skeleton-line short"></div>
      <div class="skeleton-line"></div>
    `;
    container.appendChild(card);
  }

  return container;
}
