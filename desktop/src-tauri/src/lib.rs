use tauri::{Manager, WindowEvent};

pub mod error;
pub mod models;
pub mod state;
pub mod settings;
pub mod db;
pub mod commands;
pub mod tray;
pub mod server;

/// Restrict file ACL to current user only (Windows).
/// Removes inherited ACEs and grants only the current user full control.
#[cfg(windows)]
fn restrict_file_acl(path: &std::path::Path) {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Foundation::{ERROR_SUCCESS, LocalFree, HANDLE, CloseHandle};
    use windows_sys::Win32::Security::{
        GetTokenInformation, TOKEN_QUERY, TOKEN_USER, ACL,
        DACL_SECURITY_INFORMATION, PROTECTED_DACL_SECURITY_INFORMATION,
        NO_INHERITANCE,
    };
    use windows_sys::Win32::Security::Authorization::{
        GetNamedSecurityInfoW, SetNamedSecurityInfoW, SetEntriesInAclW,
        EXPLICIT_ACCESS_W, GRANT_ACCESS,
    };
    use windows_sys::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};

    unsafe {
        // Get current user SID from process token
        let mut token_handle: HANDLE = std::ptr::null_mut();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token_handle) == 0 {
            tracing::warn!("ACL: OpenProcessToken failed");
            return;
        }

        let mut token_info_size: u32 = 0;
        let _ = GetTokenInformation(
            token_handle,
            1, // TokenUser
            std::ptr::null_mut(),
            0,
            &mut token_info_size,
        );
        if token_info_size == 0 {
            tracing::warn!("ACL: failed to get token info size");
            let _ = CloseHandle(token_handle);
            return;
        }

        let mut token_info_buf = vec![0u8; token_info_size as usize];
        let result = GetTokenInformation(
            token_handle,
            1,
            token_info_buf.as_mut_ptr() as *mut _,
            token_info_size,
            &mut token_info_size,
        );
        let _ = CloseHandle(token_handle);
        if result == 0 {
            tracing::warn!("ACL: failed to get token info");
            return;
        }

        let token_user = token_info_buf.as_ptr() as *const TOKEN_USER;
        let user_sid = (*token_user).User.Sid;

        // Get current DACL
        let mut security_desc: *mut u8 = std::ptr::null_mut();
        let mut dacl: *mut ACL = std::ptr::null_mut();

        let wide_path: Vec<u16> = OsStr::new(path)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();

        let result = GetNamedSecurityInfoW(
            wide_path.as_ptr(),
            1, // SE_FILE_OBJECT
            DACL_SECURITY_INFORMATION,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            &mut dacl,
            std::ptr::null_mut(),
            &mut security_desc as *mut *mut u8 as *mut *mut _,
        );
        if result != ERROR_SUCCESS {
            tracing::warn!("ACL: GetNamedSecurityInfoW failed with code {}", result);
            return;
        }

        // Create explicit access entry for current user only
        let mut explicit_access: EXPLICIT_ACCESS_W = std::mem::zeroed();
        explicit_access.grfAccessPermissions = 0x1F01FF; // FILE_ALL_ACCESS
        explicit_access.grfAccessMode = GRANT_ACCESS;
        explicit_access.grfInheritance = NO_INHERITANCE;
        explicit_access.Trustee.ptstrName = user_sid as *mut _;

        // Create new ACL
        let mut new_acl: *mut ACL = std::ptr::null_mut();
        let result = SetEntriesInAclW(
            1,
            &explicit_access,
            std::ptr::null_mut(), // Start with empty ACL (no inherited entries)
            &mut new_acl,
        );
        if result != ERROR_SUCCESS {
            tracing::warn!("ACL: SetEntriesInAclW failed with code {}", result);
            let _ = LocalFree(security_desc as *mut _);
            return;
        }

        // Apply new ACL with protected flag (blocks inheritance)
        let result = SetNamedSecurityInfoW(
            wide_path.as_ptr(),
            1, // SE_FILE_OBJECT
            DACL_SECURITY_INFORMATION | PROTECTED_DACL_SECURITY_INFORMATION,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            new_acl,
            std::ptr::null_mut(),
        );

        // Free allocated memory
        let _ = LocalFree(new_acl as *mut _);
        let _ = LocalFree(security_desc as *mut _);

        if result != ERROR_SUCCESS {
            tracing::warn!("ACL: SetNamedSecurityInfoW failed with code {}", result);
        } else {
            tracing::info!("ACL: restricted token file to current user");
        }
    }
}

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
    #[cfg(windows)]
    restrict_file_acl(&path);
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

#[cfg(test)]
mod tests {
    #[test]
    #[cfg(windows)]
    fn test_restrict_file_acl_does_not_panic() {
        let dir = std::env::temp_dir().join("cam-acl-test");
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("test-token.txt");
        std::fs::write(&path, "test-secret").unwrap();

        super::restrict_file_acl(&path);

        // Verify file is still readable after ACL change
        let content = std::fs::read_to_string(&path).unwrap();
        assert_eq!(content, "test-secret");

        // Cleanup
        let _ = std::fs::remove_file(&path);
        let _ = std::fs::remove_dir(&dir);
    }
}
