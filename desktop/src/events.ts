import { listen } from '@tauri-apps/api/event';

export function subscribeToEvents(callbacks: {
  onMessage?: (msg: unknown) => void;
  onAgentUpdate?: (agent: unknown) => void;
  onConnectionStatus?: (status: unknown) => void;
  onDiscoveryFound?: (url: string) => void;
  onConnectionError?: (error: string) => void;
  onNotification?: (payload: unknown) => void;
}) {
  const unlisteners: Promise<() => void>[] = [];

  if (callbacks.onMessage)
    unlisteners.push(listen('sse-message', e => callbacks.onMessage!(e.payload)));
  if (callbacks.onAgentUpdate)
    unlisteners.push(listen('sse-agent-update', e => callbacks.onAgentUpdate!(e.payload)));
  if (callbacks.onConnectionStatus)
    unlisteners.push(listen('connection-status', e => callbacks.onConnectionStatus!(e.payload)));
  if (callbacks.onDiscoveryFound)
    unlisteners.push(listen('discovery-found', e => callbacks.onDiscoveryFound!(e.payload as string)));
  if (callbacks.onConnectionError)
    unlisteners.push(listen('connection-error', e => callbacks.onConnectionError!(e.payload as string)));
  if (callbacks.onNotification)
    unlisteners.push(listen('show-notification', e => callbacks.onNotification!(e.payload)));

  return async () => {
    const fns = await Promise.all(unlisteners);
    fns.forEach(fn => fn());
  };
}
