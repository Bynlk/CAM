/**
 * Escape HTML special characters to prevent XSS.
 * Uses a single reusable div element for performance.
 */
const _escDiv = document.createElement('div');
export function escapeHtml(text: string): string {
  _escDiv.textContent = text;
  return _escDiv.innerHTML;
}

/**
 * Format a timestamp to localized time string.
 */
export function formatTime(ts: string | number): string {
  return new Date(ts).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/**
 * Format a timestamp to relative time string (Chinese).
 */
export function formatRelativeTime(ts: string | number): string {
  const now = Date.now();
  const then = typeof ts === 'number' ? ts : new Date(ts).getTime();
  const diff = now - then;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  return `${Math.floor(diff / 86400000)} 天前`;
}

/**
 * Format a duration in milliseconds to a human-readable string.
 */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${Math.floor(ms / 1000)}s`;
  if (ms < 3600000) return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
  return `${Math.floor(ms / 3600000)}h ${Math.floor((ms % 3600000) / 60000)}m`;
}

/**
 * Truncate text to max length with ellipsis.
 */
export function truncate(text: string, maxLen: number): string {
  return text.length > maxLen ? text.slice(0, maxLen) + '...' : text;
}

/**
 * Agent status to Chinese label mapping.
 */
export function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    IDLE: '空闲',
    RUNNING: '运行中',
    RETRYING: '重试中',
    COMPLETED: '已完成',
    ERROR: '错误',
  };
  return labels[status] || status;
}
