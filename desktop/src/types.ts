export type AgentStatus = 'IDLE' | 'RUNNING' | 'RETRYING' | 'COMPLETED' | 'ERROR';

export interface Agent {
  id: string;
  name: string;
  status: AgentStatus;
  projectPath: string | null;
  lastHeartbeat: number;
  createdAt: number;
  updatedAt: number;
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
}

export interface Settings {
  serverUrl: string;
  token: string;
  autoDiscover: boolean;
}
