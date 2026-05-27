const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const healthRouter = require('./routes/health');
const agentsRouter = require('./routes/agents');
const messagesRouter = require('./routes/messages');
const streamRouter = require('./routes/stream');
const hooksRouter = require('./routes/hooks');
const devicesRouter = require('./routes/devices');
const { startPing } = require('./sse-server');
const { startHeartbeatMonitor } = require('./agent-manager');
const { initFcm } = require('./fcm-service');
const { authMiddleware } = require('./middleware/auth');
const rateLimiter = require('./middleware/rate-limit');

const app = express();

app.use(helmet());
const CAM_CORS = process.env.CAM_CORS || '*';
app.use(cors({
  origin: CAM_CORS === '*' ? '*' : CAM_CORS.split(',').map(s => s.trim()),
  credentials: true,
}));
app.use(morgan('short'));
app.use(express.json({ limit: '1mb' }));

// Public routes
app.use('/', healthRouter);

// Protected routes
app.use(authMiddleware);
if (BIND === '0.0.0.0') {
  app.use('/api/', rateLimiter);
}
app.use('/', agentsRouter);
app.use('/', messagesRouter);
app.use('/', streamRouter);
app.use('/', hooksRouter);
app.use('/', devicesRouter);

// Error handler
app.use((err, _req, res, _next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.CAM_PORT || 3000;
const BIND = process.env.CAM_BIND || '127.0.0.1';

if (require.main === module) {
  initFcm();
  app.listen(PORT, BIND, () => {
    console.log(`CAM server listening on ${BIND}:${PORT}`);
    startPing();
    startHeartbeatMonitor();
  });
}

module.exports = app;
