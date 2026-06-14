import { invoke } from '@tauri-apps/api/core';
import type { Agent, Message, ConnectionStatus, Settings } from './types';

// Internal server base URL — always localhost
let _baseUrl = 'http://localhost:3900';
let _token = '';

/** Get current base URL (for SSE etc.) */
export function getBaseUrl(): string {
  return _baseUrl;
}

/** Get current auth token (for SSE query param) */
export function getToken(): string {
  return _token;
}

/** Initialize connection to embedded server. Retries if server isn't ready yet. */
export async function initServerConnection(): Promise<{ port: number; token: string }> {
  // Get token from Tauri IPC (not from HTTP endpoint — security fix)
  const status = await invoke<ConnectionStatus>('get_connection_status');
  _token = status.token || '';
  _baseUrl = status.serverUrl || 'http://localhost:3900';

  // Retry up to 10 times (5s total) — server may not be ready when frontend loads
  for (let i = 0; i < 10; i++) {
    try {
      const resp = await fetch(`${_baseUrl}/api/config`);
      if (resp.ok) {
        const config = await resp.json();
        _baseUrl = `http://localhost:${config.port}`;
        return { port: config.port, token: _token };
      }
    } catch {
      console.warn('[API] Server not ready, retrying...');
    }
    await new Promise(r => setTimeout(r, 500));
  }
  // Final fallback
  return { port: 3900, token: _token };
}

function authHeaders(): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (_token) h['Authorization'] = `Bearer ${_token}`;
  return h;
}

async function httpGet<T>(path: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const resp = await fetch(`${_baseUrl}${path}`, {
      headers: authHeaders(),
      signal: controller.signal,
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      throw new Error(`HTTP ${resp.status}: ${text.slice(0, 200)}`);
    }
    const contentType = resp.headers.get('content-type');
    if (!contentType?.includes('application/json')) {
      throw new Error(`Unexpected response type: ${contentType}`);
    }
    return resp.json();
  } finally {
    clearTimeout(timer);
  }
}

async function httpPost<T>(path: string, body?: unknown): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const resp = await fetch(`${_baseUrl}${path}`, {
      method: 'POST',
      headers: authHeaders(),
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      throw new Error(`HTTP ${resp.status}: ${text.slice(0, 200)}`);
    }
    const contentType = resp.headers.get('content-type');
    if (!contentType?.includes('application/json')) {
      throw new Error(`Unexpected response type: ${contentType}`);
    }
    return resp.json();
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  getAgents: () => httpGet<{ agents: Agent[]; total: number }>('/api/agents').then(r => r.agents),

  getMessages: (agentId: string, before?: number, limit = 50) => {
    let url = `/api/agents/${agentId}/messages?limit=${limit}`;
    if (before) url += `&before=${before}`;
    return httpGet<{ messages: Message[] }>(url).then(r => r.messages);
  },

  getConnectionStatus: () => invoke<ConnectionStatus>('get_connection_status'),

  saveSettings: (_serverUrl?: string, _token?: string, notificationsEnabled?: boolean) =>
    invoke<void>('save_settings_cmd', { notificationsEnabled }),

  loadSettings: () => invoke<Settings>('load_settings_cmd'),

  /** Get server info for phone connection (QR code) */
  getConnectInfo: () => httpGet<{ url: string; port: number; host: string }>('/api/connect-info'),

  /** Register agent (used by Claude Code hooks) */
  registerAgent: (id: string, name: string, projectPath?: string) =>
    httpPost('/api/agents/register', { id, name, projectPath }),
};
