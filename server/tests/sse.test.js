const http = require('http');
const { closeDb, resetDb } = require('../src/db/schema');

process.env.CAM_DB_PATH = ':memory:';
process.env.CAM_TOKEN = 'test-token';

const app = require('../src/app');
const { startPing, stopPing } = require('../src/sse-server');
const { startHeartbeatMonitor, stopHeartbeatMonitor } = require('../src/agent-manager');

let server;
let port;

beforeAll((done) => {
  server = app.listen(0, () => {
    port = server.address().port;
    startPing();
    startHeartbeatMonitor();
    done();
  });
});

afterAll((done) => {
  stopPing();
  stopHeartbeatMonitor();
  closeDb();
  server.close(done);
});

beforeEach(() => {
  resetDb();
});

function makeRequest(method, path, body) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port,
      path,
      method,
      headers: {
        'Authorization': 'Bearer test-token',
        'Content-Type': 'application/json',
      },
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data), headers: res.headers });
        } catch {
          resolve({ status: res.statusCode, data, headers: res.headers });
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function connectSSE(agentId) {
  return new Promise((resolve, reject) => {
    const params = new URLSearchParams({ token: 'test-token' });
    if (agentId) params.set('agentId', agentId);
    const url = `/api/stream?${params.toString()}`;
    const options = {
      hostname: 'localhost',
      port,
      path: url,
      method: 'GET',
    };
    const req = http.request(options, (res) => {
      resolve({ res, req });
    });
    req.on('error', reject);
    req.end();
  });
}

describe('SSE Integration', () => {
  test('SSE connection receives initial comment', (done) => {
    connectSSE().then(({ res }) => {
      let received = '';
      res.on('data', (chunk) => {
        received += chunk.toString();
        if (received.includes(': connected')) {
          res.destroy();
          done();
        }
      });
    });
  }, 5000);

  test('hook event broadcasts to SSE clients', (done) => {
    // Register agent first
    makeRequest('POST', '/api/agents/register', {
      id: 'sse-test-1',
      name: 'SSE Test',
      projectPath: '/test',
    }).then(() => {
      return connectSSE('sse-test-1');
    }).then(({ res }) => {
      let received = '';
      res.on('data', (chunk) => {
        received += chunk.toString();
        if (received.includes('event: message')) {
          const dataMatch = received.match(/data: (.+)/);
          if (dataMatch) {
            const parsed = JSON.parse(dataMatch[1]);
            expect(parsed.type).toBe('tool_use');
            expect(parsed.toolName).toBe('bash');
            res.destroy();
            done();
          }
        }
      });

      // Send hook event after a small delay
      setTimeout(() => {
        makeRequest('POST', '/api/hook', {
          agentId: 'sse-test-1',
          event: 'PreToolUse',
          data: { tool: 'bash', input: { command: 'ls' } },
        });
      }, 100);
    });
  }, 10000);

  test('register agent returns 201', async () => {
    const res = await makeRequest('POST', '/api/agents/register', {
      id: 'integ-1',
      name: 'Integration Agent',
      projectPath: '/test',
    });
    expect(res.status).toBe(201);
    expect(res.data.id).toBe('integ-1');
    expect(res.data.status).toBe('IDLE');
  });

  test('get agents returns list', async () => {
    await makeRequest('POST', '/api/agents/register', {
      id: 'integ-1',
      name: 'Agent 1',
      projectPath: '/test',
    });
    const res = await makeRequest('GET', '/api/agents');
    expect(res.status).toBe(200);
    expect(res.data.agents.length).toBeGreaterThan(0);
    expect(res.data.total).toBeGreaterThan(0);
  });

  test('hook event updates agent status', async () => {
    await makeRequest('POST', '/api/agents/register', {
      id: 'integ-2',
      name: 'Agent 2',
      projectPath: '/test',
    });
    await makeRequest('POST', '/api/hook', {
      agentId: 'integ-2',
      event: 'PreToolUse',
      data: { tool: 'bash', input: {} },
    });
    const res = await makeRequest('GET', '/api/agents/integ-2');
    expect(res.data.status).toBe('RUNNING');
  });

  test('hook event stores message', async () => {
    await makeRequest('POST', '/api/agents/register', {
      id: 'integ-3',
      name: 'Agent 3',
      projectPath: '/test',
    });
    await makeRequest('POST', '/api/hook', {
      agentId: 'integ-3',
      event: 'PreToolUse',
      data: { tool: 'bash', input: { command: 'echo hello' } },
    });
    const res = await makeRequest('GET', '/api/agents/integ-3/messages');
    expect(res.data.messages.length).toBe(1);
    expect(res.data.messages[0].eventType).toBe('tool_use');
  });

  test('health endpoint is public', async () => {
    const res = await new Promise((resolve, reject) => {
      http.get(`http://localhost:${port}/health`, (r) => {
        let data = '';
        r.on('data', c => data += c);
        r.on('end', () => resolve({ status: r.statusCode, data: JSON.parse(data) }));
      }).on('error', reject);
    });
    expect(res.status).toBe(200);
    expect(res.data.status).toBe('ok');
  });

  test('auth rejects missing token', async () => {
    const res = await new Promise((resolve, reject) => {
      const req = http.request({
        hostname: 'localhost',
        port,
        path: '/api/agents',
        method: 'GET',
      }, (r) => {
        let data = '';
        r.on('data', c => data += c);
        r.on('end', () => resolve({ status: r.statusCode }));
      });
      req.on('error', reject);
      req.end();
    });
    expect(res.status).toBe(401);
  });

  test('connect-info endpoint is public', async () => {
    const res = await new Promise((resolve, reject) => {
      http.get(`http://localhost:${port}/api/connect-info`, (r) => {
        let data = '';
        r.on('data', c => data += c);
        r.on('end', () => resolve({ status: r.statusCode, data: JSON.parse(data) }));
      }).on('error', reject);
    });
    expect(res.status).toBe(200);
    expect(res.data.url).toBeDefined();
    expect(res.data.token).toBeUndefined();
    expect(res.data.version).toBe('1.0');
  });
});
