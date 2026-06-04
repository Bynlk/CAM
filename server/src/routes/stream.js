const { Router } = require('express');
const { addClient } = require('../sse-server');

const router = Router();

// GET /api/stream
router.get('/api/stream', (req, res) => {
  const { agentId } = req.query;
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
