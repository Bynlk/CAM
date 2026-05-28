use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "UPPERCASE")]
pub enum AgentStatus {
    Idle,
    Running,
    Retrying,
    Completed,
    Error,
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
pub struct Agent {
    pub id: String,
    pub name: String,
    pub status: AgentStatus,
    pub project_path: Option<String>,
    pub last_heartbeat: i64,
    pub created_at: i64,
    pub updated_at: i64,
    #[serde(default)]
    pub last_message: Option<LastMessage>,
    #[serde(default)]
    pub message_count: Option<i32>,
    #[serde(default)]
    pub current_tool: Option<String>,
    #[serde(default)]
    pub running_since: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Message {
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
pub struct ConnectionStatus {
    pub connected: bool,
    pub server_url: String,
    pub reconnecting: bool,
    pub agent_count: i32,
    #[serde(default)]
    pub token: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub server_url: String,
    pub token: String,
    pub auto_discover: bool,
    #[serde(default = "default_true")]
    pub notifications_enabled: bool,
}

fn default_true() -> bool {
    true
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            server_url: "http://localhost:3000".into(),
            token: String::new(),
            auto_discover: true,
            notifications_enabled: true,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_agent_status_deserialize() {
        let json = r#""IDLE""#;
        let status: AgentStatus = serde_json::from_str(json).unwrap();
        assert_eq!(status, AgentStatus::Idle);
    }

    #[test]
    fn test_agent_serialize_camel_case() {
        let agent = Agent {
            id: "test".into(),
            name: "Test".into(),
            status: AgentStatus::Running,
            project_path: Some("/path".into()),
            last_heartbeat: 1000,
            created_at: 1000,
            updated_at: 1000,
            last_message: None,
            message_count: Some(5),
            current_tool: Some("bash".into()),
            running_since: Some(1000),
        };
        let json = serde_json::to_string(&agent).unwrap();
        assert!(json.contains("projectPath"));
        assert!(json.contains("lastHeartbeat"));
        assert!(json.contains("messageCount"));
        assert!(json.contains("currentTool"));
    }

    #[test]
    fn test_message_null_fields() {
        let json = r#"{"id":"1","agentId":"a1","eventType":"text_delta","content":"hello","toolName":null,"toolInput":null,"toolResult":null,"timestamp":1000,"truncated":false}"#;
        let msg: Message = serde_json::from_str(json).unwrap();
        assert_eq!(msg.content, Some("hello".into()));
        assert_eq!(msg.tool_name, None);
    }
}
