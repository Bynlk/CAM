use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};
use std::time::{SystemTime, UNIX_EPOCH};
use uuid::Uuid;
use crate::error::CamError;

const HEARTBEAT_TIMEOUT_MS: i64 = 30000;

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_millis() as i64
}

fn parse_status(s: &str) -> AgentStatusEnum {
    match s {
        "IDLE" => AgentStatusEnum::Idle,
        "RUNNING" => AgentStatusEnum::Running,
        "RETRYING" => AgentStatusEnum::Retrying,
        "COMPLETED" => AgentStatusEnum::Completed,
        "ERROR" => AgentStatusEnum::Error,
        _ => AgentStatusEnum::Idle,
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "UPPERCASE")]
pub enum AgentStatusEnum {
    Idle,
    Running,
    Retrying,
    Completed,
    Error,
}

impl AgentStatusEnum {
    fn as_str(&self) -> &'static str {
        match self {
            Self::Idle => "IDLE",
            Self::Running => "RUNNING",
            Self::Retrying => "RETRYING",
            Self::Completed => "COMPLETED",
            Self::Error => "ERROR",
        }
    }

    fn allowed_transitions(&self) -> &[AgentStatusEnum] {
        match self {
            Self::Idle => &[Self::Running],
            Self::Running => &[Self::Retrying, Self::Completed, Self::Error],
            Self::Retrying => &[Self::Running, Self::Error],
            Self::Completed => &[Self::Idle],
            Self::Error => &[],
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentRow {
    pub id: String,
    pub name: String,
    pub status: String,
    pub project_path: Option<String>,
    pub last_heartbeat: i64,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LastMessage {
    pub content: Option<String>,
    pub tool_name: Option<String>,
    pub event_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentWithStats {
    pub id: String,
    pub name: String,
    pub status: AgentStatusEnum,
    pub project_path: Option<String>,
    pub last_heartbeat: i64,
    pub created_at: i64,
    pub updated_at: i64,
    pub last_message: Option<LastMessage>,
    pub message_count: i64,
    pub current_tool: Option<String>,
    pub running_since: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentListResult {
    pub agents: Vec<AgentWithStats>,
    pub total: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MessageRow {
    pub id: String,
    pub agent_id: String,
    pub event_type: String,
    pub content: Option<String>,
    pub tool_name: Option<String>,
    pub tool_input: Option<String>,
    pub tool_result: Option<String>,
    pub timestamp: i64,
    pub truncated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MessageListResult {
    pub messages: Vec<MessageRow>,
    pub has_more: bool,
}

fn read_agent_row(row: &rusqlite::Row) -> rusqlite::Result<AgentRow> {
    Ok(AgentRow {
        id: row.get(0)?,
        name: row.get(1)?,
        status: row.get(2)?,
        project_path: row.get(3)?,
        last_heartbeat: row.get(4)?,
        created_at: row.get(5)?,
        updated_at: row.get(6)?,
    })
}

fn enrich_agent(conn: &Connection, row: &AgentRow) -> AgentWithStats {
    // Single query with subqueries to avoid N+1 problem
    let result = conn.query_row(
        "SELECT
            a.id, a.name, a.status, a.project_path, a.last_heartbeat, a.created_at, a.updated_at,
            lm.content as last_msg_content,
            lm.tool_name as last_msg_tool_name,
            lm.event_type as last_msg_event_type,
            (SELECT COUNT(*) FROM messages WHERE agent_id = a.id) as message_count,
            (SELECT tool_name FROM messages WHERE agent_id = a.id AND event_type = 'tool_use' ORDER BY timestamp DESC LIMIT 1) as current_tool
        FROM agents a
        LEFT JOIN messages lm ON lm.id = (
            SELECT id FROM messages WHERE agent_id = a.id ORDER BY timestamp DESC LIMIT 1
        )
        WHERE a.id = ?1",
        params![row.id],
        |r| {
            let last_msg_content: Option<String> = r.get(7)?;
            let last_msg_tool_name: Option<String> = r.get(8)?;
            let last_msg_event_type: Option<String> = r.get(9)?;

            let last_message = last_msg_content.map(|c| {
                let truncated_content = if c.len() > 80 { c.chars().take(80).collect::<String>() } else { c };
                LastMessage {
                    content: Some(truncated_content),
                    tool_name: last_msg_tool_name,
                    event_type: last_msg_event_type.unwrap_or_default(),
                }
            });

            Ok(AgentWithStats {
                id: r.get(0)?,
                name: r.get(1)?,
                status: parse_status(&r.get::<_, String>(2)?),
                project_path: r.get(3)?,
                last_heartbeat: r.get(4)?,
                created_at: r.get(5)?,
                updated_at: r.get(6)?,
                last_message,
                message_count: r.get(10)?,
                current_tool: r.get(11)?,
                running_since: if parse_status(&r.get::<_, String>(2)?) == AgentStatusEnum::Running {
                    Some(r.get(6)?)
                } else {
                    None
                },
            })
        },
    );

    result.unwrap_or_else(|_| AgentWithStats {
        id: row.id.clone(),
        name: row.name.clone(),
        status: parse_status(&row.status),
        project_path: row.project_path.clone(),
        last_heartbeat: row.last_heartbeat,
        created_at: row.created_at,
        updated_at: row.updated_at,
        last_message: None,
        message_count: 0,
        current_tool: None,
        running_since: None,
    })
}

// ─── Public API ──────────────────────────────────────────────────

pub fn register_agent(
    conn: &Connection,
    id: &str,
    name: &str,
    project_path: Option<&str>,
) -> Result<AgentWithStats, CamError> {
    let now = now_ms();
    conn.execute(
        "INSERT INTO agents (id, name, status, project_path, last_heartbeat, created_at, updated_at)
         VALUES (?1, ?2, 'IDLE', ?3, ?4, ?5, ?6)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           project_path = excluded.project_path,
           last_heartbeat = excluded.last_heartbeat,
           updated_at = excluded.updated_at",
        params![id, name, project_path, now, now, now],
    )?;

    get_agent(conn, id).ok_or_else(|| CamError::NotFound("Failed to retrieve agent".into()))
}

/// Register detected Claude Code processes as agents.
/// Agent ID = "detected-{pid}", name = cwd dir name or "Claude Code (PID {pid})".
/// Skips agents that already exist (hook-registered agents take priority).
/// Returns newly created agents.
pub fn register_detected_agents(
    conn: &Connection,
    detected: &[super::detect::DetectedProcess],
) -> Vec<AgentWithStats> {
    let mut created = Vec::new();
    let active_pids: std::collections::HashSet<u32> =
        detected.iter().map(|p| p.pid).collect();

    for proc in detected {
        let agent_id = format!("detected-{}", proc.pid);

        // Check if agent already exists — refresh heartbeat to keep it alive
        if let Some(existing) = get_agent(conn, &agent_id) {
            if let Err(e) = heartbeat(conn, &agent_id) {
                tracing::warn!("Failed to update heartbeat for {}: {}", agent_id, e);
            }
            // If it was ERROR (stale), revive it to RUNNING
            if existing.status == AgentStatusEnum::Error {
                if let Err(e) = conn.execute(
                    "UPDATE agents SET status = 'RUNNING', updated_at = ?1 WHERE id = ?2",
                    params![now_ms(), agent_id],
                ) {
                    tracing::warn!("Failed to revive agent {}: {}", agent_id, e);
                }
                tracing::info!("Revived stale detected agent: {} (PID {})", existing.name, proc.pid);
            }
            continue;
        }

        // Filter invalid cwd paths (empty, Windows device paths like \\.\pipe\, etc.)
        let project_path = proc.cwd.as_deref().filter(|cwd| {
            !cwd.is_empty() && !cwd.starts_with("\\\\.\\") && !cwd.starts_with("\\\\?\\")
        });

        // Derive a human-readable name from valid cwd path
        let name = project_path
            .and_then(|cwd| {
                std::path::Path::new(cwd)
                    .file_name()
                    .map(|n| n.to_string_lossy().to_string())
            })
            .filter(|n| !n.is_empty() && n != "bin")
            .unwrap_or_else(|| format!("Claude Code (PID {})", proc.pid));

        match register_agent(conn, &agent_id, &name, project_path) {
            Ok(_) => {
                // Mark as RUNNING since we detected an active process
                let _ = update_status(conn, &agent_id, AgentStatusEnum::Running);
                if let Some(updated) = get_agent(conn, &agent_id) {
                    tracing::info!(
                        "Detected Claude Code: {} (PID: {}, cwd: {:?})",
                        name, proc.pid, proc.cwd
                    );
                    created.push(updated);
                }
            }
            Err(e) => {
                tracing::warn!("Failed to register detected process PID {}: {}", proc.pid, e);
            }
        }
    }

    // Clean up detected agents whose PIDs are no longer running
    cleanup_stale_detected(conn, &active_pids);

    created
}

/// Remove detected agents whose PIDs are no longer active.
fn cleanup_stale_detected(conn: &Connection, active_pids: &std::collections::HashSet<u32>) {
    let mut stmt = match conn.prepare("SELECT id FROM agents WHERE id LIKE 'detected-%'") {
        Ok(s) => s,
        Err(_) => return,
    };
    let stale_ids: Vec<String> = stmt
        .query_map([], |row| row.get(0))
        .map(|iter| iter.filter_map(|r| r.ok()).collect())
        .unwrap_or_default();

    for id in stale_ids {
        if let Some(pid_str) = id.strip_prefix("detected-") {
            if let Ok(pid) = pid_str.parse::<u32>() {
                if !active_pids.contains(&pid) {
                    let _ = conn.execute("DELETE FROM agents WHERE id = ?1", params![id]);
                    tracing::info!("Cleaned up stale detected agent: {} (PID no longer running)", id);
                }
            }
        }
    }
}

pub fn get_agent(conn: &Connection, id: &str) -> Option<AgentWithStats> {
    let row = conn
        .query_row(
            "SELECT id, name, status, project_path, last_heartbeat, created_at, updated_at
             FROM agents WHERE id = ?1",
            params![id],
            read_agent_row,
        )
        .ok()?;
    Some(enrich_agent(conn, &row))
}

pub fn get_agents(
    conn: &Connection,
    status: Option<&str>,
    limit: i64,
    offset: i64,
) -> Result<AgentListResult, CamError> {
    type SqlParams = Vec<Box<dyn rusqlite::types::ToSql>>;

    let (count_sql, count_params, list_sql, list_params): (&str, SqlParams, &str, SqlParams) =
        if let Some(s) = status {
            (
                "SELECT COUNT(*) FROM agents WHERE status = ?1",
                vec![Box::new(s.to_string())],
                "SELECT id, name, status, project_path, last_heartbeat, created_at, updated_at
                 FROM agents WHERE status = ?1 ORDER BY updated_at DESC LIMIT ?2 OFFSET ?3",
                vec![
                    Box::new(s.to_string()),
                    Box::new(limit),
                    Box::new(offset),
                ],
            )
        } else {
            (
                "SELECT COUNT(*) FROM agents",
                vec![],
                "SELECT id, name, status, project_path, last_heartbeat, created_at, updated_at
                 FROM agents ORDER BY updated_at DESC LIMIT ?1 OFFSET ?2",
                vec![Box::new(limit), Box::new(offset)],
            )
        };

    let total: i64 = conn
        .query_row(count_sql, rusqlite::params_from_iter(&count_params), |r| r.get(0))
        .unwrap_or(0);

    let mut stmt = conn.prepare(list_sql)?;
    let rows: Vec<AgentRow> = stmt
        .query_map(rusqlite::params_from_iter(&list_params), read_agent_row)?
        .filter_map(|r| r.ok())
        .collect();

    let agents = rows.iter().map(|r| enrich_agent(conn, r)).collect();

    Ok(AgentListResult { agents, total })
}

pub fn update_status(
    conn: &Connection,
    agent_id: &str,
    new_status: AgentStatusEnum,
) -> Result<AgentWithStats, CamError> {
    let row = conn
        .query_row(
            "SELECT id, name, status, project_path, last_heartbeat, created_at, updated_at
             FROM agents WHERE id = ?1",
            params![agent_id],
            read_agent_row,
        )
        .map_err(|_| CamError::NotFound(format!("Agent not found: {}", agent_id)))?;

    let current = parse_status(&row.status);
    let allowed = current.allowed_transitions();
    if !allowed.contains(&new_status) {
        return Err(CamError::InvalidInput(format!(
            "Invalid transition: {} -> {}",
            current.as_str(),
            new_status.as_str()
        )));
    }

    let now = now_ms();
    conn.execute(
        "UPDATE agents SET status = ?1, updated_at = ?2 WHERE id = ?3",
        params![new_status.as_str(), now, agent_id],
    )?;

    get_agent(conn, agent_id).ok_or_else(|| CamError::NotFound("Agent not found after update".into()))
}

pub fn heartbeat(conn: &Connection, agent_id: &str) -> Result<(), CamError> {
    let now = now_ms();
    conn.execute(
        "UPDATE agents SET last_heartbeat = ?1, updated_at = ?2 WHERE id = ?3",
        params![now, now, agent_id],
    )?;
    Ok(())
}

#[allow(clippy::too_many_arguments)]
pub fn add_message(
    conn: &Connection,
    agent_id: &str,
    event_type: &str,
    content: Option<&str>,
    tool_name: Option<&str>,
    tool_input: Option<&str>,
    tool_result: Option<&str>,
    truncated: bool,
) -> Result<MessageRow, CamError> {
    let id = Uuid::new_v4().to_string();
    let now = now_ms();
    conn.execute(
        "INSERT INTO messages (id, agent_id, event_type, content, tool_name, tool_input, tool_result, timestamp, truncated)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![id, agent_id, event_type, content, tool_name, tool_input, tool_result, now, truncated as i32],
    )?;

    Ok(MessageRow {
        id,
        agent_id: agent_id.to_string(),
        event_type: event_type.to_string(),
        content: content.map(|s| s.to_string()),
        tool_name: tool_name.map(|s| s.to_string()),
        tool_input: tool_input.map(|s| s.to_string()),
        tool_result: tool_result.map(|s| s.to_string()),
        timestamp: now,
        truncated,
    })
}

pub fn get_messages(
    conn: &Connection,
    agent_id: &str,
    before: Option<i64>,
    limit: i64,
) -> Result<MessageListResult, CamError> {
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
    let mut messages: Vec<MessageRow> = stmt
        .query_map(params_ref.as_slice(), |row| {
            let truncated_int: i32 = row.get(8)?;
            Ok(MessageRow {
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
        })?
        .filter_map(|r| r.ok())
        .collect();

    messages.reverse(); // DESC → ASC
    let has_more = messages.len() as i64 == limit;
    Ok(MessageListResult { messages, has_more })
}

pub fn check_heartbeats(conn: &Connection) -> i64 {
    let threshold = now_ms() - HEARTBEAT_TIMEOUT_MS;
    let mut stmt = match conn.prepare(
        "SELECT id FROM agents WHERE status IN ('RUNNING', 'RETRYING') AND last_heartbeat < ?1",
    ) {
        Ok(s) => s,
        Err(_) => return 0,
    };

    let stale_ids: Vec<String> = stmt
        .query_map(params![threshold], |row| row.get(0))
        .map(|iter| iter.filter_map(|r| r.ok()).collect())
        .unwrap_or_default();

    let count = stale_ids.len() as i64;
    let now = now_ms();
    for id in &stale_ids {
        let _ = conn.execute(
            "UPDATE agents SET status = 'ERROR', updated_at = ?1 WHERE id = ?2",
            params![now, id],
        );
    }
    count
}

pub fn cleanup_old_messages(conn: &Connection) -> i64 {
    let seven_days_ago = now_ms() - 7 * 24 * 60 * 60 * 1000;
    conn.execute("DELETE FROM messages WHERE timestamp < ?1", params![seven_days_ago])
        .unwrap_or(0) as i64
}

pub fn get_message_count(conn: &Connection, agent_id: &str) -> i64 {
    conn.query_row(
        "SELECT COUNT(*) FROM messages WHERE agent_id = ?1",
        params![agent_id],
        |r| r.get(0),
    )
    .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use super::super::test_helpers;

    // ── 状态机合法转换 ──

    #[test]
    fn test_register_agent_creates_with_idle_status() {
        let conn = test_helpers::setup_test_db();
        let agent = test_helpers::register_test_agent(&conn, "a1");
        assert_eq!(agent.status, AgentStatusEnum::Idle);
    }

    #[test]
    fn test_transition_idle_to_running() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        let agent = update_status(&conn, "a1", AgentStatusEnum::Running).unwrap();
        assert_eq!(agent.status, AgentStatusEnum::Running);
    }

    #[test]
    fn test_transition_running_to_completed() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        update_status(&conn, "a1", AgentStatusEnum::Running).unwrap();
        let agent = update_status(&conn, "a1", AgentStatusEnum::Completed).unwrap();
        assert_eq!(agent.status, AgentStatusEnum::Completed);
    }

    #[test]
    fn test_transition_running_to_error() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        update_status(&conn, "a1", AgentStatusEnum::Running).unwrap();
        let agent = update_status(&conn, "a1", AgentStatusEnum::Error).unwrap();
        assert_eq!(agent.status, AgentStatusEnum::Error);
    }

    #[test]
    fn test_transition_running_to_retrying() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        update_status(&conn, "a1", AgentStatusEnum::Running).unwrap();
        let agent = update_status(&conn, "a1", AgentStatusEnum::Retrying).unwrap();
        assert_eq!(agent.status, AgentStatusEnum::Retrying);
    }

    #[test]
    fn test_transition_retrying_to_running() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        update_status(&conn, "a1", AgentStatusEnum::Running).unwrap();
        update_status(&conn, "a1", AgentStatusEnum::Retrying).unwrap();
        let agent = update_status(&conn, "a1", AgentStatusEnum::Running).unwrap();
        assert_eq!(agent.status, AgentStatusEnum::Running);
    }

    #[test]
    fn test_transition_retrying_to_error() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        update_status(&conn, "a1", AgentStatusEnum::Running).unwrap();
        update_status(&conn, "a1", AgentStatusEnum::Retrying).unwrap();
        let agent = update_status(&conn, "a1", AgentStatusEnum::Error).unwrap();
        assert_eq!(agent.status, AgentStatusEnum::Error);
    }

    #[test]
    fn test_transition_completed_to_idle() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        update_status(&conn, "a1", AgentStatusEnum::Running).unwrap();
        update_status(&conn, "a1", AgentStatusEnum::Completed).unwrap();
        let agent = update_status(&conn, "a1", AgentStatusEnum::Idle).unwrap();
        assert_eq!(agent.status, AgentStatusEnum::Idle);
    }

    // ── 状态机非法转换 ──

    #[test]
    fn test_transition_error_stays_terminal() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        update_status(&conn, "a1", AgentStatusEnum::Running).unwrap();
        update_status(&conn, "a1", AgentStatusEnum::Error).unwrap();
        // Error 状态不允许任何转换
        assert!(update_status(&conn, "a1", AgentStatusEnum::Running).is_err());
        assert!(update_status(&conn, "a1", AgentStatusEnum::Idle).is_err());
    }

    #[test]
    fn test_transition_idle_cannot_go_to_completed() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        assert!(update_status(&conn, "a1", AgentStatusEnum::Completed).is_err());
    }

    #[test]
    fn test_transition_idle_cannot_go_to_error() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        assert!(update_status(&conn, "a1", AgentStatusEnum::Error).is_err());
    }

    // ── 心跳机制 ──

    #[test]
    fn test_heartbeat_updates_timestamp() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        heartbeat(&conn, "a1").unwrap();
        let agent = get_agent(&conn, "a1").unwrap();
        assert!(agent.last_heartbeat > 0);
    }

    #[test]
    fn test_check_heartbeats_marks_stale_as_error() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        // 手动将 last_heartbeat 设为 60 秒前
        let now = chrono::Utc::now().timestamp_millis();
        conn.execute(
            "UPDATE agents SET last_heartbeat = ?1, status = 'RUNNING' WHERE id = 'a2'",
            params![now - 60000],
        ).unwrap();
        // 需要先创建 a2
        test_helpers::register_test_agent(&conn, "a2");
        conn.execute(
            "UPDATE agents SET last_heartbeat = ?1, status = 'RUNNING' WHERE id = 'a2'",
            params![now - 60000],
        ).unwrap();
        let count = check_heartbeats(&conn);
        assert_eq!(count, 1);
        let agent = get_agent(&conn, "a2").unwrap();
        assert_eq!(agent.status, AgentStatusEnum::Error);
    }

    #[test]
    fn test_check_heartbeats_ignores_fresh_agents() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        update_status(&conn, "a1", AgentStatusEnum::Running).unwrap();
        heartbeat(&conn, "a1").unwrap();
        let count = check_heartbeats(&conn);
        assert_eq!(count, 0);
    }

    #[test]
    fn test_get_message_count_returns_correct_count() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        assert_eq!(get_message_count(&conn, "a1"), 0);
        add_message(&conn, "a1", "Stop", Some("hello"), None, None, None, false).unwrap();
        assert_eq!(get_message_count(&conn, "a1"), 1);
        add_message(&conn, "a1", "Stop", Some("world"), None, None, None, false).unwrap();
        assert_eq!(get_message_count(&conn, "a1"), 2);
    }

    // ── Agent CRUD ──

    #[test]
    fn test_register_agent_upsert() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        // 同 ID 重复注册应更新 name（upsert）
        let agent = register_agent(&conn, "a1", "Updated Name", Some("/new/path")).unwrap();
        assert_eq!(agent.name, "Updated Name");
        // 确认只有一个 agent
        let list = get_agents(&conn, None, 100, 0).unwrap();
        assert_eq!(list.agents.len(), 1);
    }

    #[test]
    fn test_get_agent_returns_with_stats() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");

        add_message(&conn, "a1", "tool_use", Some("reading file"), Some("Read"), Some("{\"path\":\"/tmp/test.rs\"}"), None, false).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(5));
        add_message(&conn, "a1", "tool_result", Some("file contents here"), Some("Read"), None, Some("result data"), false).unwrap();

        let agent = get_agent(&conn, "a1").unwrap();
        assert_eq!(agent.id, "a1");
        assert_eq!(agent.status, AgentStatusEnum::Idle);

        // enrichment fields
        assert_eq!(agent.message_count, 2);
        assert_eq!(agent.current_tool, Some("Read".to_string()));
        let last = agent.last_message.unwrap();
        assert_eq!(last.event_type, "tool_result");
        assert_eq!(last.tool_name, Some("Read".to_string()));
        assert!(last.content.is_some());
    }

    #[test]
    fn test_enrichment_running_since_when_running() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        update_status(&conn, "a1", AgentStatusEnum::Running).unwrap();

        let agent = get_agent(&conn, "a1").unwrap();
        assert!(agent.running_since.is_some());
        assert!(agent.running_since.unwrap() > 0);
    }

    #[test]
    fn test_enrichment_empty_messages() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");

        let agent = get_agent(&conn, "a1").unwrap();
        assert_eq!(agent.message_count, 0);
        assert!(agent.current_tool.is_none());
        assert!(agent.last_message.is_none());
    }

    #[test]
    fn test_get_agent_not_found_returns_none() {
        let conn = test_helpers::setup_test_db();
        let result = get_agent(&conn, "nonexistent");
        assert!(result.is_none());
    }

    #[test]
    fn test_get_agents_pagination() {
        let conn = test_helpers::setup_test_db();
        for i in 0..5 {
            test_helpers::register_test_agent(&conn, &format!("a{i}"));
        }
        let page1 = get_agents(&conn, None, 2, 0).unwrap();
        assert_eq!(page1.agents.len(), 2);
        assert_eq!(page1.total, 5);
        let page2 = get_agents(&conn, None, 3, 2).unwrap();
        assert_eq!(page2.agents.len(), 3);
    }

    #[test]
    fn test_get_agents_filter_by_status() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        test_helpers::register_test_agent(&conn, "a2");
        update_status(&conn, "a1", AgentStatusEnum::Running).unwrap();
        let running = get_agents(&conn, Some("RUNNING"), 100, 0).unwrap();
        assert_eq!(running.agents.len(), 1);
        assert_eq!(running.agents[0].id, "a1");
    }

    // ── Message CRUD ──

    #[test]
    fn test_add_message_stores_all_fields() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        let msg = add_message(&conn, "a1", "tool_use", Some("content"), Some("Read"), Some("{}"), None, false).unwrap();
        assert_eq!(msg.event_type, "tool_use");
        assert_eq!(msg.content, Some("content".to_string()));
        assert_eq!(msg.tool_name, Some("Read".to_string()));
    }

    #[test]
    fn test_get_messages_pagination() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        for i in 0..5 {
            add_message(&conn, "a1", "text_delta", Some(&format!("msg{i}")), None, None, None, false).unwrap();
        }
        let page = get_messages(&conn, "a1", None, 3).unwrap();
        assert_eq!(page.messages.len(), 3);
    }

    #[test]
    fn test_get_messages_order_by_timestamp_asc() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        add_message(&conn, "a1", "text_delta", Some("first"), None, None, None, false).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(5));
        add_message(&conn, "a1", "text_delta", Some("second"), None, None, None, false).unwrap();
        let msgs = get_messages(&conn, "a1", None, 10).unwrap();
        // 返回顺序是 ASC（最早的在前）
        assert_eq!(msgs.messages[0].content, Some("first".to_string()));
        assert_eq!(msgs.messages[1].content, Some("second".to_string()));
    }

    #[test]
    fn test_cleanup_old_messages() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        add_message(&conn, "a1", "text_delta", Some("old"), None, None, None, false).unwrap();
        // 手动将 timestamp 设为 8 天前
        let old_ts = chrono::Utc::now().timestamp_millis() - 8 * 86400 * 1000;
        conn.execute(
            "UPDATE messages SET timestamp = ?1 WHERE content = 'old'",
            rusqlite::params![old_ts],
        ).unwrap();
        add_message(&conn, "a1", "text_delta", Some("new"), None, None, None, false).unwrap();
        let cleaned = cleanup_old_messages(&conn);
        assert_eq!(cleaned, 1);
        let remaining = get_messages(&conn, "a1", None, 100).unwrap();
        assert_eq!(remaining.messages.len(), 1);
        assert_eq!(remaining.messages[0].content, Some("new".to_string()));
    }

    #[test]
    fn test_get_message_count_basic() {
        let conn = test_helpers::setup_test_db();
        test_helpers::register_test_agent(&conn, "a1");
        add_message(&conn, "a1", "text_delta", Some("a"), None, None, None, false).unwrap();
        add_message(&conn, "a1", "text_delta", Some("b"), None, None, None, false).unwrap();
        let count = get_message_count(&conn, "a1");
        assert_eq!(count, 2);
    }
}
