use std::path::PathBuf;
use rusqlite::Connection;
use crate::error::CamResult;

fn db_path() -> PathBuf {
    let mut path = dirs::home_dir().unwrap_or_else(|| PathBuf::from("."));
    path.push(".cam-desktop");
    std::fs::create_dir_all(&path).ok();
    path.push("cam.db");
    path
}

pub fn init_db() -> CamResult<Connection> {
    let path = db_path();
    let conn = Connection::open(&path)?;
    conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")?;
    init_schema(&conn)?;
    migrate_schema(&conn)?;
    Ok(conn)
}

fn init_schema(conn: &Connection) -> CamResult<()> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS agents (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'IDLE',
            project_path TEXT,
            last_heartbeat INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL DEFAULT 0,
            updated_at INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS messages (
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
    )?;
    Ok(())
}

fn migrate_schema(conn: &Connection) -> CamResult<()> {
    let table_sql: String = conn.query_row(
        "SELECT sql FROM sqlite_master WHERE type='table' AND name='messages'",
        [],
        |row| row.get(0),
    ).unwrap_or_default();

    if table_sql.contains("ON DELETE CASCADE") {
        return Ok(());
    }

    tracing::info!("Migrating messages table to add ON DELETE CASCADE");

    conn.execute_batch(
        "ALTER TABLE messages RENAME TO messages_old;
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
         INSERT INTO messages SELECT * FROM messages_old;
         DROP TABLE messages_old;
         CREATE INDEX IF NOT EXISTS idx_messages_agent_id ON messages(agent_id);
         CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON messages(timestamp);
         CREATE INDEX IF NOT EXISTS idx_messages_event_type ON messages(event_type);
         CREATE INDEX IF NOT EXISTS idx_messages_agent_event ON messages(agent_id, event_type);"
    )?;

    tracing::info!("Migration complete");
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn setup_db() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();
        init_schema(&conn).unwrap();
        conn
    }

    #[test]
    fn test_init_db_in_memory() {
        let conn = Connection::open_in_memory().unwrap();
        init_schema(&conn).unwrap();
        let count: i32 = conn.query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='agents'",
            [],
            |row| row.get(0),
        ).unwrap();
        assert_eq!(count, 1);
    }

    #[test]
    fn test_foreign_keys_enabled() {
        let conn = setup_db();
        let fk: i32 = conn.query_row("PRAGMA foreign_keys", [], |row| row.get(0)).unwrap();
        assert_eq!(fk, 1);
    }

    #[test]
    fn test_cascade_delete() {
        let conn = setup_db();

        conn.execute(
            "INSERT INTO agents (id, name, status, project_path, last_heartbeat, created_at, updated_at)
             VALUES ('agent-1', 'test', 'IDLE', '/tmp', 0, 0, 0)",
            [],
        ).unwrap();

        conn.execute(
            "INSERT INTO messages (id, agent_id, event_type, content, timestamp)
             VALUES ('msg-1', 'agent-1', 'Stop', 'hello', 0)",
            [],
        ).unwrap();

        let count: i32 = conn.query_row(
            "SELECT COUNT(*) FROM messages WHERE agent_id = 'agent-1'",
            [],
            |row| row.get(0),
        ).unwrap();
        assert_eq!(count, 1);

        conn.execute("DELETE FROM agents WHERE id = 'agent-1'", []).unwrap();

        let count: i32 = conn.query_row(
            "SELECT COUNT(*) FROM messages WHERE agent_id = 'agent-1'",
            [],
            |row| row.get(0),
        ).unwrap();
        assert_eq!(count, 0);
    }

    #[test]
    fn test_migrate_schema_adds_cascade() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();

        // Create old schema without CASCADE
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
                FOREIGN KEY (agent_id) REFERENCES agents(id)
            );"
        ).unwrap();

        conn.execute(
            "INSERT INTO agents (id, name, status, project_path, last_heartbeat, created_at, updated_at)
             VALUES ('a1', 'test', 'IDLE', '/tmp', 0, 0, 0)",
            [],
        ).unwrap();
        conn.execute(
            "INSERT INTO messages (id, agent_id, event_type, content, timestamp)
             VALUES ('m1', 'a1', 'Stop', 'data', 0)",
            [],
        ).unwrap();

        migrate_schema(&conn).unwrap();

        // Verify data survived migration
        let content: String = conn.query_row(
            "SELECT content FROM messages WHERE id = 'm1'",
            [],
            |row| row.get(0),
        ).unwrap();
        assert_eq!(content, "data");

        // Verify CASCADE now works
        conn.execute("DELETE FROM agents WHERE id = 'a1'", []).unwrap();
        let count: i32 = conn.query_row(
            "SELECT COUNT(*) FROM messages WHERE agent_id = 'a1'",
            [],
            |row| row.get(0),
        ).unwrap();
        assert_eq!(count, 0);
    }

    #[test]
    fn test_migrate_schema_preserves_indexes() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();

        // Create old schema without CASCADE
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
                FOREIGN KEY (agent_id) REFERENCES agents(id)
            );"
        ).unwrap();

        // Run migration (which should recreate indexes)
        migrate_schema(&conn).unwrap();

        // Verify all 4 explicit indexes exist after migration
        for idx_name in &[
            "idx_messages_agent_id",
            "idx_messages_timestamp",
            "idx_messages_event_type",
            "idx_messages_agent_event",
        ] {
            let count: i32 = conn.query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type='index' AND name=?",
                rusqlite::params![idx_name],
                |row| row.get(0),
            ).unwrap();
            assert_eq!(count, 1, "Index {idx_name} should exist after migration");
        }
    }

    #[test]
    fn test_migrate_schema_noop_when_already_cascaded() {
        let conn = setup_db();
        // init_schema already has CASCADE, migrate should be a no-op
        migrate_schema(&conn).unwrap();
        // Verify table still works
        conn.execute(
            "INSERT INTO agents (id, name, status, project_path, last_heartbeat, created_at, updated_at)
             VALUES ('a2', 'test', 'IDLE', '/tmp', 0, 0, 0)",
            [],
        ).unwrap();
        conn.execute(
            "INSERT INTO messages (id, agent_id, event_type, content, timestamp)
             VALUES ('m2', 'a2', 'Stop', 'ok', 0)",
            [],
        ).unwrap();
        conn.execute("DELETE FROM agents WHERE id = 'a2'", []).unwrap();
        let count: i32 = conn.query_row(
            "SELECT COUNT(*) FROM messages WHERE agent_id = 'a2'",
            [],
            |row| row.get(0),
        ).unwrap();
        assert_eq!(count, 0);
    }
}
