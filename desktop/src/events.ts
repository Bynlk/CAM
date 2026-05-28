/**
 * Subscribe to server events via SSE (Server-Sent Events).
 * Connects directly to the embedded HTTP server's /api/stream endpoint.
 */
export function subscribeToEvents(callbacks: {
  onMessage?: (msg: unknown) => void;
  onAgentUpdate?: (agent: unknown) => void;
  onConnectionStatus?: (status: unknown) => void;
  onNotification?: (payload: unknown) => void;
}) {
  let eventSource: EventSource | null = null;
  let disposed = false;

  function connect() {
    if (disposed) return;

    const baseUrl = 'http://localhost:3900';
    eventSource = new EventSource(`${baseUrl}/api/stream`);

    eventSource.onopen = () => {
      if (callbacks.onConnectionStatus) {
        callbacks.onConnectionStatus({
          connected: true,
          serverUrl: baseUrl,
          reconnecting: false,
          agentCount: 0,
        });
      }
    };

    eventSource.addEventListener('message', (e) => {
      if (callbacks.onMessage) {
        try {
          callbacks.onMessage(JSON.parse((e as MessageEvent).data));
        } catch {
          callbacks.onMessage((e as MessageEvent).data);
        }
      }
    });

    eventSource.addEventListener('agent_update', (e) => {
      if (callbacks.onAgentUpdate) {
        try {
          const data = JSON.parse((e as MessageEvent).data);
          callbacks.onAgentUpdate(data);

          // Detect terminal states for notifications
          const status = data.status;
          const name = data.name || 'Agent';
          if ((status === 'COMPLETED' || status === 'ERROR') && callbacks.onNotification) {
            callbacks.onNotification({
              title: status === 'COMPLETED' ? `${name} 完成` : `${name} 出错`,
              body: status === 'COMPLETED' ? '任务已完成' : '任务执行出错，请检查',
            });
          }
        } catch {
          callbacks.onAgentUpdate((e as MessageEvent).data);
        }
      }
    });

    eventSource.onerror = () => {
      if (callbacks.onConnectionStatus) {
        callbacks.onConnectionStatus({
          connected: false,
          serverUrl: baseUrl,
          reconnecting: true,
          agentCount: 0,
        });
      }
      // EventSource auto-reconnects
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
