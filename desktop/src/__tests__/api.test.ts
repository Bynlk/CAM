import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mockFetchJson, mockFetchError } from './helpers';

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
}));

function stubFetch(mock: ReturnType<typeof vi.fn>): void {
  vi.stubGlobal('fetch', mock);
}

describe('api.ts', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ── getBaseUrl / getToken ──

  it('getBaseUrl and getToken return defaults before init', async () => {
    const { getBaseUrl, getToken } = await import('../api');
    expect(getBaseUrl()).toBe('http://localhost:3900');
    expect(getToken()).toBe('');
  });

  // ── initServerConnection ──

  it('initServerConnection sets base url and token', async () => {
    const { invoke } = await import('@tauri-apps/api/core');
    vi.mocked(invoke).mockResolvedValue({ token: 'tok123', serverUrl: 'http://localhost:3900' });
    stubFetch(mockFetchJson({ port: 3901 }));

    const { initServerConnection, getBaseUrl, getToken } = await import('../api');
    const result = await initServerConnection();

    expect(result).toEqual({ port: 3901, token: 'tok123' });
    expect(getBaseUrl()).toBe('http://localhost:3901');
    expect(getToken()).toBe('tok123');
  });

  it('initServerConnection retries on fetch failure', async () => {
    vi.useFakeTimers();
    const { invoke } = await import('@tauri-apps/api/core');
    vi.mocked(invoke).mockResolvedValue({ token: 't', serverUrl: 'http://localhost:3900' });

    const failingFetch = vi.fn()
      .mockRejectedValueOnce(new Error('fail'))
      .mockRejectedValueOnce(new Error('fail'))
      .mockRejectedValueOnce(new Error('fail'))
      .mockResolvedValue({
        ok: true, status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ port: 3900 }),
        text: () => Promise.resolve('{}'),
      });
    stubFetch(failingFetch);

    const { initServerConnection } = await import('../api');
    const init = initServerConnection();

    for (let i = 0; i < 3; i++) {
      await vi.advanceTimersByTimeAsync(500);
    }

    const result = await init;
    expect(result).toEqual({ port: 3900, token: 't' });
    expect(failingFetch).toHaveBeenCalledTimes(4); // 3 fails + 1 success
  });

  it('initServerConnection falls back after max retries', async () => {
    vi.useFakeTimers();
    const { invoke } = await import('@tauri-apps/api/core');
    vi.mocked(invoke).mockResolvedValue({ token: 't', serverUrl: 'http://localhost:3900' });
    stubFetch(mockFetchError('always fail'));

    const { initServerConnection } = await import('../api');
    const init = initServerConnection();

    for (let i = 0; i < 10; i++) {
      await vi.advanceTimersByTimeAsync(500);
    }

    const result = await init;
    expect(result).toEqual({ port: 3900, token: 't' });
  });

  // ── httpGet ──

  it('getAgents returns agents on success', async () => {
    const agents = [{ id: 'a1', name: 'Agent 1' }];
    stubFetch(mockFetchJson({ agents, total: 1 }));

    const { api } = await import('../api');
    const result = await api.getAgents();
    expect(result).toEqual(agents);
  });

  it('getAgents throws on non-ok status', async () => {
    stubFetch(vi.fn().mockResolvedValue({
      ok: false, status: 500,
      text: () => Promise.resolve('Server error'),
    }));

    const { api } = await import('../api');
    await expect(api.getAgents()).rejects.toThrow('HTTP 500');
  });

  it('getAgents throws on non-JSON content type', async () => {
    stubFetch(vi.fn().mockResolvedValue({
      ok: true, status: 200,
      headers: new Headers({ 'content-type': 'text/html' }),
      json: () => Promise.resolve({}),
      text: () => Promise.resolve(''),
    }));

    const { api } = await import('../api');
    await expect(api.getAgents()).rejects.toThrow('Unexpected response type');
  });

  // ── auth header ──

  it('includes auth header when token is set', async () => {
    const { invoke } = await import('@tauri-apps/api/core');
    vi.mocked(invoke).mockResolvedValue({ token: 'my-token', serverUrl: 'http://localhost:3900' });
    stubFetch(
      vi.fn()
        .mockResolvedValueOnce({
          ok: true, status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ port: 3900 }),
          text: () => Promise.resolve('{}'),
        })
        .mockResolvedValueOnce({
          ok: true, status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ agents: [], total: 0 }),
          text: () => Promise.resolve('{}'),
        }),
    );

    const { initServerConnection, api } = await import('../api');
    await initServerConnection();
    await api.getAgents();

    const fetchMock = vi.mocked(fetch);
    const getAgentsCall = fetchMock.mock.calls[1];
    const headers = getAgentsCall[1]?.headers as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer my-token');
  });

  // ── httpPost ──

  it('registerAgent sends POST with JSON body', async () => {
    stubFetch(mockFetchJson({ registered: true }));

    const { api } = await import('../api');
    await api.registerAgent('test-1', 'Test');

    const fetchMock = vi.mocked(fetch);
    const call = fetchMock.mock.calls[0];
    expect(call[1]?.method).toBe('POST');
    expect(call[1]?.body).toBe(JSON.stringify({ id: 'test-1', name: 'Test', projectPath: undefined }));
  });

  it('registerAgent throws on non-ok status', async () => {
    stubFetch(vi.fn().mockResolvedValue({
      ok: false, status: 400,
      text: () => Promise.resolve('Bad request'),
    }));

    const { api } = await import('../api');
    await expect(api.registerAgent('bad', 'Bad')).rejects.toThrow('HTTP 400');
  });
});
