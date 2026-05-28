const { closeDb, resetDb } = require('../src/db/schema');

// Set test DB path before requiring agent-manager
process.env.CAM_DB_PATH = ':memory:';

const {
  registerAgent,
  getAgent,
  getAgents,
  updateStatus,
  heartbeat,
  addMessage,
  getMessages,
  checkHeartbeats,
  HEARTBEAT_TIMEOUT_MS,
} = require('../src/agent-manager');

afterAll(() => {
  closeDb();
});

describe('Agent Manager', () => {
  beforeEach(() => {
    resetDb();
    registerAgent('test-1', 'Test Agent', '/project');
  });

  test('registerAgent creates agent with IDLE status', () => {
    const agent = registerAgent('new-1', 'New Agent', '/path');
    expect(agent.id).toBe('new-1');
    expect(agent.name).toBe('New Agent');
    expect(agent.status).toBe('IDLE');
    expect(agent.projectPath).toBe('/path');
  });

  test('registerAgent upserts on duplicate id', () => {
    registerAgent('test-1', 'Updated Name', '/new-path');
    const agent = getAgent('test-1');
    expect(agent.name).toBe('Updated Name');
    expect(agent.projectPath).toBe('/new-path');
  });

  test('getAgent returns agent by id', () => {
    const agent = getAgent('test-1');
    expect(agent).toBeDefined();
    expect(agent.id).toBe('test-1');
  });

  test('getAgent returns undefined for missing', () => {
    const agent = getAgent('nonexistent');
    expect(agent).toBeUndefined();
  });

  test('getAgents returns paginated list', () => {
    registerAgent('test-2', 'Agent 2', '/p2');
    const result = getAgents(null, 10, 0);
    expect(result.agents.length).toBe(2);
    expect(result.total).toBe(2);
  });

  test('getAgents filters by status', () => {
    registerAgent('test-2', 'Agent 2', '/p2');
    const result = getAgents('IDLE', 10, 0);
    expect(result.agents.length).toBe(2);
  });

  test('updateStatus transitions IDLE to RUNNING', () => {
    const agent = updateStatus('test-1', 'RUNNING');
    expect(agent.status).toBe('RUNNING');
  });

  test('updateStatus transitions RUNNING to COMPLETED', () => {
    updateStatus('test-1', 'RUNNING');
    const agent = updateStatus('test-1', 'COMPLETED');
    expect(agent.status).toBe('COMPLETED');
  });

  test('updateStatus transitions RUNNING to ERROR', () => {
    updateStatus('test-1', 'RUNNING');
    const agent = updateStatus('test-1', 'ERROR');
    expect(agent.status).toBe('ERROR');
  });

  test('updateStatus transitions RUNNING to RETRYING', () => {
    updateStatus('test-1', 'RUNNING');
    const agent = updateStatus('test-1', 'RETRYING');
    expect(agent.status).toBe('RETRYING');
  });

  test('updateStatus rejects invalid transition', () => {
    expect(() => updateStatus('test-1', 'COMPLETED')).toThrow('Invalid transition');
  });

  test('updateStatus rejects IDLE to ERROR', () => {
    expect(() => updateStatus('test-1', 'ERROR')).toThrow('Invalid transition');
  });

  test('updateStatus rejects invalid status value', () => {
    expect(() => updateStatus('test-1', 'INVALID')).toThrow('Invalid status');
  });

  test('updateStatus throws for missing agent', () => {
    expect(() => updateStatus('nonexistent', 'RUNNING')).toThrow('not found');
  });

  test('heartbeat updates lastHeartbeat', () => {
    const before = getAgent('test-1').lastHeartbeat;
    heartbeat('test-1');
    const after = getAgent('test-1').lastHeartbeat;
    expect(after).toBeGreaterThanOrEqual(before);
  });

  test('addMessage creates message', () => {
    const msg = addMessage('test-1', 'text_delta', 'Hello', null, null, null);
    expect(msg.agentId).toBe('test-1');
    expect(msg.eventType).toBe('text_delta');
    expect(msg.content).toBe('Hello');
  });

  test('getMessages returns messages in ascending order', () => {
    addMessage('test-1', 'text_delta', 'First');
    addMessage('test-1', 'text_delta', 'Second');
    const result = getMessages('test-1');
    expect(result.messages.length).toBe(2);
    expect(result.messages[0].content).toBe('First');
    expect(result.messages[1].content).toBe('Second');
  });

  test('getMessages supports cursor pagination', () => {
    const { getDb } = require('../src/db/schema');
    const db = getDb();
    const now = Date.now();
    db.prepare("INSERT INTO messages (id, agent_id, event_type, content, timestamp) VALUES (?, ?, ?, ?, ?)").run('m1', 'test-1', 'text_delta', 'First', now - 3000);
    db.prepare("INSERT INTO messages (id, agent_id, event_type, content, timestamp) VALUES (?, ?, ?, ?, ?)").run('m2', 'test-1', 'text_delta', 'Second', now - 2000);
    db.prepare("INSERT INTO messages (id, agent_id, event_type, content, timestamp) VALUES (?, ?, ?, ?, ?)").run('m3', 'test-1', 'text_delta', 'Third', now - 1000);
    const result = getMessages('test-1', now - 2000, 10);
    expect(result.messages.length).toBe(1);
    expect(result.messages[0].content).toBe('First');
  });

  test('checkHeartbeats marks stale agents as ERROR', () => {
    updateStatus('test-1', 'RUNNING');
    // Manually set last_heartbeat to past
    const { getDb } = require('../src/db/schema');
    const db = getDb();
    db.prepare('UPDATE agents SET last_heartbeat = ? WHERE id = ?')
      .run(Date.now() - HEARTBEAT_TIMEOUT_MS - 1000, 'test-1');
    const count = checkHeartbeats();
    expect(count).toBe(1);
    expect(getAgent('test-1').status).toBe('ERROR');
  });

  test('getAgent returns enriched fields with no messages', () => {
    const agent = getAgent('test-1');
    expect(agent.lastMessage).toBeNull();
    expect(agent.messageCount).toBe(0);
    expect(agent.currentTool).toBeNull();
    expect(agent.runningSince).toBeNull();
  });

  test('getAgent returns enriched fields after messages', () => {
    addMessage('test-1', 'tool_use', null, 'bash', 'echo hello', null);
    addMessage('test-1', 'tool_result', 'hello', 'bash', null, 'hello');
    const agent = getAgent('test-1');
    expect(agent.messageCount).toBe(2);
    expect(agent.currentTool).toBe('bash');
    expect(agent.lastMessage).toBeDefined();
    expect(agent.lastMessage.eventType).toBe('tool_result');
  });

  test('getAgent returns runningSince when RUNNING', () => {
    updateStatus('test-1', 'RUNNING');
    const agent = getAgent('test-1');
    expect(agent.runningSince).not.toBeNull();
  });

  test('getAgents returns enriched fields for all agents', () => {
    addMessage('test-1', 'tool_use', null, 'bash', 'ls', null);
    registerAgent('test-2', 'Agent 2', '/p2');
    addMessage('test-2', 'text_delta', 'hello');
    const result = getAgents(null, 10, 0);
    const a1 = result.agents.find(a => a.id === 'test-1');
    const a2 = result.agents.find(a => a.id === 'test-2');
    expect(a1.messageCount).toBe(1);
    expect(a1.currentTool).toBe('bash');
    expect(a2.messageCount).toBe(1);
    expect(a2.currentTool).toBeNull();
  });
});
