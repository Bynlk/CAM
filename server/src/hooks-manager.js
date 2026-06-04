const fs = require('fs');
const path = require('path');

const CAM_MARKER = 'cam-auto-hook';

function getClaudeSettingsPath() {
  return path.join(require('os').homedir(), '.claude', 'settings.json');
}

function loadClaudeSettings() {
  const settingsPath = getClaudeSettingsPath();
  if (fs.existsSync(settingsPath)) {
    return JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
  }
  return {};
}

function saveClaudeSettings(settings) {
  const settingsPath = getClaudeSettingsPath();
  fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
  fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
}

function autoSetupHooks(port, token) {
  const settings = loadClaudeSettings();
  if (!settings.hooks) settings.hooks = {};

  const escapedToken = JSON.stringify(token).slice(1, -1); // Escape for shell embedding
  const hookCmd = `node -e "const http=require('http'),fs=require('fs');let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const p=require('path');const b=JSON.stringify({agentId:p.basename(process.cwd()),event:'HOOK_EVENT',data:JSON.parse(d)});const r=http.request({hostname:'localhost',port:${port},path:'/api/hook',method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer ${escapedToken}','Content-Length':Buffer.byteLength(b)}},()=>{});r.on('error',()=>{});r.write(b);r.end();})"`;

  for (const eventName of ['PreToolUse', 'PostToolUse', 'Stop']) {
    const eventHook = hookCmd.replace('HOOK_EVENT', eventName);
    if (!settings.hooks[eventName]) {
      settings.hooks[eventName] = [];
    }
    const hasCamHook = settings.hooks[eventName].some(h =>
      h.hooks && h.hooks.some(hh => hh[CAM_MARKER])
    );
    if (!hasCamHook) {
      settings.hooks[eventName].push({
        hooks: [{
          type: 'command',
          command: eventHook,
          timeout: 5,
          [CAM_MARKER]: true
        }]
      });
    }
  }

  saveClaudeSettings(settings);
  console.log('Claude Code hooks auto-configured');
}

function removeCamHooks() {
  const settingsPath = getClaudeSettingsPath();
  if (!fs.existsSync(settingsPath)) return;
  const settings = loadClaudeSettings();
  if (!settings.hooks) return;

  for (const eventName of ['PreToolUse', 'PostToolUse', 'Stop']) {
    if (!settings.hooks[eventName]) continue;
    settings.hooks[eventName] = settings.hooks[eventName].filter(h =>
      !(h.hooks && h.hooks.some(hh => hh[CAM_MARKER]))
    );
    if (settings.hooks[eventName].length === 0) {
      delete settings.hooks[eventName];
    }
  }

  saveClaudeSettings(settings);
  console.log('CAM hooks removed from Claude Code settings');
}

module.exports = { autoSetupHooks, removeCamHooks, CAM_MARKER };
