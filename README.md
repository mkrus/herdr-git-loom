# Loom Panel

A panel for the [Herdr](https://herdr.dev) right sidebar.
It shows the state of the git repository in the active tab, as the [git-loom](https://github.com/narnaud/git-loom) status tree.
Select a working file or a commit, and its diff shows under the tree or in a floating window.
The panel follows the folder of the active tab.
An agent that works in a worktree shows that worktree.
When the space folder has more worktrees, the folder line is a menu to pick the one shown.

![The git loom panel and its diff in a floating window](preview.png)

## Features

- **Status tree.**
  One row per entity, in the order of `git-loom status -f`:
  the local changes and their files, branches, commits, the upstream marker and context commits.
  Each row shows its short ID.
  A branch shows its remote state as a shape: synced, different, gone or never pushed.
  A commit opens to show its changed files.
- **Diff.**
  The diff of the cursor row shows under the tree, in a floating window, or in a pane of the active tab.
  Icons in the diff's title bar pick one, and the last choice is kept.
  Long lines stay whole, and the diff scrolls sideways.
  A diff above 512 KB is cut, with a line that says so.
- **Auto-reload.**
  The panel watches the repo and reloads the tree when it changes.
  A build in a git-ignored folder does not reload it.
  A 10 s timer is the fallback for a lost watch.
  The "Auto-reload" setting turns it off.
- **Messages.**
  The panel says so when git-loom is not installed.
  It says so when the folder is not a git repository.
  It also says so when a git or git-loom operation is paused.
  A paused git-loom operation has a button that opens git loom.
  Remote spaces are not supported.
- **Settings.**
  The gear in the header opens a dialog with "Auto-reload" and "Show hidden branches".
  Both are kept across restarts.

The panel only reads the repo.
To act on it, press `O` to open `git-loom tui` in a new tab.

## Keys

The keys work while the panel has the keyboard.
Press `?` in the panel to see them.

| Key | Action |
|-----|--------|
| `↑` `k`, `↓` `j` | Move the cursor, or scroll the diff when it has the arrow keys |
| `→` `l` | Open the row |
| `←` `h` | Close the row, or go to its parent row and close that |
| `Enter` | Open or close the row |
| `Space` | Mark the row and move down |
| `Tab` | Switch the arrow keys between the tree and the diff |
| `PgUp` `PgDn` | Scroll the diff a page |
| `R` `F5` | Reload the tree |
| `A` | Turn the "Auto-reload" setting on or off |
| `+` `=`, `-` | Show one more or one fewer context commit before the base |
| `O` | Open git loom in a new tab |
| `?` | Show or hide the help |
| `Esc` | Close the diff window, else clear the marks, else give the keyboard back |
| `q` | Give the keyboard back |

Marked rows must be of one kind: local changes, files, branches, commits or commit files.
The panel shows the repo and never changes it.
Press `O` to act in the TUI.

## Commands

You can bind the commands in `keys.json`.
Those with a palette entry are in the command palette too.
Herdr sends `loom-panel.*` commands to a panel that shows, so they do nothing while another sidebar tab is in front.

| Command | Palette entry | Action |
|---------|---------------|--------|
| `mod.open:loom-panel-focus` | Focus the git loom panel | Bring the panel to the front and give it the keyboard |
| `loom-panel.focus` | | Give the panel the keyboard, while it shows |
| `loom-panel.settings` | Open the git loom settings | Open the settings dialog |
| `loom-panel.openTui` | Open git loom TUI | Open `git-loom tui` in a tab, in the panel's folder |

## Install

1. Clone this repo and run `./install.sh`:

   ```sh
   git clone https://github.com/mkrus/herdr-git-loom.git
   cd herdr-git-loom
   ./install.sh
   ```

   It needs `rsync`.
   It copies `mods/loom-panel` and `mods/loom-panel-focus` into `~/.config/herdr-app/mods/`, or into `$HERDR_APP_HOME/mods/` when that is set.
   Run it again to update.
2. `install.sh` also adds the panel to the layout that shows, and binds `cmd-alt-l` in `keys.json`.
   It needs `python3` for that, and a layout of your own with a `sidebar-right` column.
   Herdr's own layouts have no such column, and Herdr replaces them at each start, so it adds nothing there.
   It adds only what is missing, and keeps a copy of each file as `<name>.before-loom-panel`.
   It never takes a key from another command.
   If you take the block out, the next `./install.sh` puts it back.
   `./install.sh --copy-only` copies the mods and changes nothing else.
3. When it says it cannot add one of them, add it by hand.
   The block goes in the `sidebar-right` column, as a child of the column or of its tab stack:

   ```json
   { "id": "loom-panel", "type": "block", "content": { "mod": "loom-panel" }, "title": "git loom" }
   ```

   For the key, merge `keys.json` into `~/.config/herdr-app/keys.json`.
   It binds `cmd-alt-l` to `mod.open:loom-panel-focus`.
   The key needs a layout with the panel in it.
4. Install [git-loom](https://github.com/narnaud/git-loom): `cargo install git-loom`.

## Notes

- The panel needs the `git-loom` and `git` programs on the PATH.
- The mod ships `icon.svg` and names it with the key `icon` in `mods/loom-panel/mod.json`.
  Herdr's `mod.json` has no such field.
  [herdr-space-patrol](https://github.com/mkrus/herdr-space-patrol) reads the key and shows the icon on the sidebar tab.
  Without it, the tab has no icon.
- `RECIPE.md` is the spec, and `docs/decisions.md` has the decisions.

## License

[MIT](LICENSE)
