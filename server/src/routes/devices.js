const { Router } = require('express');
const { registerDevice } = require('../fcm-service');

const router = Router();

// POST /api/devices/register
router.post('/api/devices/register', (req, res) => {
  try {
    const { token, platform } = req.body;
    if (!token) {
      return res.status(400).json({ error: 'token is required' });
    }
    registerDevice(token, platform || 'android');
    res.status(201).json({ registered: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
