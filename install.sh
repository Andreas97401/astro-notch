#!/bin/zsh
[ -n "${ZSH_VERSION:-}" ] || exec /bin/zsh "$0" "$@"
# Astro for macOS: builds the app on this Mac and starts it. Run again to update.
set -euo pipefail
SRC="$(cd "$(dirname "$0")" && pwd)"
say() { print -r -- "$1"; }
[[ "$(id -u)" != 0 ]] || { say "Run this as yourself, without sudo."; exit 1; }
[[ "$(uname)" == Darwin ]] || { say "Astro for Mac needs macOS."; exit 1; }
[[ "$(sw_vers -productVersion | cut -d. -f1)" -ge 14 ]] || { say "Astro needs macOS 14 or later."; exit 1; }
xcode-select -p >/dev/null 2>&1 || { say "Apple's command line tools are missing. Run: xcode-select --install   then run this again."; exit 1; }
NODE="$(command -v node || true)"
[[ -n "$NODE" ]] || { say "Node.js is missing. Install the LTS version from https://nodejs.org then run this again."; exit 1; }
[[ "$("$NODE" -p 'process.versions.node.split(".")[0]')" -ge 20 ]] || { say "Astro needs Node.js 20 or later (you have $("$NODE" -v))."; exit 1; }
REAL="$("$NODE" -p process.execPath)"; NODE="$REAL"
for n in /opt/homebrew/bin/node /usr/local/bin/node; do [[ -x "$n" && "${n:A}" == "${REAL:A}" ]] && NODE="$n" && break; done   # a link that survives Node updates
ID=io.github.astro-notch
APP="$HOME/Applications/Astro.app"; R="$APP/Contents/Resources"
DEST="$HOME/Library/Application Support/Astro/app"; STATE="$HOME/.local/state/astro"; WORK="$HOME/Astro"
PLIST="$HOME/Library/LaunchAgents/$ID.plist"
PORT=$((4418 + $(id -u) - 501)); (( PORT >= 4418 )) || PORT=4418
if [[ -d "$APP" && ! -f "$R/astro-notch" ]]; then say "Another app named Astro is already in ~/Applications. Nothing was changed."; exit 1; fi
for d in "$HOME/Library" "$HOME/Library/LaunchAgents" "$HOME/Library/Application Support" "$HOME/Applications" "$HOME/.local/state"; do [[ ! -e "$d" || -w "$d" ]] || { say "Astro cannot write in $d. Fix its permissions, then run this again. Nothing was changed."; exit 1; }; done
B="$(mktemp -d)"; trap 'rm -rf "$B"' EXIT
# the native parts are rebuilt only when they changed: a rebuilt app is a new app for macOS, which asks for Reminders again
NATIVE="$(cat "$SRC/mascotte/Mascotte.swift" "$SRC/mascotte/Astro.icns" "$SRC/rappels/rappels.swift" "$SRC/lecture/lecture.m" "$SRC/lecture/lecture.pl" <(sed -n '/Contents\/Info.plist" <<PL/,/^PL$/p' "$SRC/install.sh") | shasum -a 256 | cut -d' ' -f1)"
REBUILD=1; [[ -x "$APP/Contents/MacOS/Astro" && "$(cat "$STATE/native.sha" 2>/dev/null)" == "$NATIVE" ]] && codesign --verify "$APP" 2>/dev/null && REBUILD=0
if (( REBUILD )); then
say "Building Astro (about a minute)..."
swiftc -O "$SRC/mascotte/Mascotte.swift" -o "$B/Astro" 2>"$B/err" || { cat "$B/err"; say "The build failed. Nothing was installed."; exit 1; }
swiftc -O "$SRC/rappels/rappels.swift" -o "$B/astro-rappels" 2>"$B/err" || { cat "$B/err"; say "The build failed. Nothing was installed."; exit 1; }
clang -dynamiclib -fobjc-arc -framework Foundation -O2 -o "$B/lecture.dylib" "$SRC/lecture/lecture.m" 2>/dev/null || say "Now playing is not available on this Mac (everything else works)."
fi
mkdir -p "$APP/Contents/MacOS" "$R" "$DEST" "$STATE" "$WORK" "$HOME/Library/LaunchAgents"
launchctl bootout "gui/$(id -u)/$ID" 2>/dev/null || true
for i in {1..20}; do lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1 || break; (( i > 6 )) && PORT=$((PORT + 100)); sleep .5; done   # another program owns the port
rsync -ac --delete --exclude .git --exclude docs --exclude windows "$SRC/" "$DEST/"
if (( REBUILD )); then
cp "$B/Astro" "$APP/Contents/MacOS/Astro"; cp "$B/astro-rappels" "$R/"; cp "$SRC/mascotte/Astro.icns" "$R/"; touch "$R/astro-notch"
[[ -f "$B/lecture.dylib" ]] && cp "$B/lecture.dylib" "$SRC/lecture/lecture.pl" "$R/"
cat > "$APP/Contents/Info.plist" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
	<key>CFBundleName</key><string>Astro</string>
	<key>CFBundleIdentifier</key><string>$ID</string>
	<key>CFBundleExecutable</key><string>Astro</string>
	<key>CFBundleIconFile</key><string>Astro</string>
	<key>CFBundlePackageType</key><string>APPL</string>
	<key>CFBundleShortVersionString</key><string>0.3</string>
	<key>LSMinimumSystemVersion</key><string>14.0</string>
	<key>LSUIElement</key><true/>
	<key>NSMotionUsageDescription</key><string>Astro can read your AirPods head movements while a request is on screen, so you can nod to allow or shake to deny. Off until you turn it on.</string>
	<key>NSAppleEventsUsageDescription</key><string>Astro finds the video or music you have open, and plays, pauses or shows it when you ask.</string>
	<key>NSRemindersFullAccessUsageDescription</key><string>Astro shows your reminders as tasks, and ticks a reminder when you mark its task as done. It never deletes one.</string>
	<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
PL
codesign --force --deep --sign - "$APP" 2>/dev/null
print -r -- "$NATIVE" > "$STATE/native.sha"
fi
cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
	<key>Label</key><string>$ID</string>
	<key>ProgramArguments</key><array><string>$APP/Contents/MacOS/Astro</string><string>$NODE</string><string>$DEST/duet.mjs</string><string>$PORT</string><string>--auto</string></array>
	<key>EnvironmentVariables</key><dict>
		<key>PATH</key><string>$HOME/.local/bin:${NODE:h}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
${CLAUDE_CONFIG_DIR:+		<key>CLAUDE_CONFIG_DIR</key><string>$CLAUDE_CONFIG_DIR</string>
}${CODEX_HOME:+		<key>CODEX_HOME</key><string>$CODEX_HOME</string>
}		<key>DUET_PORT</key><string>$PORT</string>
		<key>DUET_DIR</key><string>$STATE</string>
		<key>DUET_TRAVAIL</key><string>$WORK</string>
		<key>ASTRO_RAPPELS</key><string>$R/astro-rappels</string>
		<key>ASTRO_LECTURE_DIR</key><string>$R</string>
	</dict>
	<key>RunAtLoad</key><true/>
	<key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
	<key>ProcessType</key><string>Interactive</string>
	<key>StandardOutPath</key><string>$STATE/astro.log</string>
	<key>StandardErrorPath</key><string>$STATE/astro.log</string>
</dict></plist>
PL
plutil -lint "$PLIST" >/dev/null
for i in 1 2 3 4 5 6; do launchctl bootstrap "gui/$(id -u)" "$PLIST" 2>/dev/null && break; sleep 1; done
launchctl print "gui/$(id -u)/$ID" >/dev/null 2>&1 || { say "Astro is installed but did not start. Try: launchctl bootstrap gui/$(id -u) \"$PLIST\""; exit 1; }
say "Astro is running. Look at the top of your screen."
say "Tasks work in ~/Astro. To remove Astro: zsh \"$DEST/uninstall.sh\""
