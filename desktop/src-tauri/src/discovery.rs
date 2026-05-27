use mdns_sd::{ServiceDaemon, ServiceEvent};
use std::time::Duration;

#[allow(dead_code)]
pub fn discover_cam_server(timeout_secs: u64) -> Option<String> {
    let mdns = ServiceDaemon::new().ok()?;
    let receiver = mdns.browse("_cam._tcp.local").ok()?;

    let deadline = std::time::Instant::now() + Duration::from_secs(timeout_secs);

    while std::time::Instant::now() < deadline {
        if let Ok(event) = receiver.recv_timeout(Duration::from_millis(500)) {
            if let ServiceEvent::ServiceResolved(info) = event {
                let host = info.get_addresses().iter().next()?;
                let port = info.get_port();
                return Some(format!("http://{}:{}", host, port));
            }
        }
    }
    None
}
