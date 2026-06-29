//! Shared test utilities for server module tests.

use std::sync::{Arc, Mutex};
use rusqlite::Connection;
use super::ServerState;

/// Create an in-memory database with full schema.
pub fn setup_test_db() -> Connection {
    let conn = Connection::open_in_memory().unwrap();
    conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();
    conn.execute_batch(
        "CREATE TABLE agents (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'IDLE',
            project_path TEXT,
            last_heartbeat INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL DEFAULT 0,
            updated_at INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE messages (
            id TEXT PRIMARY KEY,
            agent_id TEXT NOT NULL,
            event_type TEXT NOT NULL,
            content TEXT,
            tool_name TEXT,
            tool_input TEXT,
            tool_result TEXT,
            timestamp INTEGER NOT NULL DEFAULT 0,
            truncated INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_messages_agent_id ON messages(agent_id);
        CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON messages(timestamp);
        CREATE INDEX IF NOT EXISTS idx_messages_event_type ON messages(event_type);
        CREATE INDEX IF NOT EXISTS idx_messages_agent_event ON messages(agent_id, event_type);"
    ).unwrap();
    conn
}

/// Create a ServerState with an in-memory database for integration tests.
pub fn setup_test_state() -> ServerState {
    let conn = setup_test_db();
    let db = Arc::new(Mutex::new(Some(conn)));
    ServerState::new(db, "test-token".to_string(), 3900)
}

/// Register a test agent and return it.
pub fn register_test_agent(conn: &Connection, id: &str) -> super::agent::AgentWithStats {
    super::agent::register_agent(conn, id, &format!("Test Agent {id}"), Some("/tmp/test")).unwrap()
}
