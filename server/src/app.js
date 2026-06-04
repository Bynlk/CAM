const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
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
const { autoSetupHooks, removeCamHooks } = require('./hooks-manager');

const app = express();
const PORT = process.env.CAM_PORT || 3900;
const BIND = process.env.CAM_BIND || '127.0.0.1';

// Auto-generate token if not set
const CAM_DIR = path.join(require('os').homedir(), '.cam');
const TOKEN_FILE = path.join(CAM_DIR, 'token');

function getOrCreateToken() {
  if (process.env.CAM_TOKEN) return process.env.CAM_TOKEN;
  try {
    if (fs.existsSync(TOKEN_FILE)) {
      return fs.readFileSync(TOKEN_FILE, 'utf8').trim();
    }
  } catch (_) { /* token file not readable, will generate new */ }
  const token = crypto.randomBytes(24).toString('hex');
  fs.mkdirSync(CAM_DIR, { recursive: true });
  fs.writeFileSync(TOKEN_FILE, token);
  console.log(`Auto-generated token saved to ${TOKEN_FILE}`);
  return token;
}

const CAM_TOKEN = getOrCreateToken();
process.env.CAM_TOKEN = CAM_TOKEN;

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

// Public config endpoint (no auth) for desktop auto-discovery
app.get('/api/config', (req, res) => {
  res.json({ port: PORT, token: CAM_TOKEN, bind: BIND });
});

// Public connect-info endpoint for QR code generation
app.get('/api/connect-info', (req, res) => {
  const os = require('os');
  const interfaces = os.networkInterfaces();
  let lanIp = '127.0.0.1';
  for (const [_name, addrs] of Object.entries(interfaces)) {
    for (const addr of addrs) {
      if (addr.family === 'IPv4' && !addr.internal) {
        lanIp = addr.address;
        break;
      }
    }
  }
  res.json({
    url: `http://${lanIp}:${PORT}`,
    token: CAM_TOKEN,
    version: '1.0',
  });
});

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

if (require.main === module) {
  initFcm();
  app.listen(PORT, BIND, () => {
    console.log(`CAM server listening on ${BIND}:${PORT}`);
    startPing();
    startHeartbeatMonitor();
  });
}

module.exports = app;
module.exports.autoSetupHooks = () => autoSetupHooks(PORT, CAM_TOKEN);
module.exports.removeCamHooks = removeCamHooks;
module.exports.PORT = PORT;
module.exports.CAM_TOKEN = CAM_TOKEN;
