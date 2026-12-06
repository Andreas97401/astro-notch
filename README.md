<p align="center"><img src="docs/icon.png" alt="Astro" width="120"></p>

<h1 align="center">Astro</h1>

<p align="center">
  <b>Ask Claude or GPT from your Mac's notch. Come back to finished work.</b><br>
  Type what you need, or press Propose my day. Every request and every chat comes to the notch too.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/macOS-14%20or%20later-5B9BF8?logo=apple&logoColor=white" alt="macOS 14 or later">
  <img src="https://img.shields.io/badge/Windows-preview-0A84FF?logo=windows&logoColor=white" alt="Windows preview">
  <img src="https://img.shields.io/badge/runs%20with-Claude%20Code-5B9BF8" alt="Runs with Claude Code">
  <img src="https://img.shields.io/badge/and%20with-GPT-8F7FD6" alt="And with GPT">
  <img src="https://img.shields.io/badge/license-MIT-lightgrey" alt="MIT license">
</p>

<p align="center"><img src="docs/demo.gif" alt="A task typed in the notch, done in the background, then Propose my day offering four tasks" width="900"></p>

## Ask from the notch

Hover the notch, type, press <kbd>⏎</kbd>. Claude or GPT starts in the background while you keep working: you see each step, and you can stop it at any time. Trust a task with **∞** and it runs without asking until it is filed; questions and plans still ask you. The result waits in **Review**, where you can read it, ask for changes or open the chat.

<p align="center"><img src="docs/ask.png" alt="The notch open on Home, with Propose my day and a box to ask Claude or GPT" width="860"></p>

Not now? **Later** keeps it in To do. <kbd>⇧⏎</kbd> starts a new line, so you can paste a long brief.

## Propose my day

One button. It reads your open Apple Reminders and comes back with tasks it can prepare for you: a draft, a plan, a comparison. Each one says which reminder it comes from, what you will get, and how long it saves you. Untick what you don't want, and add the rest in one click.

<p align="center"><img src="docs/propose.png" alt="Four proposed tasks, each with its reminder, its result and its time" width="680"></p>

It only proposes. Nothing starts until you press Run. Claude or GPT proposes, whichever is selected next to the text box; GPT only gets your reminders.

## Your reminders, done

1. **Write it anywhere.** Add a reminder on your iPhone, with Siri or on your Mac. It appears in **To do**, with its list name. You choose which lists.
2. **Drag it to Running.** The work starts in the background.
3. **Check it in Review.** Nothing is marked done behind your back.
4. **Tick it.** Mark the task as done and Astro ticks the reminder in Apple Reminders. Tick it on your phone instead, and the card leaves the board.

## Claude and GPT, side by side

Pick who does the work, right next to the text box. Reminders stay with Claude unless you press **Run with GPT**, and proposed tasks stay with the one that proposed them. Claude runs with Claude Code, GPT with the ChatGPT app or the Codex command, each with your own plan. Both show their limits on Home (the 5 hours, the week, and when they reset), and both ask you in the same place. One runs out? Send the task to the other in one click.

<p align="center"><img src="docs/gpt.png" alt="A GPT request in the notch with Deny and Allow" width="620"></p>

A GPT task works in its folder, with no network access by default. Anything else asks you first, in the notch.

## Everything they need from you

### Allow or Deny without switching windows

When a chat wants to run a command or edit a file, the notch opens with what it wants in plain words, the exact command, and a warning when it deletes, publishes or sends something. Click, or press <kbd>⌃⌥Y</kbd> / <kbd>⌃⌥N</kbd> from any app.

<p align="center"><img src="docs/permission.png" alt="A permission request with Deny and Allow" width="620"></p>

### Answer questions and approve plans

Pick one answer or several, type your own, and Claude keeps going.

<p align="center"><img src="docs/question.png" alt="A question from Claude with answer choices" width="680"></p>

### Every chat at a glance

See what each chat is doing right now, and how far it is: **3 of 7** when it follows a plan, waiting when it counts on an agent. Trust one with **∞** and it runs without asking until you turn it off: its card turns green.

<p align="center"><img src="docs/chats.png" alt="A GPT chat, a Claude chat at step 3 of 7, and one in green auto-allow mode" width="860"></p>

### Know when a chat is done

Its name and a one-line summary show in the notch for five seconds. Click to open the chat in its app. A chat that stops halfway through its plan says **Paused**, never Done.

<p align="center"><img src="docs/done.png" alt="A finished chat with its summary" width="680"></p>

### Nod to allow, shake to deny

With AirPods in, answer a request with your head: two small nods allow, two shakes deny. It works like a click, right away. Tilt to pick an answer to a question, nod to open a chat that just finished, and let Astro read requests to you if you like. It is off until you calibrate it in Settings, and the movements never leave your Mac.

### Music and videos

What you last played, with its cover. Pause, skip 15 seconds or jump anywhere. Several things playing? Pick which one Astro controls.

## Install

Two ways in: [Mac](#mac) or [Windows (preview)](#windows-preview).

### Mac

Astro is built on your Mac, from this code.

1. Install [Node.js](https://nodejs.org) and Apple's command line tools (`xcode-select --install`).
2. Have the [Claude app](https://claude.ai/download) or [Claude Code](https://code.claude.com/docs/en/setup). Neither yet? Astro can install Claude Code for you.
3. Run:

```bash
git clone https://github.com/Andreas97401/astro-notch.git && cd astro-notch && zsh install.sh
```

On the first launch Astro checks your Mac, shows what is missing with a button to fix it, lets you add GPT if you use it, reads how much of your limits is left, then asks for each access one by one. You can run the check-up again in Settings.

| You have | Requests and chats | Tasks |
|---|---|---|
| Claude app only | Yes, for chats in its Code tab | After one sign-in in the browser: the app's own sign-in does not cover them |
| Claude Code in the terminal only | Yes | Yes, once signed in |
| Both | Yes | Yes |
| Neither | No | Astro offers to install Claude Code |

You do not need to create a project, a folder or an environment: tasks work in `~/Astro`, which Astro creates. You do need a Claude plan that includes Claude Code, or an API key.

#### Add GPT

Optional. Install the [ChatGPT app](https://chatgpt.com/download) and sign in, then open Settings in Astro. Tasks work right away. For the requests of your GPT chats, press **Connect**, then **Approve**: GPT opens and asks you, once, to trust Astro's hooks. Astro cannot approve them for you.

| Shortcut | Action |
|---|---|
| <kbd>⌃⌥D</kbd> | Open or close Astro |
| <kbd>⏎</kbd> / <kbd>⌘⏎</kbd> | Send / keep for later |
| <kbd>⌃⌥Y</kbd> / <kbd>⌃⌥N</kbd> | Allow / Deny the request on screen |

### Windows (preview)

> **Preview.** Requests (Allow / Deny), questions, the chats that are working, the end-of-chat note and background tasks. Not yet on Windows: Apple Reminders, music, head gestures, and tasks that open in a visible Claude Code chat.

<p><a href="https://github.com/Andreas97401/astro-notch/releases/latest/download/Astro-Windows.zip"><img src="https://img.shields.io/badge/Download-Astro%20for%20Windows-5B9BF8?style=for-the-badge&logo=windows&logoColor=white" alt="Download Astro for Windows"></a></p>

1. Windows 10 or 11, with [Node.js](https://nodejs.org) 20 or later.
2. Download [Astro-Windows.zip](https://github.com/Andreas97401/astro-notch/releases/latest/download/Astro-Windows.zip), right-click it, then **Extract All**. Electron is included.
3. Double-click `install.cmd`. If Windows shows "Windows protected your PC", click **More info**, then **Run anyway** (the scripts are not signed).
4. Restart any Claude Code chat that was already open. Hover the bar at the top of your screen to open Astro.

No Claude Code yet? Run a task and Astro offers to install it, or to open the task in the Claude app instead. Astro updates itself on Windows. Details, shortcuts and uninstall: [windows/README.md](windows/README.md).

## Private by design

Astro is a small server on `127.0.0.1` and a native window. No account and no telemetry. Every hour it reads one small file on this page to see if there is a new version (you can turn that off in Settings). Your reminders are read on your Mac; they go to Claude or GPT, whichever you picked, when you run a task, or when you press Propose my day. Astro ticks a reminder when you mark its task as done, and never deletes one.

## FAQ

**Can it act on its own?** A Claude task works in the `~/Astro` folder. It can read and edit files and search the web. Running a command asks you first, in the notch. If the folder is a git repository, **Work on a copy of my files** in Settings lets you review file changes before they are applied. **Allow all** covers only the requests you can see, and **∞** only the chat or the task you chose.

**Does GPT see what I send to Claude?** No. Each task goes to the one you picked, and so do its follow-ups. Propose my day uses the one selected next to the text box, or the other if that one is not available.

**I answer GPT in the notch and nothing happens?** GPT waits for every app that answers its requests. Astro tells you in Settings when another one is connected. Turn GPT off in that app.

**Where do tasks run?** In the background by default, followed step by step in the notch. In Settings you can send them to a new Claude Code chat or a normal Claude chat instead: the app opens with the task typed, and you press Enter.

**Can a nod accept anything?** Any Allow or Deny request, once you turn it on. Plans and **∞** still need a click, and so do questions with several answers to tick.

**Does editing a task change my reminder?** No. Your reminder keeps its text.

**No notch?** Astro shows as a small floating island at the top of the screen.

**Update?** Astro tells you when a new version is out. Open Settings and press **Update now**: nothing installs without your click, and your tasks and settings stay.

**Uninstall?** `zsh uninstall.sh` in the same folder. It removes Astro and its hooks from Claude Code and GPT, and leaves your `~/Astro` folder.

**Windows?** A preview is out: see [Windows (preview)](#windows-preview). Something wrong? Double-click `diagnostic.cmd` and [open an issue](https://github.com/Andreas97401/astro-notch/issues/new?title=Windows) with the file it writes on your Desktop.

## License

MIT, see [LICENSE](LICENSE).
