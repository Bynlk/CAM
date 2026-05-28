use std::sync::{Arc, Mutex};
use rusqlite::Connection;
use crate::server::ServerState;

pub struct AppState {
    pub db: Arc<Mutex<Option<Connection>>>,
    pub server_state: Arc<Mutex<Option<ServerState>>>,
    pub server_port: Arc<Mutex<u16>>,
    pub shutdown_tx: Arc<Mutex<Option<tokio::sync::oneshot::Sender<()>>>>,
}

impl Default for AppState {
    fn default() -> Self {
        Self::new()
    }
}

impl AppState {
    pub fn new() -> Self {
        Self {
            db: Arc::new(Mutex::new(None)),
            server_state: Arc::new(Mutex::new(None)),
            server_port: Arc::new(Mutex::new(3900)),
            shutdown_tx: Arc::new(Mutex::new(None)),
        }
    }
}
