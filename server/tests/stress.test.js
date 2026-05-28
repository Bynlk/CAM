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
        try { resolve({ status: res.statusCode, data: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, data }); }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

describe('Stress Test', () => {
  test('5 concurrent agents registering and sending events', async () => {
    const agentCount = 5;
    const eventsPerAgent = 10;

    // Register all agents concurrently
    const registrations = [];
    for (let i = 0; i < agentCount; i++) {
      registrations.push(
        makeRequest('POST', '/api/agents/register', {
          id: `stress-${i}`,
          name: `Stress Agent ${i}`,
          projectPath: `/project/${i}`,
        })
      );
    }
    const regResults = await Promise.all(registrations);
    regResults.forEach(r => expect(r.status).toBe(201));

    // Send events for each agent concurrently
    const events = [];
    for (let i = 0; i < agentCount; i++) {
      for (let j = 0; j < eventsPerAgent; j++) {
        events.push(
          makeRequest('POST', '/api/hook', {
            agentId: `stress-${i}`,
            event: j === eventsPerAgent - 1 ? 'Stop' : 'PreToolUse',
            data: {
              tool: 'bash',
              input: { command: `echo "Event ${j}"` },
              message: j === eventsPerAgent - 1 ? 'Done' : undefined,
            },
          })
        );
      }
    }
    const eventResults = await Promise.all(events);
    eventResults.forEach(r => expect(r.status).toBe(201));

    // Verify all messages stored correctly
    for (let i = 0; i < agentCount; i++) {
      const res = await makeRequest('GET', `/api/agents/stress-${i}/messages`);
      expect(res.status).toBe(200);
      expect(res.data.messages.length).toBe(eventsPerAgent);
    }

    // Verify final statuses
    for (let i = 0; i < agentCount; i++) {
      const res = await makeRequest('GET', `/api/agents/stress-${i}`);
      expect(res.status).toBe(200);
      expect(res.data.status).toBe('COMPLETED');
    }
  }, 30000);

  test('message ordering under concurrent writes', async () => {
    await makeRequest('POST', '/api/agents/register', {
      id: 'order-test',
      name: 'Order Test',
      projectPath: '/test',
    });

    // Send 20 messages rapidly
    const promises = [];
    for (let i = 0; i < 20; i++) {
      promises.push(
        makeRequest('POST', '/api/hook', {
          agentId: 'order-test',
          event: 'PreToolUse',
          data: { tool: 'bash', input: { command: `echo ${i}` } },
        })
      );
    }
    await Promise.all(promises);

    const res = await makeRequest('GET', '/api/agents/order-test/messages');
    expect(res.status).toBe(200);
    expect(res.data.messages.length).toBe(20);

    // Verify timestamps are monotonically increasing
    const timestamps = res.data.messages.map(m => m.timestamp);
    for (let i = 1; i < timestamps.length; i++) {
      expect(timestamps[i]).toBeGreaterThanOrEqual(timestamps[i - 1]);
    }
  }, 15000);

  test('large message truncation', async () => {
    await makeRequest('POST', '/api/agents/register', {
      id: 'large-msg',
      name: 'Large Message',
      projectPath: '/test',
    });

    const largeContent = 'x'.repeat(100 * 1024); // 100KB
    const res = await makeRequest('POST', '/api/hook', {
      agentId: 'large-msg',
      event: 'PreToolUse',
      data: { tool: 'bash', input: { command: largeContent } },
    });
    expect(res.status).toBe(201);
    expect(res.data.truncated).toBe(true);

    const msgRes = await makeRequest('GET', '/api/agents/large-msg/messages');
    expect(msgRes.data.messages[0].truncated).toBe(true);
  }, 10000);
});
