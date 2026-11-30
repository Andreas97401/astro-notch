#!/bin/zsh
# Removes Astro. Your ~/Astro folder and your reminders are never touched.
set -u
ID=io.github.astro-notch; APP="$HOME/Applications/Astro.app"; DEST="$HOME/Library/Application Support/Astro/app"
launchctl bootout "gui/$(id -u)/$ID" 2>/dev/null
rm -f "$HOME/Library/LaunchAgents/$ID.plist"
[[ -f "$DEST/retirer-hooks.mjs" ]] && node "$DEST/retirer-hooks.mjs" "$DEST"
[[ -f "$APP/Contents/Resources/astro-notch" ]] && rm -rf "$APP"
rm -rf "$HOME/Library/Application Support/Astro/app" "$HOME/.local/state/astro"
print "Astro is removed. Your ~/Astro folder is still there."
