#[cfg(target_os = "windows")]
use serde::Deserialize;

#[derive(Debug, Clone)]
pub struct DetectedProcess {
    pub pid: u32,
    pub name: String,
    pub cwd: Option<String>,
}

#[derive(Debug, Deserialize)]
#[cfg(target_os = "windows")]
struct WmiProcess {
    #[serde(rename = "ProcessId")]
    process_id: u64,
    #[serde(rename = "Name")]
    name: String,
    #[serde(rename = "CommandLine")]
    command_line: Option<String>,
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

    // Use PowerShell to get process info via CIM, parse CWD from command line args.
    let script = r#"Get-CimInstance Win32_Process | Where-Object {
  $_.Name -eq 'claude.exe' -or
  $_.Name -eq 'claude' -or
  ($_.Name -eq 'node.exe' -and $_.CommandLine -like '*claude-code*')
} | ForEach-Object {
  [PSCustomObject]@{
    ProcessId = $_.ProcessId
    Name = $_.Name
    CommandLine = $_.CommandLine
  }
} | ConvertTo-Json -Compress"#;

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
        return Vec::new();
    }

    // PowerShell on Windows typically outputs UTF-16 LE to pipes.
    // Detect encoding from raw bytes.
    let raw = &output.stdout;
    let stdout = if raw.len() >= 2 && raw[0] == 0xFF && raw[1] == 0xFE {
        // UTF-16 LE with BOM
        let u16_slice: Vec<u16> = raw[2..]
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .collect();
        String::from_utf16_lossy(&u16_slice)
    } else if raw.len() >= 3 && raw[0] == 0xEF && raw[1] == 0xBB && raw[2] == 0xBF {
        // UTF-8 with BOM
        String::from_utf8_lossy(&raw[3..]).to_string()
    } else if raw.len() >= 4 && raw.len() % 2 == 0 {
        // Heuristic: check if null bytes appear predominantly in odd positions
        // (typical for UTF-16 LE encoding of ASCII-range text)
        let nulls_in_odd = raw.iter().skip(1).step_by(2).filter(|&&b| b == 0).count();
        let total_pairs = raw.len() / 2;
        let is_likely_utf16 = total_pairs > 0 && nulls_in_odd * 100 / total_pairs > 50;
        if is_likely_utf16 {
            let u16_slice: Vec<u16> = raw
                .chunks_exact(2)
                .map(|c| u16::from_le_bytes([c[0], c[1]]))
                .collect();
            String::from_utf16_lossy(&u16_slice)
        } else {
            String::from_utf8_lossy(raw).to_string()
        }
    } else {
        String::from_utf8_lossy(raw).to_string()
    };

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

    let result: Vec<DetectedProcess> = processes
        .into_iter()
        .filter(|p| p.process_id != 0)
        .map(|p| {
            // Try to extract CWD from command line args (first non-flag path)
            let cwd = p
                .command_line
                .as_deref()
                .and_then(extract_cwd_from_cmdline);
            DetectedProcess {
                pid: p.process_id as u32,
                name: p.name.clone(),
                cwd,
            }
        })
        .collect();

    result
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

/// Extract CWD from a command line by finding the first arg that looks like a directory path.
#[cfg(target_os = "windows")]
fn extract_cwd_from_cmdline(cmdline: &str) -> Option<String> {
    let parts: Vec<&str> = cmdline.split_whitespace().collect();
    for part in parts.iter().skip(1) {
        let clean = part.trim_matches('"');
        // Skip flags
        if clean.starts_with('-') {
            continue;
        }
        // Skip Windows device paths (\\.\pipe\, \\?\, etc.)
        if clean.starts_with("\\\\.\\") || clean.starts_with("\\\\?\\") {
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
    #[cfg(target_os = "windows")]
    fn test_extract_cwd_from_cmdline_flags() {
        let cmdline = r#""C:\Program Files\node.exe" --some-flag "C:\Users\me\project""#;
        let _ = extract_cwd_from_cmdline(cmdline);
    }

    #[test]
    #[cfg(target_os = "windows")]
    fn test_extract_cwd_from_cmdline_skip_device_paths() {
        let cmdline = r#"claude.exe --bg-pty-host \\.\pipe\cc-daemon-abc --session-id abc"#;
        let result = extract_cwd_from_cmdline(cmdline);
        assert_eq!(result, None);
    }
}
