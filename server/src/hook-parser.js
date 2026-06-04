const { broadcast } = require('./sse-server');
const { addMessage, getAgent, updateStatus, heartbeat, getMessageCount } = require('./agent-manager');
const { truncate } = require('./utils/truncate');
const { sendPush } = require('./fcm-service');

class NotFoundError extends Error {
  constructor(message) {
    super(message);
    this.name = 'NotFoundError';
  }
}

const EVENT_MAP = {
  PreToolUse: 'tool_use',
  PostToolUse: 'tool_result',
  Stop: 'complete',
  SubagentStop: 'complete',
  Notification: 'error',
};

const STATUS_MAP = {
  PreToolUse: 'RUNNING',
  PostToolUse: 'RUNNING',
  Stop: 'COMPLETED',
  SubagentStop: 'COMPLETED',
  Notification: 'ERROR',
};

function parseHookEvent(body) {
  const { agentId, event, data } = body;

  if (!agentId || !event) {
    throw new Error('agentId and event are required');
  }

  // Ensure agent exists
  const agent = getAgent(agentId);
  if (!agent) {
    throw new NotFoundError(`Agent not found: ${agentId}`);
  }

  // Update heartbeat
  heartbeat(agentId);

  // Map hook event to internal event type
  const eventType = EVENT_MAP[event] || event;

  // Determine content based on event type
  let content = null;
  let toolName = null;
  let toolInput = null;
  let toolResult = null;
  let truncated = false;

  if (event === 'PreToolUse') {
    if (data?.type === 'text_delta' || data?.type === 'text') {
      content = data?.content || data?.text || null;
    } else if (data?.type === 'thinking_start') {
      content = '[Thinking...]';
    } else if (data?.type === 'thinking_end') {
      content = '[Thinking complete]';
    } else {
      toolName = data?.tool_name || data?.tool || null;
      const inputStr = JSON.stringify(data?.input || data?.tool_input || {});
      const result = truncate(inputStr);
      toolInput = result.text;
      truncated = result.truncated;
    }
  } else if (event === 'PostToolUse') {
    if (data?.type === 'thinking_end') {
      content = '[Thinking complete]';
    } else {
      toolName = data?.tool_name || data?.tool || null;
      const resultStr = JSON.stringify(data?.result || data?.output || {});
      const result = truncate(resultStr);
      toolResult = result.text;
      truncated = result.truncated;
    }
  } else if (event === 'Stop' || event === 'SubagentStop') {
    content = data?.message || data?.summary || 'Agent completed';
  } else if (event === 'Notification') {
    content = data?.content || data?.message || data?.error || 'Unknown error';
  } else {
    content = data?.content || data?.message || JSON.stringify(data || {});
  }

  // Update agent status
  const newStatus = STATUS_MAP[event];
  if (newStatus) {
    try {
      updateStatus(agentId, newStatus);
    } catch (_e) {
      // Invalid transition, ignore
    }
  }

  // Store message
  const msg = addMessage(agentId, eventType, content, toolName, toolInput, toolResult, truncated);

  // Broadcast to SSE clients
  broadcast('message', {
    agentId,
    type: eventType,
    content,
    toolName,
    toolInput,
    toolResult,
    timestamp: msg.timestamp,
    truncated,
  }, agentId);

  // Broadcast agent status update
  const updatedAgent = getAgent(agentId);
  broadcast('agent_update', {
    agentId,
    status: updatedAgent.status,
    name: updatedAgent.name,
    currentTool: updatedAgent.currentTool || null,
    messageCount: getMessageCount(agentId),
    timestamp: Date.now(),
  });

  // Send FCM push for complete/error events
  if (event === 'Stop' || event === 'SubagentStop') {
    const summary = content ? content.slice(0, 40) : 'Task completed';
    sendPush(`${updatedAgent.name} completed`, summary, agentId);
  } else if (event === 'Notification') {
    const errorMsg = content ? content.slice(0, 40) : 'Unknown error';
    sendPush(`${updatedAgent.name} error`, errorMsg, agentId);
  }

  return msg;
}

function handleHook(req, res) {
  try {
    const msg = parseHookEvent(req.body);
    res.status(201).json(msg);
  } catch (err) {
    const status = err instanceof NotFoundError ? 404 : 400;
    res.status(status).json({ error: err.message });
  }
}

module.exports = { parseHookEvent, handleHook };
