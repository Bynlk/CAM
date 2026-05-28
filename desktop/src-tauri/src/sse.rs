use tauri::{AppHandle, Emitter};
use tokio::io::AsyncBufReadExt;
use crate::api::CamClient;
use crate::error::CamResult;

#[allow(dead_code)]
pub async fn run_sse_loop(app: AppHandle, client: CamClient) {
    let mut backoff_ms = 1000u64;
    let max_backoff = 30000u64;

    loop {
        let _ = app.emit("connection-status", serde_json::json!({
            "connected": false, "reconnecting": true, "serverUrl": client.base_url()
        }));

        match connect_and_listen(&app, &client).await {
            Ok(()) => {
                backoff_ms = 1000;
            }
            Err(e) => {
                tracing::error!("SSE error: {}, reconnecting in {}ms", e, backoff_ms);
                let _ = app.emit("connection-error", e.to_string());
            }
        }

        tokio::time::sleep(std::time::Duration::from_millis(backoff_ms)).await;
        backoff_ms = calc_backoff_from_ms(backoff_ms, max_backoff);
    }
}

#[allow(dead_code)]
fn calc_backoff_from_ms(current: u64, max: u64) -> u64 {
    (current * 2).min(max)
}

#[allow(dead_code)]
pub fn calc_backoff(attempt: u64) -> u64 {
    let ms = 1000u64 * 2u64.pow(attempt as u32);
    ms.min(30000)
}

#[allow(dead_code)]
pub fn parse_event_line(line: &str) -> Option<String> {
    let line = line.trim();
    if let Some(rest) = line.strip_prefix("event: ") {
        Some(rest.trim().to_string())
    } else {
        None
    }
}

#[allow(dead_code)]
pub fn parse_data_line(line: &str) -> Option<String> {
    let line = line.trim();
    if let Some(rest) = line.strip_prefix("data: ") {
        Some(rest.trim().to_string())
    } else {
        None
    }
}

#[allow(dead_code)]
pub fn is_comment(line: &str) -> bool {
    line.trim_start().starts_with(':')
}

async fn connect_and_listen(app: &AppHandle, client: &CamClient) -> CamResult<()> {
    let url = format!("{}/api/stream", client.base_url());
    let resp = reqwest::Client::new()
        .get(&url)
        .header("Authorization", format!("Bearer {}", client.token()))
        .send().await?;

    if !resp.status().is_success() {
        return Err(crate::error::CamError::Other(format!("SSE connect failed: {}", resp.status())));
    }

    let _ = app.emit("connection-status", serde_json::json!({
        "connected": true, "reconnecting": false, "serverUrl": client.base_url()
    }));

    let stream = resp.bytes_stream();
    use futures_util::StreamExt;
    let mut reader = tokio::io::BufReader::new(tokio::io::AsyncReadExt::chain(
        std::io::Cursor::new(Vec::new()),
        tokio_util::io::StreamReader::new(stream.map(|r| r.map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e)))),
    ));

    let mut current_event = String::new();
    let mut current_data = String::new();
    let mut line = String::new();

    loop {
        line.clear();
        let n = reader.read_line(&mut line).await?;
        if n == 0 {
            break; // EOF
        }

        let trimmed = line.trim_end_matches('\n').trim_end_matches('\r');

        if trimmed.is_empty() {
            // Empty line = dispatch event
            if !current_data.is_empty() {
                let event_name = current_event.clone();
                let data = current_data.clone();

                if event_name == "message" {
                    let _ = app.emit("sse-message", &data);
                } else if event_name == "agent_update" {
                    let _ = app.emit("sse-agent-update", &data);

                    // Detect terminal states and trigger system notification
                    if let Ok(update) = serde_json::from_str::<serde_json::Value>(&data) {
                        let status = update["status"].as_str().unwrap_or("");
                        let name = update["name"].as_str().unwrap_or("Agent");
                        if status == "COMPLETED" || status == "ERROR" {
                            let (title, body) = if status == "COMPLETED" {
                                (format!("{} 完成", name), "任务已完成".to_string())
                            } else {
                                (format!("{} 出错", name), "任务执行出错，请检查".to_string())
                            };
                            let _ = app.emit("show-notification", serde_json::json!({
                                "title": title,
                                "body": body
                            }));
                        }
                    }
                }
            }
            current_event.clear();
            current_data.clear();
        } else if is_comment(trimmed) {
            // Comment (ping), ignore
        } else if let Some(event) = parse_event_line(trimmed) {
            current_event = event;
        } else if let Some(data) = parse_data_line(trimmed) {
            current_data = data;
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_event_line() {
        assert_eq!(parse_event_line("event: message"), Some("message".into()));
        assert_eq!(parse_event_line("event: agent_update"), Some("agent_update".into()));
        assert_eq!(parse_event_line("data: {}"), None);
    }

    #[test]
    fn test_parse_data_line() {
        assert_eq!(parse_data_line("data: {\"test\":1}"), Some("{\"test\":1}".into()));
        assert_eq!(parse_data_line("event: message"), None);
    }

    #[test]
    fn test_is_comment() {
        assert!(is_comment(": ping"));
        assert!(!is_comment("event: message"));
    }

    #[test]
    fn test_backoff_calc() {
        assert_eq!(calc_backoff(0), 1000);
        assert_eq!(calc_backoff(1), 2000);
        assert_eq!(calc_backoff(2), 4000);
        assert_eq!(calc_backoff(10), 30000);
    }
}
