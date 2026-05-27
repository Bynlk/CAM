const { Router } = require('express');
const { getMessages, addMessage } = require('../agent-manager');

const router = Router();

// GET /api/agents/:id/messages
router.get('/api/agents/:id/messages', (req, res) => {
  try {
    const { before, limit = 50 } = req.query;
    const result = getMessages(
      req.params.id,
      before ? parseInt(before) : null,
      parseInt(limit)
    );
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/agents/:id/messages (for testing)
router.post('/api/agents/:id/messages', (req, res) => {
  try {
    const { eventType, content, toolName, toolInput, toolResult } = req.body;
    if (!eventType) {
      return res.status(400).json({ error: 'eventType is required' });
    }
    const msg = addMessage(req.params.id, eventType, content, toolName, toolInput, toolResult);
    res.status(201).json(msg);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
