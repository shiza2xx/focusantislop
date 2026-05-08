use std::sync::{Mutex, RwLock};

use crate::models::MonitorPolicy;

#[derive(Clone, Debug)]
pub struct LastWorkWindow {
    pub hwnd: isize,
    pub process_name: String,
    pub process_path: String,
    pub window_title: String,
    pub updated_at: std::time::Instant,
}

pub struct AppShared {
    pub policy: RwLock<Option<MonitorPolicy>>,
    pub runtime: Mutex<MonitorRuntime>,
}

impl AppShared {
    pub fn new() -> Self {
        Self {
            policy: RwLock::new(None),
            runtime: Mutex::new(MonitorRuntime::new()),
        }
    }
}

pub struct MonitorRuntime {
    pub last_signature: Option<String>,
    pub last_warned_signature: Option<String>,
    pub last_warned_at: Option<std::time::Instant>,
    pub distraction_signature: Option<String>,
    pub distraction_started_at: Option<std::time::Instant>,
    pub own_process_name: String,
    pub active_task_id: Option<String>,
    pub last_work_window: Option<LastWorkWindow>,
}

impl MonitorRuntime {
    pub fn new() -> Self {
        let own_process_name = std::env::current_exe()
            .ok()
            .and_then(|path| {
                path.file_name()
                    .map(|name| name.to_string_lossy().to_string())
            })
            .unwrap_or_else(|| "focus-guard.exe".to_string());

        Self {
            last_signature: None,
            last_warned_signature: None,
            last_warned_at: None,
            distraction_signature: None,
            distraction_started_at: None,
            own_process_name,
            active_task_id: None,
            last_work_window: None,
        }
    }
}

pub fn runtime_data_dir() -> std::path::PathBuf {
    let base = std::env::var_os("LOCALAPPDATA")
        .map(std::path::PathBuf::from)
        .or_else(|| std::env::var_os("TEMP").map(std::path::PathBuf::from))
        .unwrap_or_else(|| std::env::current_dir().unwrap_or_default());
    base.join("FocusGuard")
}
