use std::sync::{Arc, Mutex};
use rusqlite::Connection;
use crate::api::CamClient;
use crate::models::{ConnectionStatus, Settings};

pub struct AppState {
    pub db: Arc<Mutex<Option<Connection>>>,
    pub api_client: Arc<Mutex<Option<CamClient>>>,
    pub connection: Arc<Mutex<ConnectionStatus>>,
    pub settings: Arc<Mutex<Settings>>,
    pub sse_handle: Arc<Mutex<Option<tokio::task::JoinHandle<()>>>>,
}

impl AppState {
    pub fn new() -> Self {
        Self {
            db: Arc::new(Mutex::new(None)),
            api_client: Arc::new(Mutex::new(None)),
            connection: Arc::new(Mutex::new(ConnectionStatus {
                connected: false,
                server_url: String::new(),
                reconnecting: false,
                agent_count: 0,
            })),
            settings: Arc::new(Mutex::new(Settings::default())),
            sse_handle: Arc::new(Mutex::new(None)),
        }
    }
}
