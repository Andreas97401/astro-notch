<p align="center"><img src="docs/icon.png" alt="Astro" width="120"></p>

<h1 align="center">Astro</h1>

<p align="center">
  <b>Your Apple Reminders, done by Claude. From your Mac's notch.</b><br>
  Drag a reminder to Running, review the result, tick it off. Claude Code does the work in between.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/macOS-14%20or%20later-5B9BF8?logo=apple&logoColor=white" alt="macOS 14 or later">
  <img src="https://img.shields.io/badge/runs%20with-Claude%20Code-5B9BF8" alt="Runs with Claude Code">
  <img src="https://img.shields.io/badge/license-MIT-lightgrey" alt="MIT license">
</p>

<p align="center"><img src="docs/demo.gif" alt="A reminder dragged to Running, finished by Claude in Review, then ticked in Apple Reminders" width="900"></p>

You already write down what you have to do, in Reminders, on your phone, between two meetings. Then the list waits for you. Astro puts that list in the notch, next to Claude: pick a reminder, drag it, and come back to work that is ready to check.

## Reminders in, finished work out

1. **Write it anywhere.** Add a reminder on your iPhone, with Siri or on your Mac. It appears in **To do**, with its list name. You choose which lists.
2. **Drag it to Running.** Claude Code picks it up in the background. You see each step on the card, and you can stop it at any time.
3. **Check it in Review.** Read the result, ask for changes, or open the chat. Nothing is marked done behind your back.
4. **Tick it.** Mark the task as done and Astro ticks the reminder in Apple Reminders. Tick it on your phone instead, and the card leaves the board.

No new task app to keep up to date: your reminders stay the source. You can also type a task straight into the notch, or edit one before you run it.

## And everything Claude needs from you

### Allow or Deny without switching windows

When Claude wants to run a command or edit a file, the notch opens with the request. Click, or press <kbd>⌃⌥Y</kbd> / <kbd>⌃⌥N</kbd> from any app.

<p align="center"><img src="docs/permission.png" alt="A permission request with Deny and Allow" width="620"></p>

### Answer questions and approve plans

Pick one answer or several, type your own, and Claude keeps going.

<p align="center"><img src="docs/question.png" alt="A question from Claude with answer choices" width="680"></p>

### Every chat at a glance

See what each chat is doing right now. Trust one with **∞** and it runs without asking until you turn it off: its card turns green.

<p align="center"><img src="docs/chats.png" alt="Three chats at work, one in green auto-allow mode" width="860"></p>

### Know when a chat is done

Its name and a one-line summary show in the notch for five seconds. Click to open the chat in the Claude app.

<p align="center"><img src="docs/done.png" alt="A finished chat with its summary" width="680"></p>

### Nod to allow, shake to deny

With AirPods in, answer a request with your head: two small nods allow, two shakes deny, and Astro gives you a moment to cancel. Tilt to pick an answer to a question, nod to open a chat that just finished, and let Astro read requests to you if you like. It is off until you calibrate it in Settings, and the movements never leave your Mac.

### Music and videos

What you last played, with its cover. Pause, skip 15 seconds or jump anywhere. Several things playing? Pick which one Astro controls.

## Install

Astro is built on your Mac, from this code.

1. Install [Node.js](https://nodejs.org) and Apple's command line tools (`xcode-select --install`).
2. Open the [Claude app](https://claude.ai/download) (Code tab) or [Claude Code](https://code.claude.com/docs/en/setup) once and sign in.
3. Run:

```bash
git clone https://github.com/Andreas97401/astro-notch.git && cd astro-notch && zsh install.sh
```

The tour takes a minute, then macOS asks for access to Reminders. Say no and everything else still works.

| You have | What works |
|---|---|
| The Claude app, or Claude Code in the terminal | Requests, chats, reminders and tasks |
| Neither | Your reminders show up, and Astro offers to install Claude Code when you press Run |

| Shortcut | Action |
|---|---|
| <kbd>⌃⌥D</kbd> | Open or close Astro |
| <kbd>⌃⌥Y</kbd> / <kbd>⌃⌥N</kbd> | Allow / Deny the request on screen |

## Private by design

Astro is a small server on `127.0.0.1` and a native window. No account and no telemetry. Your reminders are read on your Mac; they go to Claude when you run a task, or when you ask it to propose some. Astro ticks a reminder when you mark its task as done, and never deletes one.

## FAQ

**Can Claude act on its own?** A task works in the `~/Astro` folder. It can read and edit files and search the web. Running a command asks you first, in the notch. If the folder is a git repository, **Work on a copy of my files** in Settings lets you review file changes before they are applied. **Allow all** covers only the requests you can see, and **∞** only the chat you chose.

**Where do tasks run?** In the background by default, followed step by step in the notch. In Settings you can send them to a new Claude Code chat or a normal Claude chat instead: the app opens with the task typed, and you press Enter.

**Can a nod accept anything?** Any Allow or Deny request, once you turn it on. Plans and **∞** still need a click, and so do questions with several answers to tick. A sensitive command leaves you 3 seconds to cancel instead of 1.5.

**Does editing a task change my reminder?** No. Your reminder keeps its text.

**No notch?** Astro shows as a small floating island at the top of the screen.

**Update?** `git pull && zsh install.sh` in the folder you cloned. Your tasks and settings stay.

**Uninstall?** `zsh uninstall.sh` in the same folder. It removes Astro and its hooks from Claude Code, and leaves your `~/Astro` folder.

**Windows?** There is an early preview without Reminders. Want it? [Open an issue](https://github.com/Andreas97401/astro-notch/issues/new?title=Windows) and tell us how you would use it.

## License

MIT, see [LICENSE](LICENSE).
