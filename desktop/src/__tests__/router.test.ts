import { describe, it, expect, vi, beforeEach } from 'vitest';

let router: typeof import('../router').router;

beforeEach(async () => {
  vi.resetModules();
  window.location.hash = '';
  const mod = await import('../router');
  router = mod.router;
});

describe('router.ts', () => {
  it('init registers hashchange listener', () => {
    const spy = vi.spyOn(window, 'addEventListener');
    router.init();
    expect(spy).toHaveBeenCalledWith('hashchange', expect.any(Function));
    spy.mockRestore();
  });

  it('navigate sets hash and internal state', () => {
    router.navigate('monitor');
    expect(window.location.hash).toContain('monitor');
    expect(router.currentRoute).toBe('monitor');

    router.navigate('settings', { agentId: 'a1' });
    expect(window.location.hash).toContain('settings/a1');
    expect(router.currentParams).toEqual({ agentId: 'a1' });
  });

  it('on registers handler that navigate calls', () => {
    const handler = vi.fn();
    router.on('dashboard', handler);
    router.navigate('dashboard');
    expect(handler).toHaveBeenCalledWith({});
  });

  it('hash change triggers matching handler', () => {
    const dashHandler = vi.fn();
    const monitorHandler = vi.fn();
    router.on('dashboard', dashHandler);
    router.on('monitor', monitorHandler);
    router.init();

    // init() calls parseHash() which triggers dashboard handler — clear counts
    dashHandler.mockClear();
    monitorHandler.mockClear();

    window.location.hash = '#monitor';
    window.dispatchEvent(new Event('hashchange'));

    expect(monitorHandler).toHaveBeenCalled();
    expect(dashHandler).not.toHaveBeenCalled();
  });

  it('hash with agentId passes params to handler', () => {
    const handler = vi.fn();
    router.on('monitor', handler);
    router.init();

    window.location.hash = '#monitor/agent-123';
    window.dispatchEvent(new Event('hashchange'));

    expect(handler).toHaveBeenCalledWith({ agentId: 'agent-123' });
  });

  it('unknown route redirects to dashboard', () => {
    const handler = vi.fn();
    router.on('dashboard', handler);
    router.init();

    window.location.hash = '#nonexistent';
    window.dispatchEvent(new Event('hashchange'));

    expect(window.location.hash).toBe('#dashboard');
  });
});
