use std::sync::{Mutex, MutexGuard};

/// Lock a mutex, recovering from poisoning if necessary.
/// If the mutex is poisoned, logs a warning and recovers the inner value.
pub fn lock_or_recover<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    match m.lock() {
        Ok(guard) => guard,
        Err(e) => {
            tracing::warn!("Mutex poisoned, recovering: {}", e);
            e.into_inner()
        }
    }
}
