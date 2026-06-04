const Database = require('better-sqlite3');
const path = require('path');

function getDbPath() {
  return process.env.CAM_DB_PATH || path.join(__dirname, '../../data/cam.db');
}

let db;

function getDb() {
  if (!db) {
    const dbPath = getDbPath();
    db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema();
  }
  return db;
}

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'IDLE',
      project_path TEXT,
      last_heartbeat INTEGER NOT NULL DEFAULT (strftime('%s','now') * 1000),
      created_at INTEGER NOT NULL DEFAULT (strftime('%s','now') * 1000),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now') * 1000)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      agent_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      content TEXT,
      tool_name TEXT,
      tool_input TEXT,
      tool_result TEXT,
      timestamp INTEGER NOT NULL DEFAULT (strftime('%s','now') * 1000),
      truncated INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_messages_agent_id ON messages(agent_id);
    CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON messages(timestamp);
    CREATE INDEX IF NOT EXISTS idx_messages_agent_timestamp ON messages(agent_id, timestamp);
    CREATE INDEX IF NOT EXISTS idx_agents_status ON agents(status);

    CREATE TABLE IF NOT EXISTS devices (
      token TEXT PRIMARY KEY,
      platform TEXT NOT NULL DEFAULT 'android',
      registered_at INTEGER NOT NULL DEFAULT (strftime('%s','now') * 1000)
    );
  `);
}

function closeDb() {
  if (db) {
    db.close();
    db = null;
  }
}

function resetDb() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('resetDb disabled in production');
  }
  if (db) {
    db.exec('DELETE FROM messages; DELETE FROM devices; DELETE FROM agents;');
  }
}

module.exports = { getDb, closeDb, resetDb };
