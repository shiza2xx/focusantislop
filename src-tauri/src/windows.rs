#![cfg(windows)]

use std::collections::HashSet;
use std::ffi::OsString;
use std::os::windows::ffi::OsStringExt;
use std::path::PathBuf;

use crate::models::ProcessInfo;

use windows::core::{PWSTR, VARIANT};
use windows::Win32::Foundation::{CloseHandle, HWND, MAX_PATH, RECT, RPC_E_CHANGED_MODE};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_INPROC_SERVER,
    COINIT_APARTMENTTHREADED,
};
use windows::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
};
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::Accessibility::{
    CUIAutomation, IUIAutomation, IUIAutomationValuePattern, TreeScope_Descendants,
    UIA_ControlTypePropertyId, UIA_EditControlTypeId, UIA_ValuePatternId,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GetForegroundWindow, GetWindowRect, GetWindowTextLengthW, GetWindowTextW,
    GetWindowThreadProcessId, IsIconic, IsWindow, SetCursorPos, SetForegroundWindow, ShowWindow,
    SW_MINIMIZE, SW_RESTORE,
};

pub struct ForegroundWindow {
    pub hwnd: HWND,
    pub process_id: u32,
    pub process_name: String,
    pub process_path: String,
    pub window_title: String,
}

pub fn foreground_window() -> Option<ForegroundWindow> {
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.0.is_null() {
            return None;
        }

        let mut process_id = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut process_id));
        let process_path = process_path(process_id).unwrap_or_default();
        let process_name = PathBuf::from(&process_path)
            .file_name()
            .map(|name| name.to_string_lossy().to_string())
            .unwrap_or_default();
        let window_title = window_text(hwnd);

        Some(ForegroundWindow {
            hwnd,
            process_id,
            process_name,
            process_path,
            window_title,
        })
    }
}

pub fn minimize_window(hwnd: HWND) -> bool {
    unsafe {
        if hwnd.0.is_null() || IsIconic(hwnd).as_bool() {
            return false;
        }
        ShowWindow(hwnd, SW_MINIMIZE).as_bool()
    }
}

pub fn hwnd_to_raw(hwnd: HWND) -> isize {
    hwnd.0 as isize
}

fn hwnd_from_raw(raw: isize) -> HWND {
    HWND(raw as *mut core::ffi::c_void)
}

pub fn is_window_alive_raw(raw: isize) -> bool {
    unsafe {
        if raw == 0 {
            return false;
        }
        IsWindow(hwnd_from_raw(raw)).as_bool()
    }
}

pub fn focus_window_raw(raw: isize) -> bool {
    unsafe {
        if !is_window_alive_raw(raw) {
            return false;
        }

        let hwnd = hwnd_from_raw(raw);
        let _ = ShowWindow(hwnd, SW_RESTORE);
        SetForegroundWindow(hwnd).as_bool()
    }
}

pub fn center_cursor_on_window_raw(raw: isize) -> bool {
    unsafe {
        if !is_window_alive_raw(raw) {
            return false;
        }

        let hwnd = hwnd_from_raw(raw);
        let mut rect = RECT::default();
        if GetWindowRect(hwnd, &mut rect).is_err() {
            return false;
        }

        let x = rect.left + ((rect.right - rect.left) / 2);
        let y = rect.top + ((rect.bottom - rect.top) / 2);
        SetCursorPos(x, y).is_ok()
    }
}

pub fn browser_url_from_ui_automation(hwnd: HWND) -> Option<String> {
    unsafe {
        if hwnd.0.is_null() {
            return None;
        }

        let init = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let should_uninitialize = init.is_ok();
        if init.is_err() && init != RPC_E_CHANGED_MODE {
            return None;
        }

        let result = browser_url_from_ui_automation_inner(hwnd);
        if should_uninitialize {
            CoUninitialize();
        }
        result
    }
}

unsafe fn browser_url_from_ui_automation_inner(hwnd: HWND) -> Option<String> {
    let automation: IUIAutomation =
        CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER).ok()?;
    let root = automation.ElementFromHandle(hwnd).ok()?;
    let control_type = VARIANT::from(UIA_EditControlTypeId.0);
    let edit_condition = automation
        .CreatePropertyCondition(UIA_ControlTypePropertyId, &control_type)
        .ok()?;
    let elements = root.FindAll(TreeScope_Descendants, &edit_condition).ok()?;
    let len = elements.Length().ok()?.min(32);

    for index in 0..len {
        let Ok(element) = elements.GetElement(index) else {
            continue;
        };
        let pattern = element
            .GetCurrentPatternAs::<IUIAutomationValuePattern>(UIA_ValuePatternId)
            .ok();
        let Some(pattern) = pattern else {
            continue;
        };
        let Ok(value) = pattern.CurrentValue() else {
            continue;
        };
        let value = value.to_string();
        if let Some(url) = normalize_browser_url(&value) {
            return Some(url);
        }
    }

    None
}

fn normalize_browser_url(raw: &str) -> Option<String> {
    let value = raw.trim();
    if value.is_empty() || value.contains(char::is_whitespace) {
        return None;
    }

    let lower = value.to_lowercase();
    if lower.starts_with("http://")
        || lower.starts_with("https://")
        || lower.starts_with("chrome://")
        || lower.starts_with("edge://")
        || lower.starts_with("brave://")
        || lower.starts_with("about:")
    {
        return Some(value.to_string());
    }

    let host = value
        .split('/')
        .next()
        .unwrap_or_default()
        .split('?')
        .next()
        .unwrap_or_default();
    if (host.contains('.')
        || host.eq_ignore_ascii_case("localhost")
        || host.to_lowercase().starts_with("localhost:"))
        && !host.starts_with('.')
        && !host.ends_with('.')
    {
        return Some(format!("https://{value}"));
    }

    None
}

pub fn list_user_processes() -> Vec<ProcessInfo> {
    unsafe {
        let snapshot = match CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) {
            Ok(handle) => handle,
            Err(_) => return Vec::new(),
        };

        let mut entry = PROCESSENTRY32W::default();
        entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;

        let mut processes = Vec::new();
        if Process32FirstW(snapshot, &mut entry).is_ok() {
            loop {
                let process_id = entry.th32ProcessID;
                let process_name = wide_to_string_z(&entry.szExeFile);
                let process_path = process_path(process_id).unwrap_or_default();

                if is_user_process(&process_name, &process_path) {
                    processes.push(ProcessInfo {
                        process_id,
                        process_name,
                        process_path,
                    });
                }

                if Process32NextW(snapshot, &mut entry).is_err() {
                    break;
                }
            }
        }

        let _ = CloseHandle(snapshot);

        let mut seen = HashSet::new();
        processes.retain(|process| {
            let key = format!(
                "{}|{}",
                process.process_name.to_lowercase(),
                process.process_path.to_lowercase()
            );
            seen.insert(key)
        });
        processes.sort_by(|left, right| {
            left.process_name
                .to_lowercase()
                .cmp(&right.process_name.to_lowercase())
                .then_with(|| {
                    left.process_path
                        .to_lowercase()
                        .cmp(&right.process_path.to_lowercase())
                })
        });
        processes
    }
}

pub fn window_text(hwnd: HWND) -> String {
    unsafe {
        let len = GetWindowTextLengthW(hwnd);
        if len <= 0 {
            return String::new();
        }
        let mut buf = vec![0u16; len as usize + 1];
        let read = GetWindowTextW(hwnd, &mut buf);
        OsString::from_wide(&buf[..read as usize])
            .to_string_lossy()
            .to_string()
    }
}

pub fn process_path(process_id: u32) -> Option<String> {
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, process_id).ok()?;
        if handle.is_invalid() {
            return None;
        }

        let mut buf = vec![0u16; MAX_PATH as usize];
        let mut size = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(buf.as_mut_ptr()),
            &mut size,
        )
        .is_ok();
        let _ = CloseHandle(handle);
        if !ok || size == 0 {
            return None;
        }

        Some(
            OsString::from_wide(&buf[..size as usize])
                .to_string_lossy()
                .to_string(),
        )
    }
}

fn wide_to_string_z(value: &[u16]) -> String {
    let end = value
        .iter()
        .position(|item| *item == 0)
        .unwrap_or(value.len());
    OsString::from_wide(&value[..end])
        .to_string_lossy()
        .to_string()
}

fn is_user_process(process_name: &str, process_path: &str) -> bool {
    let name = process_name.trim().to_lowercase();
    if name.is_empty() || SYSTEM_PROCESS_NAMES.contains(&name.as_str()) {
        return false;
    }

    let path = process_path.trim().to_lowercase();
    if path.is_empty() {
        return true;
    }

    !(path.starts_with(r"c:\windows\")
        || path.contains(r"\windows\system32\")
        || path.contains(r"\windows\syswow64\")
        || path.contains(r"\windows\winsxs\"))
}

const SYSTEM_PROCESS_NAMES: &[&str] = &[
    "aggregatorhost.exe",
    "audiodg.exe",
    "backgroundtaskhost.exe",
    "conhost.exe",
    "csrss.exe",
    "ctfmon.exe",
    "dllhost.exe",
    "dwm.exe",
    "fontdrvhost.exe",
    "idle",
    "lsass.exe",
    "memory compression",
    "msmpeng.exe",
    "registry",
    "runtimebroker.exe",
    "searchfilterhost.exe",
    "searchhost.exe",
    "searchindexer.exe",
    "searchprotocolhost.exe",
    "securityhealthservice.exe",
    "services.exe",
    "sgrmbroker.exe",
    "sihost.exe",
    "smartscreen.exe",
    "smss.exe",
    "spoolsv.exe",
    "startmenuexperiencehost.exe",
    "svchost.exe",
    "system",
    "system idle process",
    "taskhostw.exe",
    "trustedinstaller.exe",
    "userinit.exe",
    "werfault.exe",
    "wininit.exe",
    "winlogon.exe",
    "wlanext.exe",
    "wmiadap.exe",
    "wmiprvse.exe",
];
