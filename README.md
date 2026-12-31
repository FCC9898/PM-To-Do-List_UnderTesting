# Daylist 日序

English | [繁體中文](README.zh-TW.md)

Daylist is a bilingual task manager for Windows and the web. Turn meeting notes into action items, track owners and deadlines, and schedule up to three reminders per task. Completing work also helps a companion level up. This guide covers **1.23.0**.

## Appearance

Choose **Light**, **Dark** or **System** in the sidebar. The moon or sun in the top bar switches directly between light and dark. Your choice is saved locally and also applies to the Windows quick entry window.

## Switch languages

Choose **English** or **繁體中文** in the top bar. Daylist starts in Traditional Chinese and saves the preference on this device or browser. The interface changes immediately, including the PM assistant and companions. Switching keeps draft text, reminder times and saved tasks intact. Your own list names and task content stay in their original language.

The Windows tray, quick entry and desktop alerts follow your preference. Previously scheduled web push messages may retain their original wording. Speech recognition uses the selected locale. Automatic time parsing still uses Chinese rules. The Flutter preview is maintained separately.

## Choose your edition

| Edition | Storage and reminders | Getting started |
| --- | --- | --- |
| Windows 10/11 x64 | Local SQLite database and native notifications | Run `Daylist-Setup.exe` or extract the entire portable ZIP and open `Daylist.exe`. |
| Installable web app (PWA) | Separate data per browser or installed app. Web Push needs a running server. | Start locally on Windows or deploy over HTTPS for iPhone. |
| [Flutter preview](native/README.md) | Separate Windows and iOS preview with optional manual private sync | Follow the preview instructions. Verify notifications on the target device. |

The desktop and web apps do not automatically share tasks. Install the PWA before entering data. Use a JSON export to move lists, tasks and templates. Restoring replaces the destination data, keeps local notification settings and accepts files up to 4 MB. Git backups cover committed source history only. Export your tasks separately.

## Windows setup and upgrades

Use the full installer to upgrade directly from 1.16. If an older version is still running, save your work, exit Daylist from the system tray and retry. Start the installed copy from the Start menu. The installer takes a snapshot automatically. The desktop app works offline without Node.js.

Upgrade checks cover task summaries, database writes, interface readiness, the tray and scheduling. If startup fails, the installer tries to launch the previous registered version without overwriting current data. A missing previous version or a stalled process may require manual recovery. The uninstaller can retain your tasks.

See the [Windows guide](Windows.txt) and [signing procedure](docs/windows-signing.md). Development builds use a test certificate. Follow your organization's installation policy.

## Plan your day

1. Select **我的清單** (My lists) and use **＋** to create a list. You can rename lists and remove empty ones. On mobile, open the top-left menu first.
2. Enter a task or dictate it with the microphone. Review recognized times before saving. Speech recognition may involve your browser provider. Alternatives include Windows + H and iPhone keyboard dictation.
3. Choose **設定提醒** (Set reminders), select up to three future times in order, then choose **套用** (Apply) and **加入** (Add). Use the pencil beside **常用** to customize templates. Selecting a template immediately creates a task with the selected list and reminder settings.
4. Click a task to edit it. Completing it cancels outstanding reminders. Reopening it schedules only future stages. Recurring tasks create a fresh occurrence with reset subtasks, tracking and snoozes. Remove that occurrence before reopening the previous one.

The last populated reminder acts as the fallback deadline. Optional persistent reminders repeat every ten minutes until acknowledged, snoozed, disabled or completed. Acknowledgment preserves future stages. Snoozes and follow-ups have independent times. Recording a reply ends the waiting state without completing the task.

Windows supports 15-minute snoozes and completion from notifications, quiet hours, morning summaries and optional end-of-day reminders. Use `Ctrl+Shift+Space` for quick entry and `Ctrl+Shift+P` to hide personal lists and companions during screen sharing.

## Project management

- **Today** shows three priorities, overdue work, pending replies and tomorrow's deadlines. Draft a daily report or defer tasks to the next working day.
- **Follow-ups** group work by owner. Default thresholds are 1, 3, 5 and 7 days. Review bilingual drafts before sending them yourself. Record decisions and create follow-up tasks.
- **Project health** scores each of five risk factors once per project, up to 100 points. Adjust weights and thresholds, then expand a risk to inspect tasks. Save rule changes before changing pages.
- **Gantt** shows open work due in the next 14 days, from creation to deadline or final reminder. Select a bar's task label to edit it.
- **Meetings** support splitting multi-line notes, filtering by project, owner and status, tracking blockers and deadline slips, and exporting a color-coded Excel action tracker.
- **Reports** include weekly summaries and bilingual monthly and annual Excel reports based on completion dates. On-time rates include only completed work with explicit deadlines and use current deadlines.

## Outlook and Copilot imports

Daylist does not sign in to Outlook or send email. Use your organization's approved Copilot to create a table from the supplied prompt. Review the content before sharing it. Paste into the import center or press `Ctrl+Shift+V` with Daylist in the foreground when clipboard access is enabled.

The [Excel example](Daylist-Example.xlsx) uses seven columns. Only **Action Item** is required.

| Project | Action Item | Owner | Deadline | Priority | Status | Next Step |
| --- | --- | --- | --- | --- | --- | --- |
| Launch | Confirm test dates | Alex | 2027-01-15 14:00 | High | Open | Ask QA |

Use `YYYY-MM-DD` or `YYYY-MM-DD HH:mm`. Date-only deadlines default to 17:00 local time. Excel imports read the first worksheet. CSV and TSV are supported. Windows and the PWA also read MSG, EML and ICS files. Convert those files to tables for Flutter.

Completed items and likely duplicates are skipped by default. Matching considers project and task name or message and meeting identifiers. Explicit updates retain IDs, history and subtasks. Applying imported reminders resets the three stages using the imported deadline. Completed tasks stay closed.

### Company and enterprise settings

Company mode defaults to on for Windows and Flutter. External AI and voice connections are disabled by default there. Flutter company mode also disables server sync. If web push is active, go online and unsubscribe before enabling company mode in the PWA. Previously transmitted data is retained.

On Windows, enable enterprise mode under **安全與通知** (Security and notifications). It blocks HTTP, HTTPS, FTP and WebSocket requests in Daylist's Electron windows, disables external paths, programmatic clipboard reads, voice input, global shortcuts and animations, and hides task details in notifications. Manual copy, paste and local export remain available. It leaves system firewall settings and other apps unchanged. Disabling enterprise mode keeps company mode enabled.

## Companions

Choose from 18 animal, robot and anime-style companions. They share progress and equipment. Each completed task gives 10 XP and every three completions grant a level. The scarf, star badge and crown unlock after 3, 6 and 9 completions. Evolution forms unlock at 12 and 24. You can switch back to an unlocked form.

Daily quests reset at local midnight. Long-term achievements reward streaks, active days and completed tasks. Each completed record contributes 10 office coins. Toggling the same task does not earn extra coins. Removing records can reduce the balance while purchased items remain available.

Weekly adventures reset on Monday. A task earns the highest applicable value of 1, 3 or 5 steps for ordinary, important or blocked work. A finished project with a dated completion earns 5 more. Reach 20 steps in a week to unlock the sailor hat.

## Run the web app

Install [Node.js 24 or newer](https://nodejs.org/). On Windows, double-click `Start-Windows.cmd` in a writable directory. The first run needs internet access. Alternatively, run these commands from the repository root.

```sh
npm ci
npm start
```

Open [Daylist locally](http://127.0.0.1:3000) in Edge, install it from the browser menu and enable notifications using the bell. Keep the server running, the computer awake and the network connected. Use the same browser and address each time.

### HTTPS deployment for Windows and iPhone

1. Point a domain to an always-on Docker Compose host and open TCP ports 80 and 443. The supplied personal test deployment has no login or rate limits. Restrict gateway access and request rates before exposing it to other users.
2. Create `.env` beside `compose.yaml` using your own domain and contact address.

```dotenv
DOMAIN=todo.example.com
EMAIL=owner@example.com
```

3. Run `docker compose up -d --build` and inspect `docker compose logs gateway` for Caddy certificate issuance. Preserve the `reminders` volume containing SQLite schedules and push keys. Keep databases and secrets out of public directories.
4. On iOS 16.4 or later, open the HTTPS site in Safari, choose Share → Add to Home Screen and enable web app mode if offered. Launch from the Home Screen and grant notification permission. On Windows, install from Edge.

### Verify reminders and protect data

Schedule a test task for 2, 4 and 6 minutes ahead. Close the PWA, stay online and check delivery order. Repeat with another task, completing it online after the first reminder. Verify the other two are canceled. A local test alert alone cannot verify scheduled delivery.

Check Focus settings, notification permissions, connectivity and server availability if alerts are missing. Use **同步並測試** (Sync and test). Push delivery may be delayed and messages already handed to the platform cannot be recalled.

Offline edits are available after the first successful load. Existing schedules may still fire. Reopen online before new reminders are due. Disable notifications online before clearing site data, which deletes local tasks.

The push server stores subscriptions, pending reminder text, IDs and times without additional database encryption. Each device can have 1,500 pending reminders. The server checks every five seconds, retries temporary failures after one minute and discards reminders over an hour late. Avoid time-critical or sensitive use.

## Build and test

Run `npm ci`, then `npm run build:office` to regenerate the local Office tools and license list. Run `npx playwright install chromium webkit` and `npm test`. With `npm start` running, use another terminal for `npm run e2e`. Speech and push tests use mocks. Verify actual notifications on a device.

For an unsigned Windows build, install the desktop dependencies with `npm install --prefix desktop`. Download [Electron 45.8.2 for Windows x64](https://github.com/electron/electron/releases/download/v45.8.2/electron-v45.8.2-win32-x64.zip) and install NSIS 3. Run from the repository root.

```sh
python3 desktop/build.py electron-v45.8.2-win32-x64.zip
python3 desktop/setup.py
python3 tests/setup.py
```

The build checks the Electron archive's SHA-256 digest. The setup test checks the installer CRC and contents. Set `ELECTRON_PATH` and `TEST_UPGRADE=1` before running `node tests/electron-office.js` for the 1.6 storage migration test. Use a clean account or VM for Windows upgrade tests.

### Release history and performance

| Version | Changes |
| --- | --- |
| 1.4–1.7 | Workflows, SQLite migration, Flutter preview, Copilot imports and offline installer upgrades |
| 1.8–1.10.3 | Companion growth, selection, daily quests, signing and Windows resource fixes |
| 1.11–1.12 | Workday scheduling, batch edits, themes, recycle bin, uninstaller and project dashboard |
| 1.13–1.15 | Long-term achievements, equipment, robots and anime companions |
| 1.16 | Upgrade checks, conflict detection, quick-entry recovery and 100-task pages with cross-page search and selection |
| 1.17–1.21 | Enterprise mode, PM assistant, risks, Gantt, performance reports, office and adventures |
| 1.21.1 | Search updates only the task area. Risk details load on demand. Project health shows 15 projects per page. Gantt, follow-ups and decisions show 40 entries per page. Closing dialogs releases their contents. |
| 1.22.0 | English and Traditional Chinese interfaces on Windows and the web |

Run `node tests/language-ui.js`, `node tests/pm-ui.js` and `node tests/stability-ui.js` for interface checks. In a checkout with historical tags, run `node tests/pm-performance.js` and `node tests/wake-performance.js` to reproduce the comparison below. These Mac tests used 3,000 synthetic tasks, half complete, with three reminders each. Search uses the median of 11 runs. Tab timings include synchronous layout and exclude painting.

| Version | Home JS heap MiB | Search ms | Companion ms | Today ms | Risks ms | Gantt ms | Elements after close | Wake calculation ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.16.0 | 3.10 | 12.2 | 13.1 | — | — | — | — | 0.0371 |
| 1.21.0 | 3.14 | 13.0 | 12.9 | 4.5 | 4.8 | 11.2 | 7585 | 0.0352 |
| 1.21.1 | 3.14 | 8.5 | 12.9 | 3.6 | 2.4 | 1.6 | 3059 | 0.0119 |

Windows process memory and CPU still need device testing. Where permitted, run `.\tests\windows\Measure-Daylist.ps1 -Seconds 60` in PowerShell with Daylist open. Compare the home screen, repeated Gantt use and tray idle time. Summed working sets may count shared pages more than once. JavaScript heap size measures only part of process memory.
