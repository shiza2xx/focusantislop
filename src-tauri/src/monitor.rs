use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_notification::NotificationExt;

use crate::models::{ActivitySnapshot, DistractionEvent, MonitorPolicy, SessionEvent};
use crate::shared::{AppShared, LastWorkWindow};

static LIGHT_NOTIFICATION_THEME: AtomicBool = AtomicBool::new(false);
static RUSSIAN_NOTIFICATION_LANGUAGE: AtomicBool = AtomicBool::new(false);

pub fn set_notification_theme(theme: &str) {
    LIGHT_NOTIFICATION_THEME.store(theme == "light", Ordering::Relaxed);
}

pub fn set_notification_language(language: &str) {
    RUSSIAN_NOTIFICATION_LANGUAGE.store(language == "ru", Ordering::Relaxed);
}

#[cfg(windows)]
use crate::windows::{
    browser_url_from_ui_automation, center_cursor_on_window_raw, focus_window_raw,
    foreground_window, hwnd_to_raw, is_window_alive_raw, minimize_window,
};

pub fn spawn_monitor_loop(app: AppHandle, shared: std::sync::Arc<AppShared>) {
    std::thread::spawn(move || loop {
        poll_once(&app, &shared);
        std::thread::sleep(Duration::from_millis(250));
    });
}

pub fn current_activity_snapshot(shared: &std::sync::Arc<AppShared>) -> Option<ActivitySnapshot> {
    #[cfg(windows)]
    {
        let policy = shared
            .policy
            .read()
            .expect("policy lock")
            .clone()
            .unwrap_or_default();
        let active = foreground_window()?;
        let own_process_name = shared
            .runtime
            .lock()
            .expect("runtime lock")
            .own_process_name
            .clone();
        let is_browser = policy
            .browser_processes
            .iter()
            .any(|browser| browser.eq_ignore_ascii_case(&active.process_name));
        let browser_url = if is_browser {
            browser_url_from_ui_automation(active.hwnd)
        } else {
            None
        };

        let decision = if active.process_name.eq_ignore_ascii_case(&own_process_name) {
            Decision {
                allowed: true,
                reason: Some("Окно Focus Guard".to_string()),
            }
        } else {
            evaluate(
                &policy,
                &active.process_name,
                &active.process_path,
                &active.window_title,
                browser_url.as_deref(),
            )
        };
        let browser_name = is_browser.then_some(active.process_name.clone());

        Some(ActivitySnapshot {
            app_name: active.process_name,
            process_path: active.process_path,
            window_title: active.window_title,
            url: browser_url,
            browser: browser_name,
            allowed: decision.allowed,
            reason: decision.reason,
            updated_at: now_ms(),
        })
    }

    #[cfg(not(windows))]
    {
        let _ = shared;
        None
    }
}

fn poll_once(app: &AppHandle, shared: &std::sync::Arc<AppShared>) {
    let policy = shared
        .policy
        .read()
        .expect("policy lock")
        .clone()
        .unwrap_or_default();

    #[cfg(windows)]
    {
        if let Some(active) = foreground_window() {
            let own_process_name = shared
                .runtime
                .lock()
                .expect("runtime lock")
                .own_process_name
                .clone();
            let is_browser = policy
                .browser_processes
                .iter()
                .any(|browser| browser.eq_ignore_ascii_case(&active.process_name));
            let browser_url = if is_browser {
                browser_url_from_ui_automation(active.hwnd)
            } else {
                None
            };

            let decision = if active.process_name.eq_ignore_ascii_case(&own_process_name) {
                Decision {
                    allowed: true,
                    reason: Some("Окно Focus Guard".to_string()),
                }
            } else {
                evaluate(
                    &policy,
                    &active.process_name,
                    &active.process_path,
                    &active.window_title,
                    browser_url.as_deref(),
                )
            };
            let snapshot = ActivitySnapshot {
                app_name: active.process_name.clone(),
                process_path: active.process_path.clone(),
                window_title: active.window_title.clone(),
                url: browser_url.clone(),
                browser: is_browser.then_some(active.process_name.clone()),
                allowed: decision.allowed,
                reason: decision.reason.clone(),
                updated_at: now_ms(),
            };
            let _ = app.emit("focusguard:activity", snapshot);

            let mut runtime = shared.runtime.lock().expect("runtime lock");
            if runtime.active_task_id != policy.active_task_id {
                runtime.active_task_id = policy.active_task_id.clone();
                runtime.last_work_window = None;
                runtime.distraction_signature = None;
                runtime.distraction_started_at = None;
                runtime.last_warned_signature = None;
                runtime.last_warned_at = None;
            }

            let signature = format!(
                "{}|{}|{}",
                active.process_name,
                browser_url.clone().unwrap_or_default(),
                active.window_title
            );
            runtime.last_signature = Some(signature.clone());
            let active_hwnd = hwnd_to_raw(active.hwnd);
            let is_own_window = active
                .process_name
                .eq_ignore_ascii_case(&runtime.own_process_name);

            if !policy.focus_active {
                runtime.last_work_window = None;
            } else if decision.allowed && !is_own_window {
                runtime.last_work_window = Some(LastWorkWindow {
                    hwnd: active_hwnd,
                    process_name: active.process_name.clone(),
                    process_path: active.process_path.clone(),
                    window_title: active.window_title.clone(),
                    updated_at: Instant::now(),
                });
            }

            if policy.focus_active && !decision.allowed {
                let delay = Duration::from_secs(policy.distraction_delay_seconds.min(60));
                let started_at = if runtime.distraction_signature.as_ref() == Some(&signature) {
                    runtime.distraction_started_at.unwrap_or_else(Instant::now)
                } else {
                    let now = Instant::now();
                    runtime.distraction_signature = Some(signature.clone());
                    runtime.distraction_started_at = Some(now);
                    runtime.last_warned_signature = None;
                    runtime.last_warned_at = None;
                    now
                };

                if started_at.elapsed() < delay {
                    return;
                }

                let elapsed_ok = runtime
                    .last_warned_at
                    .map(|instant| instant.elapsed() >= Duration::from_secs(20))
                    .unwrap_or(true);
                let should_warn = runtime
                    .last_warned_signature
                    .as_ref()
                    .map(|value| value != &signature)
                    .unwrap_or(true)
                    || elapsed_ok;

                if should_warn {
                    let minimized = if policy.minimize_on_distract {
                        minimize_window(active.hwnd)
                    } else {
                        false
                    };
                    if let Some(work_window) = runtime.last_work_window.clone() {
                        if work_window.hwnd == active_hwnd || !is_window_alive_raw(work_window.hwnd)
                        {
                            runtime.last_work_window = None;
                        } else if focus_window_raw(work_window.hwnd) {
                            let _ = center_cursor_on_window_raw(work_window.hwnd);
                        }
                    }
                    notify(
                        app,
                        &active.process_name,
                        decision.reason.as_deref().unwrap_or("Вернись к задаче"),
                    );
                    let event = DistractionEvent {
                        id: format!("d_{}", now_ms()),
                        app_name: active.process_name.clone(),
                        process_path: active.process_path.clone(),
                        window_title: active.window_title.clone(),
                        url: browser_url.clone(),
                        reason: decision
                            .reason
                            .clone()
                            .unwrap_or_else(|| "Нет в разрешённых правилах".to_string()),
                        minimized,
                        when: now_ms(),
                    };
                    let _ = app.emit("focusguard:distraction", event);
                    let session = SessionEvent {
                        id: format!("s_{}", now_ms()),
                        kind: "distraction".to_string(),
                        title: active.process_name.clone(),
                        detail: decision
                            .reason
                            .clone()
                            .unwrap_or_else(|| "Нет в разрешённых правилах".to_string()),
                        when: now_ms(),
                    };
                    let _ = app.emit("focusguard:session", session);
                    runtime.last_warned_signature = Some(signature);
                    runtime.last_warned_at = Some(Instant::now());
                }
            } else {
                runtime.distraction_signature = None;
                runtime.distraction_started_at = None;
                runtime.last_warned_signature = None;
                runtime.last_warned_at = None;
            }
        }
    }
}

struct Decision {
    allowed: bool,
    reason: Option<String>,
}

fn evaluate(
    policy: &MonitorPolicy,
    app_name: &str,
    process_path: &str,
    window_title: &str,
    url: Option<&str>,
) -> Decision {
    let app_name_l = app_name.to_lowercase();
    let process_path_l = process_path.to_lowercase();
    let window_title_l = window_title.to_lowercase();
    let url_l = url.unwrap_or("").to_lowercase();

    if matches_site_context(&policy.global_block_sites, &url_l, &window_title_l)
        || matches_site_context(&policy.task_block_sites, &url_l, &window_title_l)
    {
        return Decision {
            allowed: false,
            reason: Some("Сайт совпал с запрещённым правилом".to_string()),
        };
    }

    if policy
        .global_allow_apps
        .iter()
        .chain(policy.task_allow_apps.iter())
        .any(|rule| matches_app_rule(rule, &app_name_l) || matches_app_rule(rule, &process_path_l))
    {
        return Decision {
            allowed: true,
            reason: Some("Приложение разрешено".to_string()),
        };
    }

    if matches_site_context(&policy.global_allow_sites, &url_l, &window_title_l)
        || matches_site_context(&policy.task_allow_sites, &url_l, &window_title_l)
    {
        return Decision {
            allowed: true,
            reason: Some("Сайт разрешён".to_string()),
        };
    }

    Decision {
        allowed: false,
        reason: Some("Приложение или сайт не разрешены".to_string()),
    }
}

fn matches_site_context(rules: &[String], url: &str, window_title: &str) -> bool {
    matches_rule(rules, url) || matches_title_rule(rules, window_title)
}

fn matches_rule(rules: &[String], value: &str) -> bool {
    let value = value.trim().to_lowercase();
    rules.iter().any(|rule| {
        let normalized = rule.trim().to_lowercase();
        if normalized.is_empty() {
            return false;
        }
        if normalized.contains("://") || normalized.contains('/') {
            value.contains(&normalized)
        } else if normalized.contains('.') {
            let host = extract_host(&value);
            host == normalized || host.ends_with(&format!(".{}", normalized))
        } else {
            value.contains(&normalized)
        }
    })
}

fn matches_title_rule(rules: &[String], title: &str) -> bool {
    let title = title.trim().to_lowercase();
    if title.is_empty() {
        return false;
    }

    rules.iter().any(|rule| {
        let normalized = rule.trim().to_lowercase();
        if normalized.is_empty() {
            return false;
        }

        if normalized.contains('.') {
            domain_keyword(&normalized)
                .filter(|keyword| keyword.len() >= 4)
                .map(|keyword| title.contains(&keyword))
                .unwrap_or(false)
        } else {
            title.contains(&normalized)
        }
    })
}

fn domain_keyword(rule: &str) -> Option<String> {
    let host = if let Ok(parsed) = url::Url::parse(rule) {
        parsed.host_str()?.to_string()
    } else {
        rule.split("://")
            .last()
            .unwrap_or(rule)
            .split('/')
            .next()
            .unwrap_or_default()
            .split('?')
            .next()
            .unwrap_or_default()
            .split('#')
            .next()
            .unwrap_or_default()
            .split(':')
            .next()
            .unwrap_or_default()
            .to_string()
    };

    let labels: Vec<&str> = host
        .split('.')
        .filter(|label| !label.is_empty() && *label != "www" && *label != "m")
        .collect();
    if labels.is_empty() {
        None
    } else if labels.len() >= 2 {
        Some(labels[labels.len() - 2].to_string())
    } else {
        Some(labels[0].to_string())
    }
}

fn matches_app_rule(rule: &str, value: &str) -> bool {
    let normalized = rule.trim().to_lowercase();
    if normalized.is_empty() {
        return false;
    }
    value.to_lowercase().contains(&normalized)
}

fn extract_host(value: &str) -> String {
    if let Ok(parsed) = url::Url::parse(value) {
        parsed.host_str().unwrap_or_default().to_string()
    } else {
        value.split('/').next().unwrap_or_default().to_string()
    }
}

fn notify(app: &AppHandle, app_name: &str, reason: &str) {
    let template = NOTIFICATION_TEMPLATES[(now_ms() as usize) % NOTIFICATION_TEMPLATES.len()];
    let mut builder = app
        .notification()
        .builder()
        .title(notification_title())
        .body(&format!("{template}\n{app_name}: {reason}"));

    if let Some(icon) = notification_icon_path(app) {
        builder = builder.icon(icon);
    }

    let _ = builder.show();
}

pub fn notify_session_event(app: &AppHandle, kind: &str) {
    if kind == "break-unavailable" {
        notify_break_unavailable(app);
        return;
    }

    let templates = if kind == "lunch-ended" {
        LUNCH_END_TEMPLATES
    } else {
        BREAK_END_TEMPLATES
    };
    let template = templates[(now_ms() as usize) % templates.len()];
    let title = if kind == "lunch-ended" {
        "Обед закончился"
    } else {
        "Перерыв закончился"
    };

    let mut builder = app
        .notification()
        .builder()
        .title(format!("{} - {title}", notification_title()))
        .body(template);

    if let Some(icon) = notification_icon_path(app) {
        builder = builder.icon(icon);
    }

    let _ = builder.show();
}

fn notify_break_unavailable(app: &AppHandle) {
    let template =
        BREAK_UNAVAILABLE_TEMPLATES[(now_ms() as usize) % BREAK_UNAVAILABLE_TEMPLATES.len()];
    let mut builder = app
        .notification()
        .builder()
        .title(notification_title())
        .body(template);

    if let Some(icon) = notification_icon_path(app) {
        builder = builder.icon(icon);
    }

    let _ = builder.show();
}

pub fn notify_test_event(app: &AppHandle, language: &str) {
    let body = if language == "ru" {
        "Уведомления Antislop работают."
    } else {
        "Antislop notifications are working."
    };
    let mut builder = app
        .notification()
        .builder()
        .title(notification_title())
        .body(body);

    if let Some(icon) = notification_icon_path(app) {
        builder = builder.icon(icon);
    }

    let _ = builder.show();
}

fn notification_title() -> &'static str {
    if RUSSIAN_NOTIFICATION_LANGUAGE.load(Ordering::Relaxed) {
        "Антислоп"
    } else {
        "Antislop"
    }
}

fn notification_icon_path(app: &AppHandle) -> Option<String> {
    let relative = if LIGHT_NOTIFICATION_THEME.load(Ordering::Relaxed) {
        ["icons", "white", "icon.ico"]
    } else {
        ["icons", "", "icon.ico"]
    };

    let bundled_icon = app.path().resource_dir().ok().and_then(|resource_dir| {
        let path = if relative[1].is_empty() {
            resource_dir.join(relative[0]).join(relative[2])
        } else {
            resource_dir
                .join(relative[0])
                .join(relative[1])
                .join(relative[2])
        };
        path.exists().then_some(path)
    });
    if let Some(path) = bundled_icon {
        return Some(path.to_string_lossy().to_string());
    }

    let dev_icon = if relative[1].is_empty() {
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join(relative[0])
            .join(relative[2])
    } else {
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join(relative[0])
            .join(relative[1])
            .join(relative[2])
    };
    dev_icon
        .exists()
        .then(|| dev_icon.to_string_lossy().to_string())
}

const NOTIFICATION_TEMPLATES: &[&str] = &[
    "Эй! Перерыв еще не начался, хватит заниматься хуйней!",
    "Ты вообще-то делом должен быть занят.",
    "Вернись к задаче. Сейчас не время расползаться по вкладкам.",
    "Фокус-сессия идет. Закрывай лишнее и продолжай.",
    "Это окно не в белом списке. Назад к работе.",
    "Не сливай блок фокуса. Вернись к задаче.",
    "Проверка дисциплины: ты ушел не туда.",
    "Рабочий таймер активен. Лишнее окно пора закрыть.",
    "Сначала задача, потом развлечения.",
    "Сессия еще не закончилась. Держи фокус.",
];

const BREAK_END_TEMPLATES: &[&str] = &[
    "Перерыв закончился. Возвращайся к работе.",
    "Хватит отдыхать, фокус ждет.",
    "Пауза закрыта. Продолжаем задачу.",
    "Время перерыва вышло. Назад в рабочий режим.",
    "Достаточно передышки, возвращайся к делу.",
    "Перерыв завершен. Открой рабочее окно.",
];

const LUNCH_END_TEMPLATES: &[&str] = &[
    "Обед закончился. Возвращайся к работе.",
    "Пора обратно в фокус, обеденный слот закрыт.",
    "Обед завершен. Продолжаем задачу.",
    "Время обеда вышло. Назад к делу.",
    "Еда подождет, задача уже нет.",
    "Обеденный перерыв закончился. Возвращайся в рабочий режим.",
];

const BREAK_UNAVAILABLE_TEMPLATES: &[&str] = &[
    "Отдыхать еще рано, ты только начал работать.",
    "Перерыв пока недоступен. Сначала набери нормальный фокус.",
    "Не сейчас. До отдыха нужно еще поработать.",
    "Обед или перерыв пока рано. Вернись к задаче.",
    "Сначала рабочий блок, потом отдых.",
    "Кнопка отдыха заблокирована: фокус еще не отработан.",
];

fn now_ms() -> u64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_millis() as u64)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn domain_rule_matches_browser_title_when_url_is_missing() {
        assert!(matches_site_context(
            &["youtube.com".to_string()],
            "",
            "Some video title - YouTube - Google Chrome"
        ));
    }

    #[test]
    fn blocked_site_overrides_allowed_browser_app() {
        let mut policy = MonitorPolicy::default();
        policy.global_allow_apps = vec!["chrome.exe".to_string()];
        policy.global_block_sites = vec!["youtube.com".to_string()];

        let decision = evaluate(
            &policy,
            "chrome.exe",
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            "Some video title - YouTube - Google Chrome",
            None,
        );

        assert!(!decision.allowed);
    }
}
