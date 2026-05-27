#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const os = require('os');

const SERVER_URL = process.env.CAM_SERVER_URL || 'http://localhost:3000';
const CAM_TOKEN = process.env.CAM_TOKEN || '';

const claudeDir = path.join(os.homedir(), '.claude');
const settingsPath = path.join(claudeDir, 'settings.json');

const hookScript = `
# CAM Hook - sends events to CAM relay server
$agentId = if ($env:AGENT_ID) { $env:AGENT_ID } else { "default" }
$body = @{
    agentId = $agentId
    event = $env:CLAUDE_HOOK_EVENT
    data = $input | ConvertFrom-Json -AsHashtable
} | ConvertTo-Json -Depth 10

Invoke-RestMethod -Uri "${SERVER_URL}/api/hook" -Method Post -Body $body -ContentType "application/json" -Headers @{ Authorization = "Bearer ${CAM_TOKEN}" }
`;

function setupHooks() {
  if (!fs.existsSync(claudeDir)) {
    fs.mkdirSync(claudeDir, { recursive: true });
  }

  let settings = {};
  if (fs.existsSync(settingsPath)) {
    try {
      settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    } catch (_e) {
      console.warn('Warning: Could not parse existing settings.json, will overwrite');
    }
  }

  settings.hooks = {
    PreToolUse: [
      {
        type: 'command',
        command: `node -e "const http = require('http'); const data = JSON.stringify({agentId: process.env.AGENT_ID || 'default', event: 'PreToolUse', data: JSON.parse(require('fs').readFileSync(0,'utf8'))}); const req = http.request({hostname:'localhost',port:${process.env.CAM_PORT || 3000},path:'/api/hook',method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer ${CAM_TOKEN}','Content-Length':Buffer.byteLength(data)}},()=>{}); req.write(data); req.end();"`
      }
    ],
    PostToolUse: [
      {
        type: 'command',
        command: `node -e "const http = require('http'); const data = JSON.stringify({agentId: process.env.AGENT_ID || 'default', event: 'PostToolUse', data: JSON.parse(require('fs').readFileSync(0,'utf8'))}); const req = http.request({hostname:'localhost',port:${process.env.CAM_PORT || 3000},path:'/api/hook',method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer ${CAM_TOKEN}','Content-Length':Buffer.byteLength(data)}},()=>{}); req.write(data); req.end();"`
      }
    ],
    Stop: [
      {
        type: 'command',
        command: `node -e "const http = require('http'); const data = JSON.stringify({agentId: process.env.AGENT_ID || 'default', event: 'Stop', data: JSON.parse(require('fs').readFileSync(0,'utf8'))}); const req = http.request({hostname:'localhost',port:${process.env.CAM_PORT || 3000},path:'/api/hook',method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer ${CAM_TOKEN}','Content-Length':Buffer.byteLength(data)}},()=>{}); req.write(data); req.end();"`
      }
    ],
  };

  fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
  console.log(`Hooks configured at ${settingsPath}`);
  console.log(`Server URL: ${SERVER_URL}`);
}

if (require.main === module) {
  setupHooks();
}

module.exports = { setupHooks };
