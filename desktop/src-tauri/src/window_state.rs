use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::fs;

#[derive(Serialize, Deserialize)]
#[allow(dead_code)]
pub struct WindowState {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub maximized: bool,
}

#[allow(dead_code)]
fn state_path() -> PathBuf {
    let mut path = dirs::home_dir().unwrap_or_else(|| PathBuf::from("."));
    path.push(".cam-desktop");
    fs::create_dir_all(&path).ok();
    path.push("window-state.json");
    path
}

#[allow(dead_code)]
pub fn load_window_state() -> Option<WindowState> {
    let path = state_path();
    if path.exists() {
        let data = fs::read_to_string(&path).ok()?;
        serde_json::from_str(&data).ok()
    } else {
        None
    }
}

#[allow(dead_code)]
pub fn save_window_state(state: &WindowState) -> Result<(), std::io::Error> {
    let path = state_path();
    let data = serde_json::to_string_pretty(state).map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;
    fs::write(path, data)
}
