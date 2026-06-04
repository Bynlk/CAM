const { Router } = require('express');
const { addClient } = require('../sse-server');

const router = Router();

// GET /api/stream
router.get('/api/stream', (req, res) => {
  const { agentId, token } = req.query;

  // Authenticate via query param (EventSource can't send headers)
  const expectedToken = process.env.CAM_TOKEN;
  if (expectedToken && token !== expectedToken) {
    return res.status(401).json({ error: 'Invalid or missing token' });
  }

  console.log(`[SSE] Client connecting from ${req.ip}`);

  const clientId = addClient(res, agentId || null);
  if (clientId === null) {
    return res.status(429).json({ error: 'Too many SSE connections' });
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  res.write(': connected\n\n');
  console.log(`[SSE] Client connected, agentId=${agentId || '*'}, id=${clientId}`);
});

module.exports = router;
