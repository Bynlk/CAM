export type AgentStatus = 'IDLE' | 'RUNNING' | 'RETRYING' | 'COMPLETED' | 'ERROR';

export interface LastMessage {
  content: string | null;
  toolName: string | null;
  eventType: string;
}

export interface Agent {
  id: string;
  name: string;
  status: AgentStatus;
  projectPath: string | null;
  lastHeartbeat: number;
  createdAt: number;
  updatedAt: number;
  lastMessage: LastMessage | null;
  messageCount: number;
  currentTool: string | null;
  runningSince: number | null;
}

export interface Message {
  id: string;
  agentId: string;
  eventType: string;
  content: string | null;
  toolName: string | null;
  toolInput: string | null;
  toolResult: string | null;
  timestamp: number;
  truncated: boolean;
}

export interface ConnectionStatus {
  connected: boolean;
  serverUrl: string;
  reconnecting: boolean;
  agentCount: number;
  token?: string;
}

export interface Settings {
  serverUrl: string;
  token: string;
  autoDiscover: boolean;
  notificationsEnabled: boolean;
}
