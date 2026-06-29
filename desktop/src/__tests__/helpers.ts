import { vi } from 'vitest';

/** Mock fetch that returns JSON data with the given status. */
export function mockFetchJson(data: unknown, status = 200): ReturnType<typeof vi.fn> {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: () => Promise.resolve(data),
    text: () => Promise.resolve(JSON.stringify(data)),
  });
}

/** Mock fetch that rejects with a network error. */
export function mockFetchError(message = 'Network error'): ReturnType<typeof vi.fn> {
  return vi.fn().mockRejectedValue(new Error(message));
}

/** Mock fetch that returns a non-JSON response. */
export function mockFetchNonJson(contentType = 'text/html'): ReturnType<typeof vi.fn> {
  return vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': contentType }),
    json: () => Promise.reject(new Error('Not JSON')),
    text: () => Promise.resolve('<html></html>'),
  });
}

/** Mock Tauri invoke that returns predefined responses per command. */
export function mockInvoke(responses: Record<string, unknown>): ReturnType<typeof vi.fn> {
  return vi.fn().mockImplementation((cmd: string) => {
    if (cmd in responses) {
      return Promise.resolve(responses[cmd]);
    }
    return Promise.reject(new Error(`Unknown command: ${cmd}`));
  });
}

/** Testable EventSource replacement for jsdom environment. */
export class MockEventSource {
  static instances: MockEventSource[] = [];

  url: string;
  onopen: ((ev: Event) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  readyState: number = 0; // CONNECTING

  private listeners: Record<string, ((e: MessageEvent) => void)[]> = {};

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
    // Simulate async open
    setTimeout(() => {
      this.readyState = 1; // OPEN
      this.onopen?.(new Event('open'));
    }, 0);
  }

  addEventListener(type: string, listener: (e: MessageEvent) => void): void {
    if (!this.listeners[type]) {
      this.listeners[type] = [];
    }
    this.listeners[type].push(listener);
  }

  removeEventListener(type: string, listener: (e: MessageEvent) => void): void {
    const list = this.listeners[type];
    if (list) {
      this.listeners[type] = list.filter((l) => l !== listener);
    }
  }

  close(): void {
    this.readyState = 2; // CLOSED
  }

  /** Test helper: dispatch an event to registered listeners. */
  dispatch(type: string, data: unknown): void {
    const event = { data: JSON.stringify(data) } as MessageEvent;
    this.listeners[type]?.forEach((fn) => fn(event));
  }

  /** Clear all recorded instances. Call in beforeEach. */
  static reset(): void {
    MockEventSource.instances = [];
  }
}
