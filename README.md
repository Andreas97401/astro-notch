# Astro

Astro puts Claude Code's permission requests (Allow / Deny), the chats that are working, a note when a chat finishes and a small mascot in a bar at the top of your screen. Hover the bar to open it.

This repository is the **Windows preview**. Everything runs on your PC: a small local server on `127.0.0.1` and an Electron window. Nothing is sent anywhere, except the update check described below.

## Install

1. Download `Astro-Windows.zip` from the [latest release](https://github.com/Andreas97401/astro-notch/releases/latest) and unzip it (right-click, Extract All).
2. Double-click `install.cmd`. If Windows shows "Windows protected your PC", click More info, then Run anyway (the scripts are not signed).
3. Restart any Claude Code session that was already open.

Requirements: Windows 10 or 11, [Node.js](https://nodejs.org) 20 or later, and Claude Code or the Claude app (Code tab) opened once. The Tasks tab also needs the Claude Code command (`irm https://claude.ai/install.ps1 | iex`, see the [setup guide](https://code.claude.com/docs/en/setup)).

| Shortcut | Action |
|---|---|
| Ctrl+Alt+D | Open or close Astro |
| Ctrl+Alt+Y / Ctrl+Alt+N | Allow / Deny the request on screen |
| Ctrl+Alt+O | Open the chat that asks |

## Automatic updates

At start-up and every 6 hours, Astro asks the GitHub API for this repository's latest release. When it is newer, Astro downloads `Astro-Windows.zip`, checks it against the published `Astro-Windows.zip.sha256` (a mismatch is refused), and reinstalls in the background, keeping your data, hooks and start-up setting. It never updates while a request is waiting. You can also use **Check for updates** in the tray icon menu.

## Uninstall

Double-click `%LOCALAPPDATA%\Astro\uninstall.cmd`. It removes Astro's hooks from `%USERPROFILE%\.claude\settings.json` (nothing else in that file), the shortcuts, the app and its data.

## Something wrong?

Double-click `diagnostic.cmd`: it changes nothing and writes `astro-diagnostic.txt` on your Desktop. Logs: `%APPDATA%\Astro\astro.log`.

## License

MIT, see [LICENSE](LICENSE).
