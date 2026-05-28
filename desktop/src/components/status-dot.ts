export function createStatusDot(status: string): HTMLElement {
  const dot = document.createElement('span');
  dot.className = 'status-dot';
  dot.dataset.status = status;
  return dot;
}

export function updateStatusDot(dot: HTMLElement, status: string): void {
  if (dot.dataset.status === status) return;
  dot.dataset.status = status;
  dot.style.animation = 'none';
  void dot.offsetHeight; // force reflow
  dot.style.animation = '';
}
