import { getBaseUrl, getToken } from './api';
import type { Agent, Message, ConnectionStatus } from './types';

interface SSECallbacks {
  onMessage?: (msg: Message) => void;
  onAgentUpdate?: (agent: Agent) => void;
  onConnectionStatus?: (status: ConnectionStatus) => void;
  onNotification?: (payload: { title: string; body: string }) => void;
}

let eventSource: EventSource | null = null;
let disposed = false;
let retryCount = 0;
const MAX_RETRIES = 50;

/** Reset SSE state to allow reconnection after dispose */
export function resetSseState(): void {
  disposed = false;
  eventSource = null;
  retryCount = 0;
}

export function subscribeToEvents(callbacks: SSECallbacks): () => Promise<void> {
  function connect(): void {
    if (disposed) return;

    const baseUrl = getBaseUrl();
    const token = getToken();
    const url = token ? `${baseUrl}/api/stream?token=${encodeURIComponent(token)}` : `${baseUrl}/api/stream`;
    eventSource = new EventSource(url);

    eventSource.onopen = () => {
      retryCount = 0;
      callbacks.onConnectionStatus?.({
        connected: true,
        serverUrl: baseUrl,
        reconnecting: false,
        agentCount: 0,
      } as ConnectionStatus);
    };

    eventSource.addEventListener('message', (e) => {
      try {
        const msg = JSON.parse((e as MessageEvent).data) as Message;
        callbacks.onMessage?.(msg);
      } catch { /* malformed SSE data */ }
    });

    eventSource.addEventListener('agent_update', (e) => {
      try {
        const data = JSON.parse((e as MessageEvent).data) as Agent;
        callbacks.onAgentUpdate?.(data);

        const status = data.status;
        const name = data.name || 'Agent';
        if ((status === 'COMPLETED' || status === 'ERROR') && callbacks.onNotification) {
          callbacks.onNotification({
            title: status === 'COMPLETED' ? `${name} 完成` : `${name} 出错`,
            body: status === 'COMPLETED' ? '任务已完成' : '任务执行出错，请检查',
          });
        }
      } catch { /* malformed SSE data */ }
    });

    eventSource.onerror = () => {
      retryCount++;
      if (retryCount > MAX_RETRIES) {
        callbacks.onConnectionStatus?.({
          connected: false,
          serverUrl: baseUrl,
          reconnecting: false,
          agentCount: 0,
        } as ConnectionStatus);
        eventSource?.close();
        return;
      }
      callbacks.onConnectionStatus?.({
        connected: false,
        serverUrl: baseUrl,
        reconnecting: true,
        agentCount: 0,
      } as ConnectionStatus);
      eventSource?.close();
      const delay = Math.min(1000 * Math.pow(2, retryCount), 30000);
      setTimeout(connect, delay);
    };
  }

  connect();

  return async () => {
    disposed = true;
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
  };
}
