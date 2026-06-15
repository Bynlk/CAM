use serde_json::Value;

use super::ServerState;
use super::agent;
use super::utils::truncate;
use crate::error::CamError;

fn event_type_for(event: &str) -> &str {
    match event {
        "PreToolUse" => "tool_use",
        "PostToolUse" => "tool_result",
        "Stop" | "SubagentStop" => "complete",
        "Notification" => "error",
        _ => event,
    }
}

fn status_for(event: &str) -> Option<&str> {
    match event {
        "PreToolUse" | "PostToolUse" => Some("RUNNING"),
        "Stop" | "SubagentStop" => Some("COMPLETED"),
        "Notification" => Some("ERROR"),
        _ => None,
    }
}

pub fn parse_hook_event(
    state: &ServerState,
    agent_id: &str,
    event: &str,
    data: &Value,
) -> Result<serde_json::Value, CamError> {
    // Map event type
    let internal_type = event_type_for(event);

    // Extract content based on event type
    let mut content: Option<String> = None;
    let mut tool_name: Option<String> = None;
    let mut tool_input: Option<String> = None;
    let mut tool_result: Option<String> = None;
    let mut truncated = false;

    match event {
        "PreToolUse" => {
            let dtype = data.get("type").and_then(|v| v.as_str());
            match dtype {
                Some("text_delta") | Some("text") => {
                    content = data
                        .get("content")
                        .or_else(|| data.get("text"))
                        .and_then(|v| v.as_str())
                        .map(|s| s.to_string());
                }
                Some("thinking_start") => {
                    content = Some("[Thinking...]".to_string());
                }
                Some("thinking_end") => {
                    content = Some("[Thinking complete]".to_string());
                }
                _ => {
                    tool_name = data
                        .get("tool_name")
                        .or_else(|| data.get("tool"))
                        .and_then(|v| v.as_str())
                        .map(|s| s.to_string());
                    let input_val = data
                        .get("input")
                        .or_else(|| data.get("tool_input"))
                        .cloned()
                        .unwrap_or(Value::Object(serde_json::Map::new()));
                    let input_str = serde_json::to_string(&input_val).unwrap_or_default();
                    let (text, was_truncated) = truncate(&input_str);
                    tool_input = Some(text);
                    truncated = was_truncated;
                }
            }
        }
        "PostToolUse" => {
            let dtype = data.get("type").and_then(|v| v.as_str());
            if dtype == Some("thinking_end") {
                content = Some("[Thinking complete]".to_string());
            } else {
                tool_name = data
                    .get("tool_name")
                    .or_else(|| data.get("tool"))
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string());
                let result_val = data
                    .get("result")
                    .or_else(|| data.get("output"))
                    .cloned()
                    .unwrap_or(Value::Object(serde_json::Map::new()));
                let result_str = serde_json::to_string(&result_val).unwrap_or_default();
                let (text, was_truncated) = truncate(&result_str);
                tool_result = Some(text);
                truncated = was_truncated;
            }
        }
        "Stop" | "SubagentStop" => {
            content = data
                .get("message")
                .or_else(|| data.get("summary"))
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .or_else(|| Some("Agent completed".to_string()));
        }
        "Notification" => {
            content = data
                .get("content")
                .or_else(|| data.get("message"))
                .or_else(|| data.get("error"))
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .or_else(|| Some("Unknown error".to_string()));
        }
        _ => {
            content = data
                .get("content")
                .or_else(|| data.get("message"))
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .or_else(|| Some(serde_json::to_string(data).unwrap_or_default()));
        }
    }

    // All DB operations scoped together — lock released before SSE broadcast
    let (msg, updated_agent) = {
        let db = state.db.lock().map_err(|e| CamError::Other(e.to_string()))?;
        let conn = db.as_ref().ok_or_else(|| CamError::Other("Database not initialized".into()))?;

        // Ensure agent exists
        let _agent = agent::get_agent(conn, agent_id)
            .ok_or_else(|| CamError::NotFound(format!("Agent not found: {}", agent_id)))?;

        // Update heartbeat
        let _ = agent::heartbeat(conn, agent_id);

        // Update agent status
        if let Some(new_status_str) = status_for(event) {
            let new_status = match new_status_str {
                "RUNNING" => agent::AgentStatusEnum::Running,
                "COMPLETED" => agent::AgentStatusEnum::Completed,
                "ERROR" => agent::AgentStatusEnum::Error,
                _ => agent::AgentStatusEnum::Running,
            };
            if let Err(e) = agent::update_status(conn, agent_id, new_status.clone()) {
                if new_status == agent::AgentStatusEnum::Running {
                    if let Err(reset_err) = agent::update_status(conn, agent_id, agent::AgentStatusEnum::Idle) {
                        tracing::warn!("Failed to reset agent {} to IDLE: {}", agent_id, reset_err);
                    } else if let Err(retry_err) = agent::update_status(conn, agent_id, new_status) {
                        tracing::warn!("Failed to transition agent {} to RUNNING after reset: {}", agent_id, retry_err);
                    }
                } else {
                    tracing::warn!("Status transition failed for agent {}: {}", agent_id, e);
                }
            }
        }

        // Store message
        let msg = agent::add_message(
            conn,
            agent_id,
            internal_type,
            content.as_deref(),
            tool_name.as_deref(),
            tool_input.as_deref(),
            tool_result.as_deref(),
            truncated,
        )?;

        // Read updated agent for broadcast
        let updated_agent = agent::get_agent(conn, agent_id);

        (msg, updated_agent)
    };
    // Mutex released here — SSE broadcasts no longer block DB access

    // Broadcast message to SSE clients
    let _ = state.broadcaster.send(super::SseEvent {
        event: "message".to_string(),
        data: serde_json::json!({
            "agentId": agent_id,
            "type": internal_type,
            "content": content,
            "toolName": tool_name,
            "toolInput": tool_input,
            "toolResult": tool_result,
            "timestamp": msg.timestamp,
            "truncated": truncated,
        }),
        agent_id: Some(agent_id.to_string()),
    });

    // Broadcast agent update (full agent data for frontend)
    if let Some(a) = updated_agent {
        let _ = state.broadcaster.send(super::SseEvent {
            event: "agent_update".to_string(),
            data: serde_json::json!({
                "id": agent_id,
                "agentId": agent_id,
                "status": a.status,
                "name": a.name,
                "projectPath": a.project_path,
                "lastHeartbeat": a.last_heartbeat,
                "createdAt": a.created_at,
                "updatedAt": a.updated_at,
                "currentTool": a.current_tool,
                "messageCount": a.message_count,
                "runningSince": a.running_since,
                "lastMessage": a.last_message,
            }),
            agent_id: None, // broadcast to all
        });
    }

    Ok(serde_json::to_value(&msg).unwrap_or_default())
}

#[cfg(test)]
mod tests {
    use super::*;
    use super::super::test_helpers;
    use serde_json::json;

    fn setup_with_agent() -> ServerState {
        let state = test_helpers::setup_test_state();
        {
            let db = state.db.lock().unwrap();
            let conn = db.as_ref().unwrap();
            test_helpers::register_test_agent(conn, "agent-1");
        }
        state
    }

    // ── Event type mapping ──

    #[test]
    fn test_pretooluse_creates_tool_use_message() {
        let state = setup_with_agent();
        let data = json!({"tool_name": "Read", "tool_input": {"file_path": "/tmp/test.rs"}});
        let msg = parse_hook_event(&state, "agent-1", "PreToolUse", &data).unwrap();
        assert_eq!(msg["eventType"], "tool_use");
    }

    #[test]
    fn test_posttooluse_creates_tool_result_message() {
        let state = setup_with_agent();
        let data = json!({"tool_name": "Read", "result": "file contents here"});
        let msg = parse_hook_event(&state, "agent-1", "PostToolUse", &data).unwrap();
        assert_eq!(msg["eventType"], "tool_result");
    }

    #[test]
    fn test_stop_creates_complete_message() {
        let state = setup_with_agent();
        let data = json!({});
        let msg = parse_hook_event(&state, "agent-1", "Stop", &data).unwrap();
        assert_eq!(msg["eventType"], "complete");
    }

    #[test]
    fn test_subagentstop_creates_complete_message() {
        let state = setup_with_agent();
        let data = json!({});
        let msg = parse_hook_event(&state, "agent-1", "SubagentStop", &data).unwrap();
        assert_eq!(msg["eventType"], "complete");
    }

    #[test]
    fn test_notification_creates_error_message() {
        let state = setup_with_agent();
        let data = json!({"content": "Something went wrong"});
        let msg = parse_hook_event(&state, "agent-1", "Notification", &data).unwrap();
        assert_eq!(msg["eventType"], "error");
    }

    // ── Content extraction ──

    #[test]
    fn test_pretooluse_extracts_tool_name() {
        let state = setup_with_agent();
        let data = json!({"tool_name": "Bash", "tool_input": {"command": "ls"}});
        let msg = parse_hook_event(&state, "agent-1", "PreToolUse", &data).unwrap();
        assert_eq!(msg["toolName"], "Bash");
    }

    #[test]
    fn test_pretooluse_extracts_tool_input() {
        let state = setup_with_agent();
        let data = json!({"tool_name": "Bash", "tool_input": {"command": "echo hello"}});
        let msg = parse_hook_event(&state, "agent-1", "PreToolUse", &data).unwrap();
        assert!(msg["toolInput"].as_str().unwrap().contains("echo hello"));
    }

    #[test]
    fn test_posttooluse_extracts_tool_result() {
        let state = setup_with_agent();
        let data = json!({"tool_name": "Bash", "result": "hello\n"});
        let msg = parse_hook_event(&state, "agent-1", "PostToolUse", &data).unwrap();
        assert!(msg["toolResult"].as_str().unwrap().contains("hello"));
    }

    // ── Status transitions ──

    #[test]
    fn test_pretooluse_sets_running_status() {
        let state = setup_with_agent();
        let data = json!({"tool_name": "Read", "tool_input": {}});
        parse_hook_event(&state, "agent-1", "PreToolUse", &data).unwrap();
        let db = state.db.lock().unwrap();
        let conn = db.as_ref().unwrap();
        let agent = agent::get_agent(conn, "agent-1").unwrap();
        assert_eq!(agent.status, agent::AgentStatusEnum::Running);
    }

    #[test]
    fn test_stop_sets_completed_status() {
        let state = setup_with_agent();
        {
            let db = state.db.lock().unwrap();
            let conn = db.as_ref().unwrap();
            agent::update_status(conn, "agent-1", agent::AgentStatusEnum::Running).unwrap();
        }
        let data = json!({});
        parse_hook_event(&state, "agent-1", "Stop", &data).unwrap();
        let db = state.db.lock().unwrap();
        let conn = db.as_ref().unwrap();
        let agent = agent::get_agent(conn, "agent-1").unwrap();
        assert_eq!(agent.status, agent::AgentStatusEnum::Completed);
    }

    // ── Error cases ──

    #[test]
    fn test_unknown_event_type_still_succeeds() {
        let state = setup_with_agent();
        let data = json!({"content": "custom event"});
        let result = parse_hook_event(&state, "agent-1", "CustomEvent", &data);
        assert!(result.is_ok());
    }

    #[test]
    fn test_nonexistent_agent_returns_not_found() {
        let state = test_helpers::setup_test_state();
        let data = json!({});
        let result = parse_hook_event(&state, "ghost-agent", "PreToolUse", &data);
        assert!(result.is_err());
    }
}
