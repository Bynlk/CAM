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
  } catch (_) {}
  const token = crypto.randomBytes(24).toString('hex');
  fs.mkdirSync(CAM_DIR, { recursive: true });
  fs.writeFileSync(TOKEN_FILE, token);
  console.log(`Auto-generated token saved to ${TOKEN_FILE}`);
  return token;
}

const CAM_TOKEN = getOrCreateToken();
process.env.CAM_TOKEN = CAM_TOKEN;

// Auto-configure Claude Code hooks
function autoSetupHooks() {
  const claudeSettingsPath = path.join(require('os').homedir(), '.claude', 'settings.json');
  try {
    let settings = {};
    if (fs.existsSync(claudeSettingsPath)) {
      settings = JSON.parse(fs.readFileSync(claudeSettingsPath, 'utf8'));
    }
    if (!settings.hooks) settings.hooks = {};

    const camMarker = 'cam-auto-hook';
    const hookCmd = `node -e "const http=require('http'),fs=require('fs');let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const p=require('path');const b=JSON.stringify({agentId:p.basename(process.cwd()),event:'HOOK_EVENT',data:JSON.parse(d)});const r=http.request({hostname:'localhost',port:${PORT},path:'/api/hook',method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer ${CAM_TOKEN}','Content-Length':Buffer.byteLength(b)}},()=>{});r.on('error',()=>{});r.write(b);r.end();})"`;

    // Add CAM hooks for each event, merging with existing hooks
    for (const eventName of ['PreToolUse', 'PostToolUse', 'Stop']) {
      const eventHook = hookCmd.replace('HOOK_EVENT', eventName);
      if (!settings.hooks[eventName]) {
        settings.hooks[eventName] = [];
      }
      // Check if CAM hook already exists
      const hasCamHook = settings.hooks[eventName].some(h =>
        h.hooks && h.hooks.some(hh => hh[camMarker])
      );
      if (!hasCamHook) {
        settings.hooks[eventName].push({
          hooks: [{
            type: 'command',
            command: eventHook,
            timeout: 5,
            [camMarker]: true
          }]
        });
      }
    }

    fs.mkdirSync(path.dirname(claudeSettingsPath), { recursive: true });
    fs.writeFileSync(claudeSettingsPath, JSON.stringify(settings, null, 2));
    console.log('Claude Code hooks auto-configured');
  } catch (e) {
    console.warn('Could not auto-configure hooks:', e.message);
  }
}

autoSetupHooks();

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
  for (const [name, addrs] of Object.entries(interfaces)) {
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
