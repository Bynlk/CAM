use std::path::PathBuf;
use rusqlite::{Connection, params};
use crate::models::{Agent, AgentStatus, Message};
use crate::error::CamResult;

#[allow(dead_code)]
fn db_path() -> PathBuf {
    let mut path = dirs::home_dir().unwrap_or_else(|| PathBuf::from("."));
    path.push(".cam-desktop");
    std::fs::create_dir_all(&path).ok();
    path.push("cam.db");
    path
}

#[allow(dead_code)]
pub fn init_db() -> CamResult<Connection> {
    let path = db_path();
    let conn = Connection::open(&path)?;
    conn.execute_batch("PRAGMA journal_mode=WAL;")?;
    init_schema(&conn)?;
    Ok(conn)
}

#[allow(dead_code)]
pub fn init_schema(conn: &Connection) -> CamResult<()> {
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
            FOREIGN KEY (agent_id) REFERENCES agents(id)
        );
        CREATE INDEX IF NOT EXISTS idx_messages_agent_id ON messages(agent_id);
        CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON messages(timestamp);"
    )?;
    Ok(())
}

#[allow(dead_code)]
pub fn upsert_agent(conn: &Connection, agent: &Agent) -> CamResult<()> {
    conn.execute(
        "INSERT OR REPLACE INTO agents (id, name, status, project_path, last_heartbeat, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            agent.id,
            agent.name,
            serde_json::to_string(&agent.status).unwrap_or_default().trim_matches('"'),
            agent.project_path,
            agent.last_heartbeat,
            agent.created_at,
            agent.updated_at,
        ],
    )?;
    Ok(())
}

#[allow(dead_code)]
pub fn get_agents(conn: &Connection) -> CamResult<Vec<Agent>> {
    let mut stmt = conn.prepare(
        "SELECT id, name, status, project_path, last_heartbeat, created_at, updated_at
         FROM agents ORDER BY updated_at DESC"
    )?;
    let agents = stmt.query_map([], |row| {
        let status_str: String = row.get(2)?;
        let status = match status_str.as_str() {
            "IDLE" => AgentStatus::Idle,
            "RUNNING" => AgentStatus::Running,
            "RETRYING" => AgentStatus::Retrying,
            "COMPLETED" => AgentStatus::Completed,
            "ERROR" => AgentStatus::Error,
            _ => AgentStatus::Idle,
        };
        Ok(Agent {
            id: row.get(0)?,
            name: row.get(1)?,
            status,
            project_path: row.get(3)?,
            last_heartbeat: row.get(4)?,
            created_at: row.get(5)?,
            updated_at: row.get(6)?,
            last_message: None,
            message_count: None,
            current_tool: None,
            running_since: None,
        })
    })?.collect::<Result<Vec<_>, _>>()?;
    Ok(agents)
}

#[allow(dead_code)]
pub fn insert_message(conn: &Connection, msg: &Message) -> CamResult<()> {
    conn.execute(
        "INSERT OR IGNORE INTO messages (id, agent_id, event_type, content, tool_name, tool_input, tool_result, timestamp, truncated)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            msg.id,
            msg.agent_id,
            msg.event_type,
            msg.content,
            msg.tool_name,
            msg.tool_input,
            msg.tool_result,
            msg.timestamp,
            msg.truncated as i32,
        ],
    )?;
    Ok(())
}

#[allow(dead_code)]
pub fn get_messages(conn: &Connection, agent_id: &str, before: Option<i64>, limit: i64) -> CamResult<Vec<Message>> {
    let (sql, query_params): (String, Vec<Box<dyn rusqlite::types::ToSql>>) = if let Some(b) = before {
        (
            "SELECT id, agent_id, event_type, content, tool_name, tool_input, tool_result, timestamp, truncated
             FROM messages WHERE agent_id = ?1 AND timestamp < ?2
             ORDER BY timestamp DESC LIMIT ?3".to_string(),
            vec![Box::new(agent_id.to_string()), Box::new(b), Box::new(limit)],
        )
    } else {
        (
            "SELECT id, agent_id, event_type, content, tool_name, tool_input, tool_result, timestamp, truncated
             FROM messages WHERE agent_id = ?1
             ORDER BY timestamp DESC LIMIT ?2".to_string(),
            vec![Box::new(agent_id.to_string()), Box::new(limit)],
        )
    };

    let mut stmt = conn.prepare(&sql)?;
    let params_ref: Vec<&dyn rusqlite::types::ToSql> = query_params.iter().map(|p| p.as_ref()).collect();
    let messages = stmt.query_map(params_ref.as_slice(), |row| {
        let truncated_int: i32 = row.get(8)?;
        Ok(Message {
            id: row.get(0)?,
            agent_id: row.get(1)?,
            event_type: row.get(2)?,
            content: row.get(3)?,
            tool_name: row.get(4)?,
            tool_input: row.get(5)?,
            tool_result: row.get(6)?,
            timestamp: row.get(7)?,
            truncated: truncated_int != 0,
        })
    })?.collect::<Result<Vec<_>, _>>()?;

    let mut messages = messages;
    messages.reverse(); // DESC → ASC
    Ok(messages)
}

#[allow(dead_code)]
pub fn get_message_count(conn: &Connection, agent_id: &str) -> CamResult<i64> {
    let count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM messages WHERE agent_id = ?1",
        params![agent_id],
        |row| row.get(0),
    )?;
    Ok(count)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_db() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        init_schema(&conn).unwrap();
        conn
    }

    fn make_agent(id: &str) -> Agent {
        Agent {
            id: id.into(),
            name: "Test".into(),
            status: AgentStatus::Idle,
            project_path: None,
            last_heartbeat: 1000,
            created_at: 1000,
            updated_at: 1000,
            last_message: None,
            message_count: None,
            current_tool: None,
            running_since: None,
        }
    }

    #[test]
    fn test_upsert_and_get_agent() {
        let conn = test_db();
        let agent = make_agent("a1");
        upsert_agent(&conn, &agent).unwrap();
        let agents = get_agents(&conn).unwrap();
        assert_eq!(agents.len(), 1);
        assert_eq!(agents[0].id, "a1");
    }

    #[test]
    fn test_insert_and_get_messages() {
        let conn = test_db();
        let agent = make_agent("a1");
        upsert_agent(&conn, &agent).unwrap();

        let msg = Message {
            id: "m1".into(),
            agent_id: "a1".into(),
            event_type: "text_delta".into(),
            content: Some("hello".into()),
            tool_name: None,
            tool_input: None,
            tool_result: None,
            timestamp: 1000,
            truncated: false,
        };
        insert_message(&conn, &msg).unwrap();

        let messages = get_messages(&conn, "a1", None, 50).unwrap();
        assert_eq!(messages.len(), 1);
        assert_eq!(messages[0].content, Some("hello".into()));
    }
}
