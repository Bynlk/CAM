const clients = new Map(); // agentId -> Set of { res, id }
let clientIdCounter = 0;
let eventIdCounter = 0;
const MAX_SSE_CLIENTS = 100;

function addClient(res, agentId = null) {
  if (getClientCount() >= MAX_SSE_CLIENTS) {
    return null; // Signal caller to reject with 429
  }
  const clientId = ++clientIdCounter;
  const client = { res, id: clientId, agentId };

  const key = agentId || '*';
  if (!clients.has(key)) {
    clients.set(key, new Set());
  }
  clients.get(key).add(client);

  res.on('close', () => {
    const set = clients.get(key);
    if (set) {
      set.delete(client);
      if (set.size === 0) clients.delete(key);
    }
  });

  return clientId;
}

function broadcast(event, data, targetAgentId = null) {
  const eventId = ++eventIdCounter;
  const payload = `event: ${event}\nid: ${eventId}\nretry: 5000\ndata: ${JSON.stringify(data)}\n\n`;
  const targets = new Set();

  // Add clients subscribed to specific agent
  if (targetAgentId && clients.has(targetAgentId)) {
    for (const c of clients.get(targetAgentId)) targets.add(c);
  }
  // Add wildcard clients
  if (clients.has('*')) {
    for (const c of clients.get('*')) targets.add(c);
  }

  for (const client of targets) {
    try {
      client.res.write(payload);
    } catch (_e) {
      // Client disconnected
    }
  }
}

function sendPing() {
  const allClients = new Set();
  for (const set of clients.values()) {
    for (const c of set) allClients.add(c);
  }
  for (const client of allClients) {
    try {
      client.res.write(': ping\n\n');
    } catch (_e) { /* ignore */ }
  }
}

function getClientCount() {
  let count = 0;
  for (const set of clients.values()) count += set.size;
  return count;
}

let pingInterval = null;

function startPing() {
  if (pingInterval) return;
  pingInterval = setInterval(sendPing, 15000);
  pingInterval.unref();
}

function stopPing() {
  if (pingInterval) {
    clearInterval(pingInterval);
    pingInterval = null;
  }
}

module.exports = { addClient, broadcast, sendPing, getClientCount, startPing, stopPing };
