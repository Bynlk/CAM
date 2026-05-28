pub const MAX_SIZE: usize = 32 * 1024; // 32KB

pub fn truncate(text: &str) -> (String, bool) {
    if text.len() <= MAX_SIZE {
        (text.to_string(), false)
    } else {
        // Find the nearest char boundary at or before MAX_SIZE
        let mut end = MAX_SIZE;
        while !text.is_char_boundary(end) {
            end -= 1;
        }
        (text[..end].to_string(), true)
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_truncate_ascii() {
        let short = "hello";
        let (result, truncated) = truncate(short);
        assert_eq!(result, "hello");
        assert!(!truncated);
    }

    #[test]
    fn test_truncate_long_ascii() {
        let long = "A".repeat(40000);
        let (result, truncated) = truncate(&long);
        assert_eq!(result.len(), MAX_SIZE);
        assert!(truncated);
    }

    #[test]
    fn test_truncate_multibyte_boundary() {
        // Chinese chars are 3 bytes each. MAX_SIZE = 32768
        // 32768 / 3 = 10922.67 — so 32768 is NOT a char boundary
        let chinese = "中".repeat(12000); // 36000 bytes
        let (result, truncated) = truncate(&chinese);
        assert!(truncated);
        // Verify result is valid UTF-8
        assert!(std::str::from_utf8(result.as_bytes()).is_ok());
        // Verify result length <= MAX_SIZE
        assert!(result.len() <= MAX_SIZE);
    }
}
