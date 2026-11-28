#!/bin/sh
# Copies the mods into Herdr's folder (HERDR_APP_HOME, else ~/.config/herdr-app).
# Herdr reloads it at once. Run it again after a change or an update.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
home=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
for mod in loom-panel loom-panel-focus; do
  target=$home/mods/$mod
  [ -L "$target" ] && rm "$target"
  mkdir -p "$target"
  rsync -a --delete --exclude gpui-kit.d.ts --exclude jsconfig.json "$here/mods/$mod/" "$target/"
  echo "Installed to $target"
done

# Warn when cmd-alt-l is bound to another command. Never edits keys.json.
# It reads only a line with the key and its value together.
if [ -f "$home/keys.json" ]; then
  held=$(sed -n 's/.*"cmd-alt-l"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$home/keys.json" | grep -vx -e 'mod.open:loom-panel-focus' -e 'loom-panel.focus' || true)
  if [ -n "$held" ]; then
    echo "Warning: cmd-alt-l is bound to $(echo "$held" | head -n 1) in $home/keys.json." >&2
    echo "Pick another key for mod.open:loom-panel-focus, or merge keys.json by hand." >&2
  fi
fi
