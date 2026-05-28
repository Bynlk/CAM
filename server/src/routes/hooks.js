const { Router } = require('express');
const { handleHook } = require('../hook-parser');
const { autoSetupHooks, removeCamHooks } = require('../hooks-manager');

const router = Router();

// POST /api/hook
router.post('/api/hook', handleHook);

// POST /api/hooks/setup — install CAM hooks into Claude Code settings
router.post('/api/hooks/setup', (req, res) => {
  try {
    const port = process.env.CAM_PORT || 3900;
    const token = process.env.CAM_TOKEN;
    autoSetupHooks(port, token);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/hooks/cleanup — remove CAM hooks from Claude Code settings
router.post('/api/hooks/cleanup', (req, res) => {
  try {
    removeCamHooks();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
