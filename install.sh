#!/bin/sh
# Copies the mods into Herdr's folder (HERDR_APP_HOME, else ~/.config/herdr-app),
# then adds the panel to the shown layout and its key to keys.json, where missing.
# Herdr reloads it at once. Run it again after a change or an update.
#   --copy-only: copy the mods, and leave the layout and keys.json alone.
set -eu
setup=1
for arg in "$@"; do
  case $arg in
    --copy-only) setup= ;;
    *) echo "Usage: $0 [--copy-only]" >&2; exit 2 ;;
  esac
done
here=$(cd "$(dirname "$0")" && pwd)
home=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
for mod in loom-panel loom-panel-focus; do
  target=$home/mods/$mod
  [ -L "$target" ] && rm "$target"
  mkdir -p "$target"
  rsync -a --delete --exclude gpui-kit.d.ts --exclude jsconfig.json "$here/mods/$mod/" "$target/"
  echo "Installed to $target"
done

[ -n "$setup" ] || exit 0
if ! python3 -c '' 2>/dev/null; then
  echo "No python3: add the block and the key by hand, as the README says." >&2
  exit 0
fi
python3 -I - "$home" <<'PY'
import json, os, shutil, sys

home = sys.argv[1]
MOD, KEY, ACTION = "loom-panel", "cmd-alt-l", "mod.open:loom-panel-focus"
BLOCK = {"id": MOD, "type": "block", "content": {"mod": MOD}, "size": {"weight": 1}, "title": "git loom"}


def by_hand(why, step):
    print(f"{why}\n  {step}, as the README says.", file=sys.stderr)


def dump(data):
    return json.dumps(data, indent=2, ensure_ascii=False) + "\n"


def read(path):
    """The file's data, or None with the reason when it is not ours to rewrite."""
    if not os.path.exists(path):
        return None, f"{path} does not exist."
    try:
        with open(path, encoding="utf-8") as f:
            text = f.read()
        data = json.loads(text)
        if not isinstance(data, dict):
            raise ValueError("not a JSON object")
    except (OSError, ValueError) as err:
        return None, f"Cannot read {path}: {err}"
    if dump(data) != text:
        return data, f"{path} has its own formatting, which a rewrite would lose."
    return data, None


def write(path, data):
    backup = path + ".before-loom-panel"
    if not os.path.exists(backup):
        shutil.copy2(path, backup)
    # Herdr reads the file at once, so it must never see half of it. A link stays a link.
    real = os.path.realpath(path)
    try:
        with open(real + ".tmp", "w", encoding="utf-8") as f:
            f.write(dump(data))
        shutil.copymode(real, real + ".tmp")
        os.replace(real + ".tmp", real)
    finally:
        if os.path.exists(real + ".tmp"):
            os.remove(real + ".tmp")


def nodes(node):
    if isinstance(node, dict):
        yield node
        for child in (node.get("children") or []) + (node.get("floating") or []):
            yield from nodes(child)


def shows(node):
    content = node.get("content")
    return isinstance(content, dict) and content.get("mod") == MOD


def add_block():
    """True when the shown layout holds the panel."""
    name = (read(os.path.join(home, "shared.json"))[0] or {}).get("layout") or "main"
    path = os.path.join(home, "layouts", f"{name}.json")
    step = f"Add the block to {path}"
    root, why = read(path)
    if root is None:
        return by_hand(why, step)
    every = list(nodes(root))
    if any(shows(n) for n in every):
        print(f"The layout {name} has the panel.")
        return True
    if f"layout:{name}" in (read(os.path.join(home, "installed.json"))[0] or {}):
        return by_hand(f"The layout {name} is Herdr's own, which Herdr replaces at each start.", "Clone it and add the block to the clone")
    column = next((n for n in every if n.get("id") == "sidebar-right" and n.get("type") == "column"), None)
    if column is None:
        return by_hand(f"The layout {name} has no sidebar-right column.", "Add the block to a layout of your own")
    if any(n.get("id") == MOD for n in every):
        return by_hand(f"The layout {name} has another node with the id {MOD}.", step)
    if why:
        return by_hand(why, step)
    stacks = [c for c in column.get("children") or [] if isinstance(c, dict) and c.get("type") == "stack"]
    (stacks[0] if len(stacks) == 1 else column).setdefault("children", []).append(BLOCK)
    try:
        write(path, root)
    except OSError as err:
        return by_hand(f"Cannot write {path}: {err.strerror}.", step)
    print(f"Added the panel to the layout {name}.")
    return True


def add_key():
    path = os.path.join(home, "keys.json")
    step = f'Add "{KEY}": "{ACTION}" to "global" in {path}'
    keys, why = read(path)
    if keys is None:
        return by_hand(why, step)
    same = lambda key: sorted(key.lower().split("-")) == sorted(KEY.split("-"))
    held = [(s, k, v) for s, binds in keys.items() if isinstance(binds, dict) for k, v in binds.items() if same(k)]
    other = [h for h in held if h[2] not in (ACTION, f"{MOD}.focus")]
    if other:
        section, key, action = other[0]
        return by_hand(f'{key} is bound to {json.dumps(action)} in "{section}" of {path}.', f"Pick another key for {ACTION}")
    if held and all(v == ACTION for _, _, v in held):
        return print(f"{KEY} opens the panel.")
    if why:
        return by_hand(why, step)
    for section, key, _ in held:
        keys[section][key] = ACTION
    if not held:
        keys.setdefault("global", {})[KEY] = ACTION
    try:
        write(path, keys)
    except OSError as err:
        return by_hand(f"Cannot write {path}: {err.strerror}.", step)
    print(f"Bound {KEY} to {ACTION}.")


if add_block():
    add_key()
else:
    print(f"  {KEY} is not bound either: it needs the panel in the layout.", file=sys.stderr)
PY
