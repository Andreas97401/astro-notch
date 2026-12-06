<p align="center">
  <img src="docs/icon.png" alt="Astro" width="128">
</p>

<h1 align="center">Astro</h1>

<p align="center">
  <b>Your Claude Code chats, right at the top of your screen.</b><br>
  Allow or deny requests, watch every chat work, and know the second one is done. Without switching windows.
</p>

<p align="center">
  <a href="https://github.com/Andreas97401/astro-notch/releases/latest"><img src="https://img.shields.io/github/v/release/Andreas97401/astro-notch?label=version&color=5B9BF8" alt="Latest version"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-0A84FF?logo=windows&logoColor=white" alt="Windows 10 and 11">
  <img src="https://img.shields.io/badge/updates-automatic-30D158" alt="Automatic updates">
  <a href="../LICENSE"><img src="https://img.shields.io/github/license/Andreas97401/astro-notch?color=lightgrey" alt="MIT license"></a>
</p>

<p align="center">
  <a href="https://github.com/Andreas97401/astro-notch/releases/latest/download/Astro-Windows.zip">
    <img src="https://img.shields.io/badge/Download-Astro%20for%20Windows-5B9BF8?style=for-the-badge&logo=windows&logoColor=white" alt="Download Astro for Windows">
  </a>
</p>

<p align="center">
  <img src="docs/home.png" alt="Astro open on the Home tab: chats running, music and Claude limits" width="900">
</p>

You run three Claude Code chats at once. One is stuck waiting for your OK, another finished ten minutes ago, and you only find out when you click through every window. Astro fixes that: a small bar sits at the top of your screen, and everything Claude needs from you comes to it.

## What it does

### Allow or Deny from anywhere

When Claude wants to run a command or edit a file, the request opens in Astro with what it wants to do. Click **Allow** or **Deny**, or press <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Y</kbd> / <kbd>N</kbd> from any app. Several waiting? **Allow all** answers only the ones on screen.

<p align="center"><img src="docs/permission.png" alt="A permission request in Astro with Deny and Allow" width="640"></p>

### Answer questions and approve plans

Claude's questions and plans show up too. Pick an answer, type your own, or approve the plan, and Claude keeps going.

<p align="center"><img src="docs/question.png" alt="A question from Claude with answer choices" width="720"></p>

### Every chat at a glance

The **Chats** tab follows each chat as it works: what it read, what it is editing, how long it has been running. Trust a chat with **∞** and it runs without asking until you turn it off: the card turns green so you always know.

<p align="center"><img src="docs/chats.png" alt="Three chats working, one in green auto-allow mode" width="900"></p>

### Know the second a chat is done

When a chat finishes, the bar grows for five seconds with its name and a one-line summary of what Claude did. Click it to jump straight into that chat.

<p align="center"><img src="docs/done.png" alt="A chat finished banner with a summary" width="700"></p>

### Hand off tasks

Type a task and press **Run**: Astro works on it in the background and puts the result in **Review** for your OK. No Claude Code command on your PC? The task opens in the Claude app, already typed, and Astro follows it from there.

<p align="center"><img src="docs/tasks.png" alt="The Tasks board with To do, Running and Review" width="900"></p>

### And a few small things

- **Shelf**: drag a file, an image, a link or some text onto the bar to keep it at hand.
- **A mascot with moods**: it works when Claude works, cheers when a chat is done, and naps when nothing happens.
- **Stays out of the way**: when nothing is going on, the bar shrinks to a thin pill.
- **Updates itself**: new versions install in the background (see below).

## Install

1. [Download `Astro-Windows.zip`](https://github.com/Andreas97401/astro-notch/releases/latest/download/Astro-Windows.zip) and unzip it (right-click, Extract All).
2. Double-click `install.cmd`. If Windows shows "Windows protected your PC", click **More info**, then **Run anyway** (the scripts are not signed yet).
3. Restart any Claude Code chat that was already open.

That is the only time you install it by hand. Every later version arrives on its own.

**Requirements**

- Windows 10 or 11
- [Node.js](https://nodejs.org) 20 or later
- The [Claude app](https://claude.ai/download) or [Claude Code](https://code.claude.com/docs/en/setup), opened at least once

| Shortcut | Action |
|---|---|
| <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>D</kbd> | Open or close Astro |
| <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Y</kbd> / <kbd>N</kbd> | Allow / Deny the request on screen |
| <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>O</kbd> | Open the chat that asks |

## Private by design

Everything runs on your PC: a small server on `127.0.0.1` that only your computer can reach, and Claude Code's own hooks. No account, no analytics, no telemetry. The one network call Astro makes on its own is the update check below.

## Automatic updates

At start-up and every 6 hours, Astro checks this repository's latest release. When there is a newer one, it downloads `Astro-Windows.zip`, verifies it against the published `Astro-Windows.zip.sha256` (a mismatch is refused), and reinstalls in the background, keeping your settings. It never updates while a request is waiting. You can also click **Check for updates** in the tray icon.

## FAQ

**Is it safe to approve things from a bar?**
Astro never approves anything on its own. **Allow all** only covers the requests you can see, and **∞** only applies to the one chat you chose, until you turn it off. If Astro is closed, Claude Code simply asks in its own window, as usual.

**Do I need Claude Code in the terminal?**
No. Requests, chats and the done banner work with the Claude app alone. Tasks run in the background when the [Claude Code command](https://code.claude.com/docs/en/setup) is installed, and open in the Claude app when it is not.

**How do I uninstall it?**
Double-click `%LOCALAPPDATA%\Astro\uninstall.cmd`. It removes Astro's hooks from `%USERPROFILE%\.claude\settings.json` (nothing else in that file), the shortcuts, the app and its data.

**Something is not working.**
Double-click `diagnostic.cmd`. It changes nothing and writes `astro-diagnostic.txt` on your Desktop. Open an [issue](https://github.com/Andreas97401/astro-notch/issues) with it. Logs live in `%APPDATA%\Astro\astro.log`.

## Status

This is an early **Windows preview**. Not there yet: Apple Reminders, music controls, head gestures and the notch light effects. Feedback is very welcome.

## License

MIT, see [LICENSE](../LICENSE).
