use tauri::{Emitter, Manager, WindowEvent};

pub mod error;
pub mod models;
pub mod state;
pub mod settings;
pub mod db;
pub mod commands;
pub mod tray;
pub mod server;

fn read_or_create_token() -> String {
    let mut path = dirs::home_dir().unwrap_or_else(|| std::path::PathBuf::from("."));
    path.push(".cam");
    std::fs::create_dir_all(&path).ok();
    path.push("token");

    if path.exists() {
        if let Ok(token) = std::fs::read_to_string(&path) {
            let token = token.trim().to_string();
            if !token.is_empty() {
                return token;
            }
        }
    }

    // Generate new token
    use rand::Rng;
    let token: String = rand::thread_rng()
        .sample_iter(&rand::distributions::Alphanumeric)
        .take(48)
        .map(char::from)
        .collect();
    let _ = std::fs::write(&path, &token);
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
    }
    tracing::info!("Auto-generated token saved to {}", path.display());
    token
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_notification::init())
        .manage(state::AppState::new())
        .invoke_handler(tauri::generate_handler![
            commands::get_agents,
            commands::get_messages,
            commands::get_connection_status,
            commands::save_settings_cmd,
            commands::load_settings_cmd,
            commands::send_notification,
        ])
        .setup(|app| {
            tray::setup_tray(app)?;

            let app_state = app.state::<state::AppState>();

            // Initialize database
            match db::init_db() {
                Ok(conn) => {
                    let mut db = app_state.db.lock().unwrap_or_else(|e| {
                    tracing::warn!("Mutex poisoned, recovering: {}", e);
                    e.into_inner()
                });
                    *db = Some(conn);
                    tracing::info!("Database initialized");
                }
                Err(e) => {
                    tracing::error!("Failed to init database: {}", e);
                    let _ = app.emit("db-error", format!("Database initialization failed: {}", e));
                }
            }

            // Read or create token
            let token = read_or_create_token();
            let initial_port = 3900u16;

            // Start embedded HTTP server
            let db_arc = app_state.db.clone();
            let token_clone = token.clone();
            let server_state_handle = app_state.server_state.clone();
            let server_port_handle = app_state.server_port.clone();
            let shutdown_handle = app_state.shutdown_tx.clone();
            let db_for_hb = app_state.db.clone();
            let db_for_cleanup = app_state.db.clone();
            let db_for_scan = app_state.db.clone();

            tauri::async_runtime::spawn(async move {
                let server_state = server::ServerState::new(db_arc, token_clone.clone(), initial_port);

                match server::app::start_server(initial_port, server_state.clone()).await {
                    Ok((port, tx)) => {
                        tracing::info!("Embedded HTTP server started on port {}", port);
                        *server_state_handle.lock().unwrap_or_else(|e| {
                            tracing::warn!("Mutex poisoned, recovering: {}", e);
                            e.into_inner()
                        }) = Some(server_state);
                        *server_port_handle.lock().unwrap_or_else(|e| {
                            tracing::warn!("Mutex poisoned, recovering: {}", e);
                            e.into_inner()
                        }) = port;
                        *shutdown_handle.lock().unwrap_or_else(|e| {
                            tracing::warn!("Mutex poisoned, recovering: {}", e);
                            e.into_inner()
                        }) = Some(tx);

                        // Write port to ~/.cam/port for hooks to use
                        let mut port_path = dirs::home_dir().unwrap_or_default();
                        port_path.push(".cam");
                        port_path.push("port");
                        let _ = std::fs::write(&port_path, port.to_string());

                        // Setup Claude Code hooks
                        if let Err(e) = server::hook_setup::setup_hooks(port, &token_clone) {
                            tracing::warn!("Hooks setup failed: {}", e);
                        }

                        // Initial process scan after 3s
                        tokio::spawn(async move {
                            tokio::time::sleep(std::time::Duration::from_secs(3)).await;
                            let detected = server::detect::detect_running_claude_processes().await;
                            if !detected.is_empty() {
                                let db = db_for_scan.lock().unwrap_or_else(|e| {
                                    tracing::warn!("Mutex poisoned, recovering: {}", e);
                                    e.into_inner()
                                });
                                if let Some(conn) = db.as_ref() {
                                    let agents = server::agent::register_detected_agents(conn, &detected);
                                    if !agents.is_empty() {
                                        tracing::info!("Detected {} running Claude Code process(es)", agents.len());
                                    }
                                }
                            }
                        });

                        // Start heartbeat monitor (check every 5s) + periodic process rescan (every 30s)
                        tokio::spawn(async move {
                            let mut interval = tokio::time::interval(std::time::Duration::from_secs(5));
                            let mut scan_tick = 0u32;
                            loop {
                                interval.tick().await;

                                // Heartbeat check (lock scope)
                                {
                                    let db = db_for_hb.lock().unwrap_or_else(|e| {
                                        tracing::warn!("Mutex poisoned, recovering: {}", e);
                                        e.into_inner()
                                    });
                                    if let Some(conn) = db.as_ref() {
                                        let count = server::agent::check_heartbeats(conn);
                                        if count > 0 {
                                            tracing::debug!("Marked {} stale agents as ERROR", count);
                                        }
                                    }
                                }

                                // Rescan processes every 20s (4 ticks) — must be < 30s heartbeat timeout
                                scan_tick += 1;
                                if scan_tick >= 4 {
                                    scan_tick = 0;
                                    let detected = server::detect::detect_running_claude_processes().await;
                                    if !detected.is_empty() {
                                        let db = db_for_hb.lock().unwrap_or_else(|e| {
                                            tracing::warn!("Mutex poisoned, recovering: {}", e);
                                            e.into_inner()
                                        });
                                        if let Some(conn) = db.as_ref() {
                                            let new_agents = server::agent::register_detected_agents(conn, &detected);
                                            if !new_agents.is_empty() {
                                                tracing::info!("Rescan: found {} new Claude Code process(es)", new_agents.len());
                                            }
                                        }
                                    }
                                }
                            }
                        });

                        // Start old message cleanup (every hour)
                        tokio::spawn(async move {
                            let mut interval = tokio::time::interval(std::time::Duration::from_secs(3600));
                            loop {
                                interval.tick().await;
                                let db = db_for_cleanup.lock().unwrap_or_else(|e| {
                                    tracing::warn!("Mutex poisoned, recovering: {}", e);
                                    e.into_inner()
                                });
                                if let Some(conn) = db.as_ref() {
                                    let count = server::agent::cleanup_old_messages(conn);
                                    if count > 0 {
                                        tracing::debug!("Cleaned up {} old messages", count);
                                    }
                                    // WAL checkpoint to prevent unbounded growth
                                    let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE)");
                                }
                            }
                        });
                    }
                    Err(e) => {
                        tracing::error!("Failed to start embedded HTTP server: {}", e);
                    }
                }
            });

            Ok(())
        })
        .on_window_event(|_window, event| {
            if let WindowEvent::CloseRequested { .. } = event {
                tracing::info!("Window close requested, cleaning up");
                if let Err(e) = server::hook_setup::cleanup_hooks() {
                    tracing::warn!("Hooks cleanup failed: {}", e);
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
