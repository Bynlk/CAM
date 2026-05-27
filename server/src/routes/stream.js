const { Router } = require('express');
const { addClient } = require('../sse-server');

const router = Router();

// GET /api/stream
router.get('/api/stream', (req, res) => {
  const { agentId } = req.query;
  console.log(`[SSE] Client connecting from ${req.ip}`);

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  res.write(': connected\n\n');
  console.log(`[SSE] Client connected, agentId=${agentId || '*'}`);

  addClient(res, agentId || null);
});

module.exports = router;
