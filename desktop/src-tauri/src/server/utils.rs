const MAX_SIZE: usize = 32 * 1024; // 32KB

pub struct TruncateResult {
    pub text: String,
    pub truncated: bool,
}

pub fn truncate(text: &str) -> TruncateResult {
    if text.is_empty() {
        return TruncateResult {
            text: String::new(),
            truncated: false,
        };
    }
    if text.len() <= MAX_SIZE {
        TruncateResult {
            text: text.to_string(),
            truncated: false,
        }
    } else {
        TruncateResult {
            text: format!("{}{}", &text[..MAX_SIZE], "\n... [truncated]"),
            truncated: true,
        }
    }
}

/// Get LAN IP address for display to user (phone connection)
pub fn get_lan_ip() -> String {
    let socket = std::net::UdpSocket::bind("0.0.0.0:0");
    if let Ok(s) = socket {
        let _ = s.connect("8.8.8.8:80");
        if let Ok(addr) = s.local_addr() {
            return addr.ip().to_string();
        }
    }
    "127.0.0.1".to_string()
}
