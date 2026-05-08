# Antislop

Antislop helps you stay focused during work sessions: the timer tracks the task, the checklist defines the work, and app/site rules warn you when the active window does not belong to the current task.

## Installation

1. Download the latest Windows setup installer from GitHub Releases.
2. Run the installer.
3. Choose installation for the current user or for all users.
4. Change the installation folder if needed.
5. Finish installation and start Antislop.

Start with Windows is off by default. You can enable it in the app settings.

## First Launch

On first launch, the app only asks for a language: `Русский` or `English`. After that it shows a logo loading screen and a short onboarding carousel.

The onboarding covers:

1. Create a task and set focus duration.
2. Add todo items when the task has concrete steps.
3. Start the timer and work in allowed apps or sites.
4. Check off todo items in the Timer tab.
5. Test system notifications.

If notifications do not appear, open Windows Settings -> System -> Notifications and turn Notifications on.

Language, theme, and onboarding completion are saved automatically. Future launches open the main app directly.

## Tasks

Tasks are created in the `Tasks and rules` tab. A task can include:

- title;
- work hours and minutes;
- break count;
- break duration;
- lunch break;
- todo checklist;
- notes;
- task-specific app and site rules.

Task templates save time, breaks, lunch, todo, and local rules. When a task is created from a template, todo items are copied as new unchecked items.

## Todo Checklist

Todo items can be added during task creation, in the selected task editor, and directly in the Timer tab.

When the active task has todo items:

- the regular `Stop` button is hidden;
- the task is completed when every todo item is checked;
- items can be added, deleted, renamed, and checked while the session is running.

When there are no todo items, the regular `Stop` button remains available and timer-based completion works as before.

If the timer reaches zero while some todo items are still unchecked, Antislop shows a decision panel: extend by 15 minutes, enter a custom extension, or finish the task anyway.

## App And Site Rules

Antislop watches the active Windows window. For browsers, it tries to read the active tab address through Windows UI Automation.

There are global rules and selected-task rules:

- allowed apps;
- blocked apps;
- allowed sites;
- blocked sites.

If the active window does not match the current task rules, Antislop sends a notification and can minimize the distracting window when that option is enabled.

## Breaks

Each task can define short breaks and their duration. Lunch is enabled separately. If a break is not available yet, the app sends a notification. When a break or lunch ends, Antislop sends a system notification.

## Activity Log

The log in `Tasks and rules` shows the latest three events. Stored history remains bounded, but the visible list does not grow forever. `Clear log` is placed next to the log heading and clears events immediately.

## Settings

The `Settings` tab includes:

- interface language: Russian or English;
- theme: dark or light white/sea-blue;
- Start with Windows;
- update checking.

The light theme uses the white icon set. The dark theme uses the default icon set.

## Notifications

System notifications are sent by Antislop. The notification title follows the selected language: `Антислоп` for Russian and `Antislop` for English. The notification icon follows the current theme.

If notifications do not work:

1. Open Windows Settings.
2. Go to System -> Notifications.
3. Turn Notifications on.
4. Check that Focus assist / Do not disturb is not blocking notifications.
5. Run the notification test again or restart the app.

## Start With Windows

Autostart is off by default. Enable `Start with Windows` in Settings to launch Antislop after sign-in. The state is read from the system autostart API and is independent of task data.

## Updates

Antislop checks for updates on startup and manually from Settings. Updates are read from GitHub Releases in `shiza2xx/focusantislop`.

Tasks, rules, language, and theme are stored in app user data and survive updates.

Each release needs:

- Windows installer/update artifacts;
- `.sig` signatures;
- `latest.json` for the Tauri updater.

## Local Build

Requirements:

- Windows;
- Node.js;
- Rust;
- Tauri prerequisites;
- NSIS in PATH for installer builds.

Commands:

```powershell
npm install
npx tsc --noEmit
npm run build
cargo check --manifest-path src-tauri/Cargo.toml
$env:TAURI_SIGNING_PRIVATE_KEY_PATH=".tauri\antislop.key"
npm run tauri -- build
```

The installer is created in `src-tauri/target/release/bundle/nsis/`.

To prepare the updater manifest:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/create-latest-json.ps1
```

Upload `Antislop_0.1.0_x64-setup.exe`, `Antislop_0.1.0_x64-setup.exe.sig`, and the generated `latest.json` to the GitHub Release.

## Troubleshooting

- Notifications do not appear: enable Windows Settings -> System -> Notifications -> On.
- Browser site is not detected: some browsers or pages hide the address bar from UI Automation; add a rule by window title or app instead.
- Distracting windows are not minimized: verify that minimization is enabled and that the target window is not running with higher administrator privileges.
- Autostart does not enable: start the app normally and toggle the Settings checkbox again.
- Updates are not found: check that the GitHub Release has `latest.json` and signed artifacts.
