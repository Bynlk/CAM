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

fn load_settings() -> serde_json::Value {
    let path = claude_settings_path();
    if path.exists() {
        let data = fs::read_to_string(&path).unwrap_or_default();
        serde_json::from_str(&data).unwrap_or(serde_json::Value::Object(serde_json::Map::new()))
    } else {
        serde_json::Value::Object(serde_json::Map::new())
    }
}

fn save_settings(settings: &serde_json::Value) -> Result<(), CamError> {
    let path = claude_settings_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let data = serde_json::to_string_pretty(settings)?;
    fs::write(&path, data)?;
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
    validate_token(token)?;
    let mut settings = load_settings();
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

    save_settings(&settings)?;
    tracing::info!("Claude Code hooks auto-configured");
    Ok(())
}

/// Remove CAM hooks from ~/.claude/settings.json
pub fn cleanup_hooks() -> Result<(), CamError> {
    let path = claude_settings_path();
    if !path.exists() {
        return Ok(());
    }

    let mut settings = load_settings();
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

    save_settings(&settings)?;
    tracing::info!("CAM hooks removed from Claude Code settings");
    Ok(())
}
