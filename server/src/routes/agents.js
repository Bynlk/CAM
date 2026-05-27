const { Router } = require('express');
const { registerAgent, getAgent, getAgents, heartbeat, updateStatus } = require('../agent-manager');

const router = Router();

// POST /api/agents/register
router.post('/api/agents/register', (req, res) => {
  try {
    const { id, name, projectPath } = req.body;
    if (!id || !name) {
      return res.status(400).json({ error: 'id and name are required' });
    }
    const agent = registerAgent(id, name, projectPath || null);
    res.status(201).json(agent);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/agents
router.get('/api/agents', (req, res) => {
  try {
    const { status, limit = 20, offset = 0 } = req.query;
    const result = getAgents(status || null, parseInt(limit), parseInt(offset));
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/agents/:id
router.get('/api/agents/:id', (req, res) => {
  try {
    const agent = getAgent(req.params.id);
    if (!agent) return res.status(404).json({ error: 'Agent not found' });
    res.json(agent);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/agents/:id/heartbeat
router.post('/api/agents/:id/heartbeat', (req, res) => {
  try {
    heartbeat(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/agents/:id/status
router.patch('/api/agents/:id/status', (req, res) => {
  try {
    const { status } = req.body;
    if (!status) return res.status(400).json({ error: 'status is required' });
    const agent = updateStatus(req.params.id, status);
    res.json(agent);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
