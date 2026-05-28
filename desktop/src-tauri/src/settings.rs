use std::path::PathBuf;
use std::fs;
use crate::models::Settings;
use crate::error::CamResult;

#[allow(dead_code)]
fn settings_path() -> PathBuf {
    let mut path = dirs::home_dir().unwrap_or_else(|| PathBuf::from("."));
    path.push(".cam-desktop");
    fs::create_dir_all(&path).ok();
    path.push("settings.json");
    path
}

#[allow(dead_code)]
pub fn load_settings() -> Settings {
    let path = settings_path();
    load_settings_from(&path)
}

fn load_settings_from(path: &PathBuf) -> Settings {
    if path.exists() {
        let data = fs::read_to_string(path).unwrap_or_default();
        serde_json::from_str(&data).unwrap_or_default()
    } else {
        Settings::default()
    }
}

#[allow(dead_code)]
pub fn save_settings(settings: &Settings) -> CamResult<()> {
    let path = settings_path();
    save_settings_to(&path, settings)
}

fn save_settings_to(path: &PathBuf, settings: &Settings) -> CamResult<()> {
    let data = serde_json::to_string_pretty(settings)?;
    fs::write(path, data)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_save_and_load_settings() {
        let dir = std::env::temp_dir().join("cam-desktop-test-settings");
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("settings.json");

        let settings = Settings {
            server_url: "http://test:3000".into(),
            token: "abc".into(),
            auto_discover: false,
            notifications_enabled: true,
        };
        save_settings_to(&path, &settings).unwrap();
        let loaded = load_settings_from(&path);
        assert_eq!(loaded.server_url, "http://test:3000");
        assert_eq!(loaded.token, "abc");
        assert!(!loaded.auto_discover);

        fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn test_load_default_settings() {
        let path = PathBuf::from("/nonexistent/path/settings.json");
        let settings = load_settings_from(&path);
        assert_eq!(settings.server_url, "http://localhost:3000");
        assert!(settings.auto_discover);
    }
}
