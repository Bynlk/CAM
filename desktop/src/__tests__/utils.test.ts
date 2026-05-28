import { describe, it, expect } from 'vitest';
import { escapeHtml, formatTime, formatRelativeTime, formatDuration, statusLabel } from '../utils';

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
