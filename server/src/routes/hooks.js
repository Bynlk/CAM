const { Router } = require('express');
const { handleHook } = require('../hook-parser');

const router = Router();

// POST /api/hook
router.post('/api/hook', handleHook);

module.exports = router;
