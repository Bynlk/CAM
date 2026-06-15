use std::fs;
use std::path::PathBuf;
use crate::error::CamError;

const CAM_MARKER: &str = "cam-auto-hook";

fn claude_settings_path() -> PathBuf {
    let mut path = dirs::home_dir().unwrap_or_else(|| PathBuf::from("."));
    path.push(".claude");
    path.push("settings.json");
    path
}

fn load_settings_from(path: &std::path::Path) -> serde_json::Value {
    if path.exists() {
        let data = fs::read_to_string(path).unwrap_or_default();
        serde_json::from_str(&data).unwrap_or(serde_json::Value::Object(serde_json::Map::new()))
    } else {
        serde_json::Value::Object(serde_json::Map::new())
    }
}

fn save_settings_at(settings: &serde_json::Value, path: &std::path::Path) -> Result<(), CamError> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let data = serde_json::to_string_pretty(settings)?;
    fs::write(path, data)?;
    Ok(())
}

fn has_cam_hook(hooks: &[serde_json::Value]) -> bool {
    hooks.iter().any(|h| {
        h.get("hooks")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .any(|hh| hh.get(CAM_MARKER).is_some())
            })
            .unwrap_or(false)
    })
}

fn validate_token(token: &str) -> Result<(), CamError> {
    if !token.chars().all(|c| c.is_ascii_alphanumeric()) {
        return Err(CamError::InvalidInput("Token must contain only alphanumeric characters".to_string()));
    }
    Ok(())
}

/// Setup CAM hooks in ~/.claude/settings.json
pub fn setup_hooks(port: u16, token: &str) -> Result<(), CamError> {
    setup_hooks_at(port, token, &claude_settings_path())
}

/// Remove CAM hooks from ~/.claude/settings.json
pub fn cleanup_hooks() -> Result<(), CamError> {
    cleanup_hooks_at(&claude_settings_path())
}

fn setup_hooks_at(port: u16, token: &str, path: &std::path::Path) -> Result<(), CamError> {
    validate_token(token)?;
    let mut settings = load_settings_from(path);
    let hooks = settings
        .as_object_mut()
        .ok_or_else(|| CamError::Other("Invalid settings format".into()))?
        .entry("hooks")
        .or_insert_with(|| serde_json::Value::Object(serde_json::Map::new()));

    let hook_cmd = format!(
        "node -e \"const http=require('http'),fs=require('fs');let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{{const p=require('path');const b=JSON.stringify({{agentId:p.basename(process.cwd())+'-'+process.pid,event:'HOOK_EVENT',data:JSON.parse(d)}});const r=http.request({{hostname:'localhost',port:{},path:'/api/hook',method:'POST',headers:{{'Content-Type':'application/json','Authorization':'Bearer {}','Content-Length':Buffer.byteLength(b)}}}},()=>{{}});r.on('error',()=>{{}});r.write(b);r.end();}})\"",
        port, token
    );

    for event_name in &["PreToolUse", "PostToolUse", "Stop"] {
        let event_hook = hook_cmd.replace("HOOK_EVENT", event_name);
        let hooks_obj = hooks
            .as_object_mut()
            .ok_or_else(|| CamError::Other("Invalid hooks format".into()))?;

        let event_hooks = hooks_obj
            .entry(*event_name)
            .or_insert_with(|| serde_json::Value::Array(vec![]))
            .as_array_mut()
            .ok_or_else(|| CamError::Other("Invalid event hooks format".into()))?;

        // Clean up non-marked CAM hooks (duplicates from previous versions or manual additions)
        event_hooks.retain(|h| {
            let has_marker = h
                .get("hooks")
                .and_then(|v| v.as_array())
                .map(|arr| arr.iter().any(|hh| hh.get(CAM_MARKER).is_some()))
                .unwrap_or(false);
            if has_marker {
                return true;
            }
            let is_old_cam = h
                .get("hooks")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter().any(|hh| {
                        hh.get("command")
                            .and_then(|c| c.as_str())
                            .map(|cmd| cmd.contains("/api/hook"))
                            .unwrap_or(false)
                    })
                })
                .unwrap_or(false);
            !is_old_cam
        });

        if !has_cam_hook(event_hooks) {
            let hook_entry = serde_json::json!({
                "hooks": [{
                    "type": "command",
                    "command": event_hook,
                    "timeout": 5,
                    CAM_MARKER: true
                }]
            });
            event_hooks.push(hook_entry);
        }
    }

    save_settings_at(&settings, path)?;
    tracing::info!("Claude Code hooks auto-configured");
    Ok(())
}

fn cleanup_hooks_at(path: &std::path::Path) -> Result<(), CamError> {
    if !path.exists() {
        return Ok(());
    }

    let mut settings = load_settings_from(path);
    let hooks = match settings.as_object_mut() {
        Some(h) => h,
        None => return Ok(()),
    };

    let hooks_val = match hooks.get_mut("hooks") {
        Some(v) => v,
        None => return Ok(()),
    };

    if let Some(hooks_obj) = hooks_val.as_object_mut() {
        let empty_keys: Vec<String> = hooks_obj
            .iter_mut()
            .filter_map(|(key, event_hooks)| {
                if let Some(arr) = event_hooks.as_array_mut() {
                    arr.retain(|h| {
                        !h.get("hooks")
                            .and_then(|v| v.as_array())
                            .map(|arr| arr.iter().any(|hh| hh.get(CAM_MARKER).is_some()))
                            .unwrap_or(false)
                    });
                    if arr.is_empty() {
                        Some(key.clone())
                    } else {
                        None
                    }
                } else {
                    None
                }
            })
            .collect();

        for key in empty_keys {
            hooks_obj.remove(&key);
        }
    }

    save_settings_at(&settings, path)?;
    tracing::info!("CAM hooks removed from Claude Code settings");
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn temp_settings_path() -> (PathBuf, tempfile::TempDir) {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("settings.json");
        (path, dir)
    }

    // ── Pure function tests ──

    #[test]
    fn test_validate_token_accepts_alphanumeric() {
        assert!(validate_token("abc123XYZ").is_ok());
        assert!(validate_token("ABCDEF").is_ok());
        assert!(validate_token("0123456789").is_ok());
    }

    #[test]
    fn test_validate_token_rejects_special_chars() {
        assert!(validate_token("abc-123").is_err());
        assert!(validate_token("abc 123").is_err());
        assert!(validate_token("token!@#").is_err());
        assert!(validate_token("abc_123").is_err());
    }

    #[test]
    fn test_has_cam_hook_detects_marker() {
        let arr = serde_json::json!([
            {"hooks": [{"type": "command", "command": "cam-hook", "cam-auto-hook": true}]}
        ]);
        let hooks = arr.as_array().unwrap();
        assert!(has_cam_hook(hooks));
    }

    #[test]
    fn test_has_cam_hook_rejects_plain_hooks() {
        let arr = serde_json::json!([
            {"hooks": [{"type": "command", "command": "prettier", "timeout": 5}]}
        ]);
        let hooks = arr.as_array().unwrap();
        assert!(!has_cam_hook(hooks));
    }

    #[test]
    fn test_has_cam_hook_empty_array() {
        let arr: Vec<serde_json::Value> = vec![];
        assert!(!has_cam_hook(&arr));
    }

    // ── File system tests ──

    #[test]
    fn test_setup_hooks_creates_file() {
        let (path, _dir) = temp_settings_path();
        setup_hooks_at(3900, "testtoken123", &path).unwrap();

        let data = fs::read_to_string(&path).unwrap();
        let settings: serde_json::Value = serde_json::from_str(&data).unwrap();
        let hooks = settings.get("hooks").unwrap().as_object().unwrap();

        for event in &["PreToolUse", "PostToolUse", "Stop"] {
            let arr = hooks.get(*event).unwrap().as_array().unwrap();
            assert!(arr.len() >= 1, "{} should have at least 1 hook", event);
            let has_marker = arr.iter().any(|h| {
                h.get("hooks")
                    .and_then(|v| v.as_array())
                    .map(|a| a.iter().any(|hh| hh.get("cam-auto-hook").is_some()))
                    .unwrap_or(false)
            });
            assert!(has_marker, "{} should have cam-auto-hook marker", event);
        }

        assert!(data.contains(":3900"));
        assert!(data.contains("testtoken123"));
    }

    #[test]
    fn test_setup_hooks_idempotent() {
        let (path, _dir) = temp_settings_path();
        setup_hooks_at(3900, "token", &path).unwrap();
        setup_hooks_at(3900, "token", &path).unwrap();

        let data = fs::read_to_string(&path).unwrap();
        let settings: serde_json::Value = serde_json::from_str(&data).unwrap();
        let hooks = settings.get("hooks").unwrap().as_object().unwrap();

        for event in &["PreToolUse", "PostToolUse", "Stop"] {
            let arr = hooks.get(*event).unwrap().as_array().unwrap();
            assert_eq!(arr.len(), 1, "{} should have exactly 1 hook (idempotent)", event);
        }
    }

    #[test]
    fn test_cleanup_hooks_removes_cam_hooks() {
        let (path, _dir) = temp_settings_path();
        setup_hooks_at(3900, "token", &path).unwrap();
        cleanup_hooks_at(&path).unwrap();

        let data = fs::read_to_string(&path).unwrap();
        assert!(!data.contains("cam-auto-hook"));
    }

    #[test]
    fn test_cleanup_hooks_preserves_non_cam_hooks() {
        let (path, _dir) = temp_settings_path();
        let settings = serde_json::json!({
            "hooks": {
                "PreToolUse": [
                    {"hooks": [{"type": "command", "command": "prettier", "timeout": 5}]},
                    {"hooks": [{"type": "command", "command": "cam-hook", "cam-auto-hook": true}]}
                ]
            }
        });
        fs::write(&path, serde_json::to_string_pretty(&settings).unwrap()).unwrap();

        cleanup_hooks_at(&path).unwrap();

        let data = fs::read_to_string(&path).unwrap();
        let result: serde_json::Value = serde_json::from_str(&data).unwrap();
        let hooks = result.get("hooks").unwrap().as_object().unwrap();
        let pre_tool = hooks.get("PreToolUse").unwrap().as_array().unwrap();
        assert_eq!(pre_tool.len(), 1);
        assert!(data.contains("prettier"));
        assert!(!data.contains("cam-auto-hook"));
    }

    #[test]
    fn test_cleanup_hooks_missing_file_ok() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("nonexistent.json");
        assert!(cleanup_hooks_at(&path).is_ok());
    }
}
