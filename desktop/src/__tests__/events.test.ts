import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MockEventSource } from './helpers';

vi.mock('../api', () => ({
  getBaseUrl: vi.fn(() => 'http://localhost:3900'),
  getToken: vi.fn(() => ''),
}));

describe('events.ts', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetModules();
    MockEventSource.reset();
    vi.stubGlobal('EventSource', MockEventSource);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('creates EventSource with correct URL', async () => {
    const { subscribeToEvents } = await import('../events');
    const dispose = subscribeToEvents({});
    expect(MockEventSource.instances).toHaveLength(1);
    expect(MockEventSource.instances[0].url).toBe('http://localhost:3900/api/stream');
    await dispose();
  });

  it('includes token in URL when set', async () => {
    const { getToken } = await import('../api');
    vi.mocked(getToken).mockReturnValue('my-token');

    const { subscribeToEvents } = await import('../events');
    const dispose = subscribeToEvents({});
    expect(MockEventSource.instances[0].url).toContain('token=my-token');
    await dispose();
  });

  it('onopen reports connected status', async () => {
    const onConnectionStatus = vi.fn();
    const { subscribeToEvents } = await import('../events');
    const dispose = subscribeToEvents({ onConnectionStatus });

    vi.advanceTimersByTime(0); // trigger async onopen

    expect(onConnectionStatus).toHaveBeenCalledWith(
      expect.objectContaining({ connected: true, reconnecting: false }),
    );
    await dispose();
  });

  it('message event calls onMessage callback', async () => {
    const onMessage = vi.fn();
    const { subscribeToEvents } = await import('../events');
    const dispose = subscribeToEvents({ onMessage });
    vi.advanceTimersByTime(0);

    const instance = MockEventSource.instances[0];
    instance.dispatch('message', { id: 'm1', content: 'hello' });

    expect(onMessage).toHaveBeenCalledWith(expect.objectContaining({ id: 'm1', content: 'hello' }));
    await dispose();
  });

  it('agent_update event calls onAgentUpdate callback', async () => {
    const onAgentUpdate = vi.fn();
    const { subscribeToEvents } = await import('../events');
    const dispose = subscribeToEvents({ onAgentUpdate });
    vi.advanceTimersByTime(0);

    const instance = MockEventSource.instances[0];
    instance.dispatch('agent_update', { id: 'a1', status: 'RUNNING', name: 'Test' });

    expect(onAgentUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'a1', status: 'RUNNING' }),
    );
    await dispose();
  });

  it('COMPLETED agent_update triggers notification', async () => {
    const onNotification = vi.fn();
    const { subscribeToEvents } = await import('../events');
    const dispose = subscribeToEvents({ onNotification });
    vi.advanceTimersByTime(0);

    const instance = MockEventSource.instances[0];
    instance.dispatch('agent_update', { id: 'a1', status: 'COMPLETED', name: 'MyAgent' });

    expect(onNotification).toHaveBeenCalledWith(
      expect.objectContaining({ title: expect.stringContaining('完成') }),
    );
    await dispose();
  });

  it('onerror reconnects with new EventSource after delay', async () => {
    const onConnectionStatus = vi.fn();
    const { subscribeToEvents } = await import('../events');
    const dispose = subscribeToEvents({ onConnectionStatus });
    vi.advanceTimersByTime(0); // trigger onopen (resets retryCount)

    const instance = MockEventSource.instances[0];
    instance.onerror?.(new Event('error'));

    expect(onConnectionStatus).toHaveBeenCalledWith(
      expect.objectContaining({ connected: false, reconnecting: true }),
    );
    expect(instance.readyState).toBe(2); // CLOSED

    vi.advanceTimersByTime(2000); // retry delay for retryCount=1
    expect(MockEventSource.instances).toHaveLength(2); // reconnected
    await dispose();
  });

  it('dispose closes EventSource and prevents reconnect', async () => {
    const { subscribeToEvents } = await import('../events');
    const dispose = subscribeToEvents({});
    vi.advanceTimersByTime(0);

    const instance = MockEventSource.instances[0];
    await dispose();
    expect(instance.readyState).toBe(2); // CLOSED

    // Simulate error after dispose — should NOT reconnect
    instance.onerror?.(new Event('error'));
    vi.advanceTimersByTime(5000);
    expect(MockEventSource.instances).toHaveLength(1); // no new instance
  });
});
