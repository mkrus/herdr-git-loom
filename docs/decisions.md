# Decisions

| ID | Title | Status |
|----|-------|--------|
| [ADR-001](#adr-001-data-source-contract) | Data-source contract | Accepted |
| [ADR-002](#adr-002-v1-key-scope) | v1 key scope | Accepted |
| [ADR-003](#adr-003-placement-and-overlap) | Placement and overlap | Accepted |
| [ADR-004](#adr-004-the-panel-follows-the-active-tab) | The panel follows the active tab | Accepted |
| [ADR-005](#adr-005-one-diff-view-setting) | One diff view setting | Accepted |
| [ADR-006](#adr-006-refresh-by-folder-watch-with-a-slow-timer) | Refresh by folder watch with a slow timer | Accepted |
| [ADR-007](#adr-007-installsh-adds-the-block-and-the-key) | `install.sh` adds the block and the key | Accepted |

## ADR-001: Data-source contract

Status: accepted.

### Context

The panel shows the git-loom status tree.
git-loom has a published JSON form of it, the agent mode graph (git-loom spec 019).
The TUI (spec 020) gets its diffs from plain `git`.

### Options

- Parse the rendered `git-loom status -f` text.
  It breaks when glyphs or colors change.
- Link git-loom as a library.
  A JavaScript mod cannot.
- Read the JSON graph, and take diffs from plain `git`.

### Decision

- The tree comes from `git-loom --agent status -f`.
  `graph.schema` must be 1.
  Any other schema shows a clear message, and no tree.
- Diffs come from plain `git`, as the TUI does.
  The commands are in the table of [RECIPE.md](../RECIPE.md#data).
- The panel parses no rendered text.
- The checks run before `status`: remote space, `git rev-parse --show-toplevel` (not a repo), then the git dir for a paused operation.
- A paused operation is found from `rebase-merge`, `rebase-apply`, `MERGE_HEAD`, `CHERRY_PICK_HEAD` and `loom/state.json` in the git dir, never from message text.
  With `loom/state.json`, the panel runs `status` on purpose to get its error `message`, and shows it with an "Open git loom" button.
  With only git's files, the panel shows its own text per operation kind and no button, since the TUI cannot continue a plain git operation.
- A missing git-loom is an `exec` rejection of `git-loom` after the folder is known good.
  Other error text is git-loom's own, as is.
  The panel's own messages are: remote, folder not found, not a repo, not installed, plain git pause, wrong schema and an unreadable answer.
- "Show hidden branches" is a setting.
  When on, `status` runs with `--all`.

### Consequences

- A schema bump in git-loom shows a message until the panel supports it.
  git-loom ships a bump in a minor release, so this can happen on an update.
- The panel and the TUI show one graph, since both build it from the same sections.
- Every `git` call uses `--no-optional-locks`.

## ADR-002: v1 key scope

Status: accepted.

### Context

The owner wants the panel to support the same shortcuts as the TUI.
The TUI's action keys run loom commands with prompts, menus and a hunk selector.
That needs a terminal, and a lot of UI.

### Options

- No keys in v1.
- All keys, actions included.
- The view keys, and one key that opens the TUI for actions.

### Decision

- v1 has the view keys of spec 020: move, open and close, `Space` mark, `Tab`, `PgUp`/`PgDn`, `R`/`F5`, `A`, `+`/`-`, `?`.
- `O` opens `git-loom tui` in a Herdr tab, for actions.
- The action keys `c C f F m s S b d a r M U u p P`, with the action log `L` and the trace `T`, are listed in the spec as **Not built**, for a later milestone.
- `O` and the command `loom-panel.openTui` open the TUI.
- There are no resize keys.

### Consequences

- The panel never changes the repo in v1.
- Marked rows have no action to use them yet.
  It stays, so the keys match the TUI and the later milestone needs no change.
- A later reader must not add one action key alone.
  The actions need prompts and confirmations as a set.

## ADR-003: Placement and overlap

Status: accepted.

### Context

The owner's `sidebar-right` column holds other panels.
space-patrol arranges that column with `layout.set` and turns its blocks into tabs.
gitview and space-patrol already offer git features.

### Decision

- The mod is a new block in the `sidebar-right` column.
  [ADR-007](#adr-007-installsh-adds-the-block-and-the-key) says how it gets there.
- The mod joins space-patrol's right-sidebar tabs by itself, with its own icon.
- The mod complements gitview and space-patrol's "git loom" menu item.
  It changes neither.

### Consequences

- The mod does nothing until the layout has the block.
- space-patrol's `panels.js` picks a tab icon by mod name, and shows none for an unknown mod.
- loom-panel ships its icon and names it with the key `icon` in its own `mod.json`.
  Herdr's `mod.json` has no such field: it is a convention between the owner's mods.
  Reading the key is a change in herdr-space-patrol, which belongs to that repo.
- Someone must not move the block out of the column, or the tab goes with it.

## ADR-004: The panel follows the active tab

Status: accepted.

### Context

A space has many tabs and panes, and agents may work in worktrees.
The panel needs one folder.

### Decision

- The folder is the live folder of the focused terminal or agent pane in the active tab.
- With the focus on a mod pane, it keeps the last folder.
- With no focused terminal, it takes the tab's first terminal.
- It uses the pane's live folder, not the folder of the space.
- A Claude Code pane gives its session's folder, from the session's transcript.
  Claude Code keeps its process in its start folder and moves into a worktree only inside itself,
  so Herdr's live folder for the pane does not follow it.
- When the space folder's repo has more than one worktree, the folder line is a menu.
  A worktree picked there is the folder for the tab, until "Follow the focused pane" is picked.
- Remote spaces are not supported.
- The panel's `O` key and `loom-panel.openTui` use this folder.

### Consequences

- The tree changes when focus moves between panes in different folders.
- The space's own folder, which is where the space was made, only gives the worktree list.
- The panel reads Claude Code's files, whose layout Claude Code does not publish.
  If they change, the panel shows the session's start folder, or the pane's live folder, without a warning.

## ADR-005: One diff view setting

Status: accepted.

### Context

The owner wants the diff under the tree, in a floating window, or in a pane of the active tab.

### Decision

- One global setting, "Diff view", with "Bottom", "Float" and "Split".
  It is not per space and not per tab.
- It is chosen by three icons in the diff's title bar, in every mode.
  The panel header has them too while no title bar is on screen, so the view can change from there.
- "Bottom" has a drag handle, and its size is kept.
- "Float" is a movable window that follows the cursor row live.
  It is resizable by its edges, and its size and place are kept across restarts.
  The right and bottom edges resize it live, as a window sized by its content.
  The left and top edges do not resize it, since Herdr has no call to move a window.
  It shows only for a row with a diff, not for "no changes" or "no commits of its own".
  `Esc` or its close button hides it, until the user picks a row.
- "Split" is a pane on the right of the focused pane in the active tab.
  It stays in the tab where it opened, and its width is kept.

### Consequences

- Only one view exists at a time, so the code keeps one diff state.
- The panel keeps the keyboard in every mode.
  The float never takes it, and `Tab` moves the arrows between tree and diff.

## ADR-006: Refresh by folder watch with a slow timer

Status: accepted.

### Context

The TUI reloads every 2 s when a file fingerprint of `HEAD`, the refs, the index and a paused operation changes.
That fingerprint leaves out working-tree edits.
A mod cannot read git's files cheaply, and the panel is mostly watched while an agent edits files.

### Options

- Copy the TUI's file fingerprint.
  A mod has no cheap read of git's files, and the fingerprint misses working-tree edits.
- Poll `git status` every 2 s.
  This costs a process per tick on a large repo.
- Watch the folders, with a slow timer as a fallback.

### Decision

- `watchFolder` on the repo's top folder, for the working tree.
  A linked worktree keeps its state outside it, since `.git` is a file there.
  `HEAD`, the index, `rebase-merge` and `loom/state.json` live in `git rev-parse --absolute-git-dir`.
  The refs live in `--git-common-dir`.
  The panel watches those two folders as well, when they lie outside the top folder.
- A leading and trailing throttle of 2 s: the first event reloads, and events in the window cause one reload at its end.
- A batch of events whose paths are all git-ignored does not reload, since macOS watches ignored folders and a build would fire constantly.
  `git check-ignore --stdin` decides, so the panel keeps no list.
  A path in a watched git dir always reloads.
- A slow timer compares `HEAD`, `git for-each-ref` and `git --no-optional-locks status --porcelain=v2` output.
  It is the fallback for a watch that the system reclaims or rejects.
  Its rates, its cost and when it slows are in [RECIPE.md "Refresh"](../RECIPE.md#refresh).
- Herdr gives a mod no "shown" signal: a copy in a hidden column, another stack child or a background tab keeps its timers.
  So the panel cannot stop its checks when it is not shown.
  It stops only when the window is hidden or the space is remote, and it slows the timer when it has not drawn for a while.
  A panel that is visible but idle must keep its watch, so watch events always reload.
- This replaces the TUI's 2 s file fingerprint.
- A reload shows no notice.
  "Auto-reload" is a kept setting in the settings dialog, and the header has no mark for it.
- `R` and `F5` reload at once.
  `A` flips the "Auto-reload" setting.
- A change of folder reloads at once.

### Consequences

- Every git call uses `--no-optional-locks`.
  A call that rewrites the index would be seen again by the watch: a loop.
- An index rewrite by another tool reloads once, as in the TUI.

## ADR-007: `install.sh` adds the block and the key

Status: accepted.

### Context

The panel shows only when a layout has its block, and `cmd-alt-l` works only when `keys.json` binds it.
Both files are the owner's, and Herdr applies them at once.
Herdr replaces its own layouts at each start.

### Options

- `install.sh` copies the mods, and the owner adds both by hand.
  A fresh install then shows nothing.
- `install.sh` adds both.
- The mod adds itself with `layout.set` while it runs.
  It does not run until a layout has it.

### Decision

- `install.sh` adds the block to the shown layout and the key to `keys.json`, where they are missing.
- It never replaces another command's key, never edits Herdr's own layouts, and never reformats a file.
  In those cases it says what to add by hand.
- It keeps a copy of each file before its first change.
- `--copy-only` updates the mods and nothing else.

### Consequences

- A stock Herdr shows one of its own layouts, so `install.sh` adds nothing there.
  The person clones a layout and gives it a `sidebar-right` column first.
- A plain `install.sh` puts the block back after the owner takes it out.
- The JSON edit needs `python3`.
- Nothing takes the block or the key out again: the owner does, or puts the copy back.
