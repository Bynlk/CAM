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
    if path.exists() {
        let data = fs::read_to_string(&path).unwrap_or_default();
        serde_json::from_str(&data).unwrap_or_default()
    } else {
        Settings::default()
    }
}

#[allow(dead_code)]
pub fn save_settings(settings: &Settings) -> CamResult<()> {
    let path = settings_path();
    let data = serde_json::to_string_pretty(settings)?;
    fs::write(path, data)?;
    Ok(())
}
