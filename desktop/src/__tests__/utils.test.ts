import { describe, it, expect, vi, afterEach } from 'vitest';
import { escapeHtml, formatDuration, statusLabel, formatTime, formatRelativeTime } from '../utils';

describe('escapeHtml', () => {
  it('escapes HTML special characters', () => {
    expect(escapeHtml('<script>alert(1)</script>')).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
  });
  it('handles empty string', () => {
    expect(escapeHtml('')).toBe('');
  });
  it('handles normal text', () => {
    expect(escapeHtml('hello world')).toBe('hello world');
  });
});

describe('formatDuration', () => {
  it('formats milliseconds', () => {
    expect(formatDuration(500)).toBe('500ms');
  });
  it('formats seconds', () => {
    expect(formatDuration(5000)).toBe('5s');
  });
  it('formats minutes and seconds', () => {
    expect(formatDuration(90000)).toBe('1m 30s');
  });
  it('formats hours and minutes', () => {
    expect(formatDuration(3660000)).toBe('1h 1m');
  });
});

describe('statusLabel', () => {
  it('returns Chinese labels for known statuses', () => {
    expect(statusLabel('RUNNING')).toBe('运行中');
    expect(statusLabel('COMPLETED')).toBe('已完成');
    expect(statusLabel('ERROR')).toBe('错误');
    expect(statusLabel('IDLE')).toBe('空闲');
  });
  it('returns raw status for unknown', () => {
    expect(statusLabel('UNKNOWN')).toBe('UNKNOWN');
  });
});

describe('formatTime', () => {
  it('returns localized time string with colon separator', () => {
    const result = formatTime(1700000000000);
    expect(typeof result).toBe('string');
    expect(result).toContain(':');
  });

  it('handles invalid date without throwing', () => {
    expect(() => formatTime(NaN)).not.toThrow();
    expect(() => formatTime('invalid-date')).not.toThrow();
  });
});

describe('formatRelativeTime', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns 刚刚 for recent timestamps', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-01-01T12:00:00'));
    const ts = Date.now() - 30000; // 30 seconds ago
    expect(formatRelativeTime(ts)).toBe('刚刚');
  });

  it('returns minutes ago', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-01-01T12:00:00'));
    const ts = Date.now() - 300000; // 5 minutes ago
    expect(formatRelativeTime(ts)).toBe('5 分钟前');
  });

  it('returns hours ago', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-01-01T12:00:00'));
    const ts = Date.now() - 7200000; // 2 hours ago
    expect(formatRelativeTime(ts)).toBe('2 小时前');
  });

  it('returns days ago', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-01-01T12:00:00'));
    const ts = Date.now() - 172800000; // 2 days ago
    expect(formatRelativeTime(ts)).toBe('2 天前');
  });
});
