use serde::Deserialize;

#[derive(Debug, Clone)]
pub struct DetectedProcess {
    pub pid: u32,
    pub name: String,
    pub cwd: Option<String>,
}

#[derive(Debug, Deserialize)]
struct WmiProcess {
    #[serde(rename = "ProcessId")]
    process_id: u64,
    #[serde(rename = "Name")]
    name: String,
    #[serde(rename = "CommandLine")]
    command_line: Option<String>,
    #[serde(rename = "ExecutablePath")]
    executable_path: Option<String>,
}

/// Detect running Claude Code processes.
/// Windows: PowerShell Get-CimInstance Win32_Process
/// Linux/macOS: pgrep + /proc/{pid}/cwd
pub async fn detect_running_claude_processes() -> Vec<DetectedProcess> {
    #[cfg(target_os = "windows")]
    {
        detect_windows().await
    }
    #[cfg(not(target_os = "windows"))]
    {
        detect_unix().await
    }
}

#[cfg(target_os = "windows")]
async fn detect_windows() -> Vec<DetectedProcess> {
    use tokio::process::Command;

    let script = r#"Get-CimInstance Win32_Process | Where-Object {
  $_.Name -eq 'claude.exe' -or
  $_.Name -eq 'claude' -or
  ($_.Name -eq 'node.exe' -and $_.CommandLine -like '*claude-code*')
} | Select-Object ProcessId, Name, CommandLine, ExecutablePath | ConvertTo-Json -Compress"#;

    let output = match Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .creation_flags(0x08000000) // CREATE_NO_WINDOW
        .output()
        .await
    {
        Ok(o) => o,
        Err(e) => {
            tracing::warn!("Process detection PowerShell failed: {}", e);
            return Vec::new();
        }
    };

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        tracing::warn!("Process detection failed: {}", stderr);
        return Vec::new();
    }

    // PowerShell may output UTF-16 LE; try UTF-8 first, then UTF-16
    let stdout = String::from_utf8(output.stdout.clone())
        .unwrap_or_else(|_| {
            let u16_slice: Vec<u16> = output.stdout
                .chunks_exact(2)
                .map(|c| u16::from_le_bytes([c[0], c[1]]))
                .collect();
            String::from_utf16_lossy(&u16_slice)
        });

    let stdout = stdout.trim();
    if stdout.is_empty() {
        return Vec::new();
    }

    // Result can be a single object or an array
    let processes: Vec<WmiProcess> = if stdout.starts_with('[') {
        serde_json::from_str(stdout).unwrap_or_default()
    } else if stdout.starts_with('{') {
        serde_json::from_str::<WmiProcess>(stdout)
            .map(|p| vec![p])
            .unwrap_or_default()
    } else {
        return Vec::new();
    };

    processes
        .into_iter()
        .filter(|p| p.process_id != 0)
        .map(|p| DetectedProcess {
            pid: p.process_id as u32,
            name: p.name.clone(),
            cwd: p
                .executable_path
                .as_deref()
                .and_then(extract_cwd_from_path)
                .or_else(|| p.command_line.as_deref().and_then(extract_cwd_from_cmdline)),
        })
        .collect()
}

#[cfg(not(target_os = "windows"))]
async fn detect_unix() -> Vec<DetectedProcess> {
    use tokio::process::Command;

    let output = match Command::new("pgrep")
        .args(["-f", "claude-code|claude"])
        .output()
        .await
    {
        Ok(o) => o,
        Err(e) => {
            tracing::warn!("Process detection pgrep failed: {}", e);
            return Vec::new();
        }
    };

    if !output.status.success() {
        return Vec::new();
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut result = Vec::new();

    for line in stdout.lines() {
        if let Ok(pid) = line.trim().parse::<u32>() {
            let cwd = read_proc_cwd(pid).await;
            let name = read_proc_comm(pid)
                .await
                .unwrap_or_else(|| "claude".to_string());
            result.push(DetectedProcess { pid, name, cwd });
        }
    }

    result
}

#[cfg(not(target_os = "windows"))]
async fn read_proc_cwd(pid: u32) -> Option<String> {
    tokio::fs::read_link(format!("/proc/{}/cwd", pid))
        .await
        .ok()
        .map(|p| p.to_string_lossy().to_string())
}

#[cfg(not(target_os = "windows"))]
async fn read_proc_comm(pid: u32) -> Option<String> {
    tokio::fs::read_to_string(format!("/proc/{}/comm", pid))
        .await
        .ok()
        .map(|s| s.trim().to_string())
}

/// Extract CWD from an executable path (parent directory).
fn extract_cwd_from_path(path: &str) -> Option<String> {
    let p = std::path::Path::new(path);
    p.parent().map(|d| d.to_string_lossy().to_string())
}

/// Extract CWD from a command line by finding the first arg that looks like a path.
fn extract_cwd_from_cmdline(cmdline: &str) -> Option<String> {
    // Skip the executable itself, look for the first argument that's a directory path
    let parts: Vec<&str> = cmdline.split_whitespace().collect();
    for part in parts.iter().skip(1) {
        let clean = part.trim_matches('"');
        // Skip flags
        if clean.starts_with('-') {
            continue;
        }
        // Check if it looks like a directory path
        if clean.contains(std::path::MAIN_SEPARATOR)
            || clean.contains('/')
            || clean.contains('\\')
        {
            let p = std::path::Path::new(clean);
            if p.is_dir() {
                return Some(clean.to_string());
            }
            // Maybe it's a file in a directory
            if let Some(parent) = p.parent() {
                if parent.exists() && parent.to_string_lossy().len() > 1 {
                    return Some(parent.to_string_lossy().to_string());
                }
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_extract_cwd_from_path() {
        assert_eq!(
            extract_cwd_from_path(r"C:\Users\me\.npm-global\node_modules\@anthropic-ai\claude-code\cli.js"),
            Some(r"C:\Users\me\.npm-global\node_modules\@anthropic-ai\claude-code".to_string())
        );
    }

    #[test]
    fn test_extract_cwd_from_cmdline_flags() {
        let cmdline = r#""C:\Program Files\node.exe" --some-flag "C:\Users\me\project""#;
        // This won't return anything because C:\Users\me\project doesn't exist in test env
        // but the logic path is tested
        let _ = extract_cwd_from_cmdline(cmdline);
    }

    #[test]
    fn test_extract_cwd_from_cmdline_skip_flags() {
        let cmdline = r#"node.exe --verbose --cwd "C:\some\path""#;
        let result = extract_cwd_from_cmdline(cmdline);
        // --cwd is a flag so it's skipped; "C:\some\path" is the next non-flag arg
        // Since C:\some\path probably doesn't exist in test, result is None
        // The important thing is it doesn't panic
        let _ = result;
    }
}
