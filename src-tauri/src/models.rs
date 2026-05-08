use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct MonitorPolicy {
    pub focus_active: bool,
    pub minimize_on_distract: bool,
    pub distraction_delay_seconds: u64,
    pub active_task_id: Option<String>,
    pub active_task_title: Option<String>,
    pub browser_processes: Vec<String>,
    pub global_allow_apps: Vec<String>,
    pub global_allow_sites: Vec<String>,
    pub global_block_sites: Vec<String>,
    pub task_allow_apps: Vec<String>,
    pub task_allow_sites: Vec<String>,
    pub task_block_sites: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivitySnapshot {
    pub app_name: String,
    pub process_path: String,
    pub window_title: String,
    pub url: Option<String>,
    pub browser: Option<String>,
    pub allowed: bool,
    pub reason: Option<String>,
    pub updated_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DistractionEvent {
    pub id: String,
    pub app_name: String,
    pub process_path: String,
    pub window_title: String,
    pub url: Option<String>,
    pub reason: String,
    pub minimized: bool,
    pub when: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionEvent {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub detail: String,
    pub when: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessInfo {
    pub process_id: u32,
    pub process_name: String,
    pub process_path: String,
}
