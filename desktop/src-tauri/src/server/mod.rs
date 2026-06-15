pub mod app;
pub mod auth;
pub mod agent;
pub mod detect;
pub mod hooks;
pub mod hook_setup;
pub mod routes;
pub mod utils;

#[cfg(test)]
pub mod test_helpers;

use std::sync::{Arc, Mutex};
use rusqlite::Connection;
use serde::{Serialize, Deserialize};

/// SSE event sent to connected clients
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SseEvent {
    pub event: String,
    pub data: serde_json::Value,
    pub agent_id: Option<String>,
}

/// Shared state for the embedded HTTP server
#[derive(Clone)]
pub struct ServerState {
    pub db: Arc<Mutex<Option<Connection>>>,
    pub broadcaster: tokio::sync::broadcast::Sender<SseEvent>,
    pub token: String,
    pub port: u16,
}

impl ServerState {
    pub fn new(db: Arc<Mutex<Option<Connection>>>, token: String, port: u16) -> Self {
        let (tx, _) = tokio::sync::broadcast::channel(1024);
        Self {
            db,
            broadcaster: tx,
            token,
            port,
        }
    }
}
