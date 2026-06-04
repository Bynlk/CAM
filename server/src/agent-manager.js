const { getDb } = require('./db/schema');
const { v4: uuidv4 } = require('uuid');

function toCamelCase(obj) {
  if (!obj) return obj;
  return {
    id: obj.id,
    name: obj.name,
    status: obj.status,
    projectPath: obj.project_path,
    lastHeartbeat: obj.last_heartbeat,
    createdAt: obj.created_at,
    updatedAt: obj.updated_at,
  };
}

function enrichAgent(agent) {
  if (!agent) return agent;
  const db = getDb();

  const lastMsg = db.prepare(
    'SELECT content, tool_name, event_type FROM messages WHERE agent_id = ? ORDER BY timestamp DESC LIMIT 1'
  ).get(agent.id);

  const { count: messageCount } = db.prepare(
    'SELECT COUNT(*) as count FROM messages WHERE agent_id = ?'
  ).get(agent.id);

  const currentTool = db.prepare(
    "SELECT tool_name FROM messages WHERE agent_id = ? AND event_type = 'tool_use' ORDER BY timestamp DESC LIMIT 1"
  ).get(agent.id);

  const runningSince = agent.status === 'RUNNING' ? agent.updatedAt : null;

  return {
    ...agent,
    lastMessage: lastMsg ? {
      content: lastMsg.content?.slice(0, 80) || null,
      toolName: lastMsg.tool_name,
      eventType: lastMsg.event_type,
    } : null,
    messageCount,
    currentTool: currentTool?.tool_name || null,
    runningSince,
  };
}

function getMessageCount(agentId) {
  const db = getDb();
  const { count } = db.prepare('SELECT COUNT(*) as count FROM messages WHERE agent_id = ?').get(agentId);
  return count;
}

function msgToCamelCase(obj) {
  if (!obj) return obj;
  return {
    id: obj.id,
    agentId: obj.agent_id,
    eventType: obj.event_type,
    content: obj.content,
    toolName: obj.tool_name,
    toolInput: obj.tool_input,
    toolResult: obj.tool_result,
    timestamp: obj.timestamp,
    truncated: !!obj.truncated,
  };
}

const HEARTBEAT_TIMEOUT_MS = 30000;

const VALID_STATES = ['IDLE', 'RUNNING', 'RETRYING', 'COMPLETED', 'ERROR'];

const STATE_TRANSITIONS = {
  IDLE: ['RUNNING'],
  RUNNING: ['RETRYING', 'COMPLETED', 'ERROR'],
  RETRYING: ['RUNNING', 'ERROR'],
  COMPLETED: ['IDLE'],
  ERROR: [],
};

let heartbeatTimer = null;

function registerAgent(id, name, projectPath) {
  const db = getDb();
  const now = Date.now();
  const stmt = db.prepare(`
    INSERT INTO agents (id, name, status, project_path, last_heartbeat, created_at, updated_at)
    VALUES (?, ?, 'IDLE', ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      project_path = excluded.project_path,
      last_heartbeat = excluded.last_heartbeat,
      updated_at = excluded.updated_at
  `);
  stmt.run(id, name, projectPath, now, now, now);
  return getAgent(id);
}

function getAgent(id) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM agents WHERE id = ?').get(id);
  return enrichAgent(toCamelCase(row));
}

function getAgents(status, limit = 20, offset = 0) {
  const db = getDb();
  let query = 'SELECT * FROM agents';
  let countQuery = 'SELECT COUNT(*) as total FROM agents';
  const params = [];

  if (status) {
    query += ' WHERE status = ?';
    countQuery += ' WHERE status = ?';
    params.push(status);
  }

  query += ' ORDER BY updated_at DESC LIMIT ? OFFSET ?';

  const agents = db.prepare(query).all(...params, limit, offset).map(a => enrichAgent(toCamelCase(a)));
  const { total } = db.prepare(countQuery).get(...params);

  return { agents, total };
}

function updateStatus(agentId, newStatus) {
  if (!VALID_STATES.includes(newStatus)) {
    throw new Error(`Invalid status: ${newStatus}`);
  }

  const agent = getAgent(agentId);
  if (!agent) throw new Error(`Agent not found: ${agentId}`);

  const allowed = STATE_TRANSITIONS[agent.status] || [];
  if (!allowed.includes(newStatus)) {
    throw new Error(`Invalid transition: ${agent.status} → ${newStatus}`);
  }

  const db = getDb();
  db.prepare('UPDATE agents SET status = ?, updated_at = ? WHERE id = ?')
    .run(newStatus, Date.now(), agentId);

  return getAgent(agentId);
}

function heartbeat(agentId) {
  const db = getDb();
  const now = Date.now();
  db.prepare('UPDATE agents SET last_heartbeat = ?, updated_at = ? WHERE id = ?')
    .run(now, now, agentId);
}

/**
 * Add a message to an agent's message history.
 * @param {string} agentId - The agent's unique identifier
 * @param {string} eventType - Event type (tool_use, tool_result, complete, error, etc.)
 * @param {string|null} content - Text content of the message
 * @param {string|null} toolName - Name of the tool used (for tool_use/tool_result events)
 * @param {string|null} toolInput - JSON string of tool input parameters
 * @param {string|null} toolResult - JSON string of tool output
 * @param {boolean} truncated - Whether content was truncated due to length
 * @returns {{ id: string, agentId: string, eventType: string, content: string|null, toolName: string|null, toolInput: string|null, toolResult: string|null, timestamp: number, truncated: boolean }}
 */
function addMessage(agentId, eventType, content, toolName, toolInput, toolResult, truncated = false) {
  const db = getDb();
  const id = uuidv4();
  const now = Date.now();
  db.prepare(`
    INSERT INTO messages (id, agent_id, event_type, content, tool_name, tool_input, tool_result, timestamp, truncated)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, agentId, eventType, content || null, toolName || null, toolInput || null, toolResult || null, now, truncated ? 1 : 0);
  return { id, agentId, eventType, content, toolName, toolInput, toolResult, timestamp: now, truncated };
}

function getMessages(agentId, before = null, limit = 50) {
  const db = getDb();
  let query = 'SELECT * FROM messages WHERE agent_id = ?';
  const params = [agentId];

  if (before) {
    query += ' AND timestamp < ?';
    params.push(before);
  }

  query += ' ORDER BY timestamp DESC LIMIT ?';
  params.push(limit);

  const messages = db.prepare(query).all(...params).map(msgToCamelCase);
  const hasMore = messages.length === limit;
  return { messages: messages.reverse(), hasMore };
}

function checkHeartbeats() {
  const db = getDb();
  const threshold = Date.now() - HEARTBEAT_TIMEOUT_MS;
  const stale = db.prepare(
    "SELECT id FROM agents WHERE status IN ('RUNNING', 'RETRYING') AND last_heartbeat < ?"
  ).all(threshold);

  for (const { id } of stale) {
    try {
      const db2 = getDb();
      db2.prepare("UPDATE agents SET status = 'ERROR', updated_at = ? WHERE id = ?")
        .run(Date.now(), id);
    } catch (e) { console.error('Heartbeat update failed:', e.message); }
  }
  return stale.length;
}

function cleanupOldMessages() {
  const db = getDb();
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const result = db.prepare('DELETE FROM messages WHERE timestamp < ?').run(sevenDaysAgo);
  if (result.changes > 0) {
    console.log(`Cleaned up ${result.changes} old messages`);
  }
}

let cleanupTimer = null;

function startHeartbeatMonitor() {
  if (heartbeatTimer) return;
  heartbeatTimer = setInterval(checkHeartbeats, 5000);
  heartbeatTimer.unref();
  // Cleanup old messages every hour
  cleanupTimer = setInterval(cleanupOldMessages, 3600000);
  cleanupTimer.unref();
}

function stopHeartbeatMonitor() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (cleanupTimer) {
    clearInterval(cleanupTimer);
    cleanupTimer = null;
  }
}

module.exports = {
  registerAgent,
  getAgent,
  getAgents,
  updateStatus,
  heartbeat,
  addMessage,
  getMessages,
  checkHeartbeats,
  startHeartbeatMonitor,
  stopHeartbeatMonitor,
  getMessageCount,
  HEARTBEAT_TIMEOUT_MS,
  VALID_STATES,
};
