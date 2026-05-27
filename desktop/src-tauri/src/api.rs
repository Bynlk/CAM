use reqwest::Client;
use crate::error::{CamError, CamResult};
use crate::models::{Agent, Message};

#[derive(Clone)]
#[allow(dead_code)]
pub struct CamClient {
    client: Client,
    base_url: String,
    token: String,
}

impl CamClient {
    #[allow(dead_code)]
    pub fn new(base_url: &str, token: &str) -> CamResult<Self> {
        let client = Client::builder()
            .timeout(std::time::Duration::from_secs(10))
            .build()?;
        Ok(Self {
            client,
            base_url: base_url.trim_end_matches('/').to_string(),
            token: token.to_string(),
        })
    }

    #[allow(dead_code)]
    pub async fn health_check(&self) -> CamResult<bool> {
        let resp = self.client
            .get(format!("{}/health", self.base_url))
            .header("Authorization", format!("Bearer {}", self.token))
            .send().await?;
        Ok(resp.status().is_success())
    }

    #[allow(dead_code)]
    pub async fn get_agents(&self) -> CamResult<Vec<Agent>> {
        let resp = self.client
            .get(format!("{}/api/agents", self.base_url))
            .header("Authorization", format!("Bearer {}", self.token))
            .send().await?;
        if resp.status() == reqwest::StatusCode::UNAUTHORIZED {
            return Err(CamError::Other("Invalid token".into()));
        }
        let body: serde_json::Value = resp.json().await?;
        let agents: Vec<Agent> = serde_json::from_value(body["agents"].clone())?;
        Ok(agents)
    }

    #[allow(dead_code)]
    pub async fn get_messages(&self, agent_id: &str, before: Option<i64>, limit: i64) -> CamResult<Vec<Message>> {
        let mut url = format!("{}/api/agents/{}/messages?limit={}", self.base_url, agent_id, limit);
        if let Some(b) = before { url += &format!("&before={}", b); }
        let resp = self.client.get(&url)
            .header("Authorization", format!("Bearer {}", self.token))
            .send().await?;
        let body: serde_json::Value = resp.json().await?;
        let messages: Vec<Message> = serde_json::from_value(body["messages"].clone())?;
        Ok(messages)
    }

    #[allow(dead_code)]
    pub fn base_url(&self) -> &str { &self.base_url }

    #[allow(dead_code)]
    pub fn token(&self) -> &str { &self.token }
}

#[cfg(test)]
mod tests {
    use super::*;
    use wiremock::{MockServer, Mock, ResponseTemplate};
    use wiremock::matchers::{method, path};

    #[tokio::test]
    async fn test_get_agents_success() {
        let mock_server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/api/agents"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "agents": [], "total": 0
            })))
            .mount(&mock_server).await;

        let client = CamClient::new(&mock_server.uri(), "test-token").unwrap();
        let agents = client.get_agents().await.unwrap();
        assert!(agents.is_empty());
    }

    #[tokio::test]
    async fn test_auth_error() {
        let mock_server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/api/agents"))
            .respond_with(ResponseTemplate::new(401))
            .mount(&mock_server).await;

        let client = CamClient::new(&mock_server.uri(), "bad-token").unwrap();
        let result = client.get_agents().await;
        assert!(result.is_err());
    }
}
