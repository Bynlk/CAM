const { Router } = require('express');
const { addClient } = require('../sse-server');

const router = Router();

// GET /api/stream
router.get('/api/stream', (req, res) => {
  const { agentId } = req.query;

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  res.write(': connected\n\n');

  addClient(res, agentId || null);
});

module.exports = router;
