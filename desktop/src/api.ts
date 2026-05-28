import { invoke } from '@tauri-apps/api/core';
import type { Agent, Message, ConnectionStatus, Settings } from './types';

export const api = {
  getAgents: () => invoke<Agent[]>('get_agents'),
  getMessages: (agentId: string, before?: number, limit = 50) =>
    invoke<Message[]>('get_messages', { agentId, before, limit }),
  connectServer: (serverUrl: string, token: string) =>
    invoke<boolean>('connect_server', { serverUrl, token }),
  disconnect: () => invoke<void>('disconnect'),
  getConnectionStatus: () => invoke<ConnectionStatus>('get_connection_status'),
  saveSettings: (serverUrl: string, token: string, notificationsEnabled?: boolean) =>
    invoke<void>('save_settings_cmd', { serverUrl, token, notificationsEnabled }),
  loadSettings: () => invoke<Settings>('load_settings_cmd'),
  startDiscovery: () => invoke<void>('start_discovery'),
};
