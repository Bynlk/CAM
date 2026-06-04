const { getDb } = require('./db/schema');

let admin = null;
let initialized = false;

function initFcm() {
  if (initialized) return;
  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  if (!serviceAccountPath) {
    console.warn('FIREBASE_SERVICE_ACCOUNT_PATH not set, FCM disabled');
    return;
  }
  try {
    admin = require('firebase-admin');
    const serviceAccount = require(serviceAccountPath);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
    initialized = true;
    console.log('Firebase Admin initialized');
  } catch (err) {
    console.error('Failed to initialize Firebase:', err.message);
  }
}

function registerDevice(token, platform = 'android') {
  const db = getDb();
  db.prepare(
    'INSERT INTO devices (token, platform, registered_at) VALUES (?, ?, ?) ON CONFLICT(token) DO UPDATE SET platform = excluded.platform'
  ).run(token, platform, Date.now());
}

async function sendPush(title, body, agentId) {
  if (!initialized) return;
  const db = getDb();
  const devices = db.prepare('SELECT token FROM devices').all();
  if (devices.length === 0) return;

  const message = {
    notification: { title, body },
    data: { agentId: agentId || '' },
    tokens: devices.map(d => d.token),
  };

  try {
    const response = await admin.messaging().sendEachForMulticast(message);
    console.log(`FCM sent: ${response.successCount} success, ${response.failureCount} failure`);
    // Remove invalid tokens
    response.responses.forEach((resp, idx) => {
      if (!resp.success && resp.error?.code === 'messaging/invalid-registration-token') {
        db.prepare('DELETE FROM devices WHERE token = ?').run(devices[idx].token);
      }
    });
  } catch (err) {
    console.error('FCM send error:', err.message);
  }
}

module.exports = { initFcm, registerDevice, sendPush };
