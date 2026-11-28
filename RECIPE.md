# Loom Panel

A Herdr panel for the right sidebar.
It shows the state of the git repository in the active tab, as the git-loom status tree.
Select a working file or a commit, and its diff shows under the tree or in a floating window.
It follows the folder of the active tab, so an agent's worktree shows when the agent works in one.

Every rule below is **Not built**: the mod has no code yet.
Each rule loses its marker when the code makes it true.

## What you see

- **Look**: as space-patrol, with theme colors only and no fixed hex.
  The header is 31px, with the title "git loom", a ⟳ mark and a gear button.
  Tree rows are 22px.
  Secondary info is 11.5px `dim` text.
  The drag handle is 4px.
  **Not built**
- **Panel header**: the title "git loom", a ⟳ mark and a gear button.
  The ⟳ shows while auto-reload is on, and is dim when it is off.
  The gear opens the settings dialog.
  **Not built**
- **Folder line**: the repo folder with `~` for home, and the integration branch from `integration_branch`.
  **Not built**
- **Notice line**: one line of dim text at the foot of the panel, for a short refusal such as a refused `Space`.
  It clears on the next key.
  A reload sets no notice.
  **Not built**
- **Tree**, filling the panel in "Float" mode and the top part in "Bottom" mode.
  One row per entity, in the order of `git-loom status -f`:
  the `[local changes]` header (`zz`), working files, branch names, commits, commit files, the upstream marker, and context commits.
  Empty groups come first, then the top of each stack down, as `branches` lists them.
  An empty branch group shows only its names.
  Commits in `loose_commits` show on the integration line, as the TUI draws them.
  Each row shows its short ID.
  A commit row omits the abbreviated hash.
  Branch groups show a stack line to the group below, as the TUI draws it.
  Graph connector rows are not shown as rows, so the cursor has nothing to skip.
  **Not built**
- **Row marks**:
  a collapsed commit with files shows a dim "(N files)";
  a branch shows its remote state (synced, different, gone, never pushed) as a shape, never only a color;
  a working file shows its `XY` status and is dimmed or tinted by its state (conflicted, tracked, untracked);
  a marked row shows a `✓`.
  The cursor row has a subtle background.
  **Not built**
- **Diff, "Bottom" mode**: under the tree, with a 4px drag handle between the two.
  The diff has no colors from git.
  Lines are colored by their first character, with the theme's added and removed colors.
  **Not built**
- **Diff, "Float" mode**: a window over the central area with a title bar and a close button.
  It is resizable by its edges.
  It first opens centered, 60% wide and 70% high of the window.
  The tree takes the whole panel.
  **Not built**
- **Settings dialog**: "Diff view", with "Bottom" and "Float", and a switch "Show hidden branches", off by default.
  Changes apply at once.
  **Not built**
- **Empty states**, each replacing the tree with a message:
  - git-loom not installed: a warning and the line `cargo install git-loom`.
  - Folder not found: "Folder not found", with the folder.
  - Not a git repo: "Not a git repository", with the folder.
  - A paused git-loom operation: git-loom's message as the text, and a button "Open git loom" that opens the TUI.
  - A paused plain git operation (no git-loom state): the panel's own text for the kind, such as "A git rebase is in progress. Finish it with git rebase --continue or --abort.", and no button, since the TUI cannot continue it.
  - A remote space: "Not supported on remote spaces".
  - An answer with no readable JSON, or an error with no `message`: "git-loom gave no readable answer (exit N)", with the first line of its stderr.
  - A graph schema other than 1: a message that names the schema found and the one supported.
  - Any other error, a repo with no upstream or integration branch included: git-loom's own `message`, as is.
  **Not built**
- **Help dialog** (`?`): the keys of the panel, in groups.
  **Not built**

## How it behaves

### Data

- **Tree source**: `git-loom --agent status -f`, run in the folder, parsed as JSON.
  The graph has `schema`, `integration_branch`, `cwd_prefix`, `local_changes`, `branches`, `loose_commits`, `upstream` and `context_commits`.
  The panel never parses the rendered tree.
  See [ADR-001](docs/decisions.md#adr-001-data-source-contract).
  **Not built**
- **Order of checks** on each load, stopping at the first that applies:
  1. The active space is on another machine: "Not supported on remote spaces", with no `git` call.
  2. `git rev-parse --show-toplevel` in the folder.
     If `exec` rejects, show "Folder not found".
     If git exits non-zero, show "Not a git repository" with the folder.
  3. The paused check, below.
  4. `git-loom --agent status -f`, with `-n` and `--all` as the settings say.
     If `exec` rejects here, the folder is known good, so show the not-installed warning.
     This is the one detector for a missing git-loom.
  **Not built**
- **Paused** is detected from the git dir, never from message text.
  One call, `git rev-parse --path-format=absolute --git-path rebase-merge --git-path rebase-apply --git-path MERGE_HEAD --git-path CHERRY_PICK_HEAD --git-path loom/state.json`, gives the five paths.
  A linked worktree gives its own paths.
  One more `exec`, `ls -d <the five paths>`, tests them.
  It exits non-zero when one is missing, so the panel reads which paths it printed.
  `readTextFile` is no use, since a rebase state is a folder.
  `--absolute-git-dir` serves the watch only.
  - `loom/state.json` exists: git-loom is paused.
    The panel runs `status` on purpose and expects `{"status":"error","message":…}`.
    It shows that `message` with the "Open git loom" button.
  - Only a git file exists: a plain git operation is paused.
    The panel shows its own text for the kind, with no tree and no button.
    It does not run `status`.
    - Rebase (`rebase-merge` or `rebase-apply`): "A git rebase is in progress. Finish it with git rebase --continue or --abort."
    - Merge (`MERGE_HEAD`): "A git merge is in progress. Finish it with git merge --continue or --abort."
    - Cherry-pick (`CHERRY_PICK_HEAD`): "A git cherry-pick is in progress. Finish it with git cherry-pick --continue or --abort."
    - When several exist, rebase wins, then merge, then cherry-pick.
  - `loom/state.json` wins over all three.
  **Not built**
- **Schema**: the panel reads `graph.schema` first and accepts only 1.
  Any other value shows the schema empty state, and no tree.
  **Not built**
- **Hidden branches**: with "Show hidden branches" on, `status` runs with `--all`.
  The setting is global and kept across restarts.
  **Not built**
- **Git calls** use `--no-optional-locks`, and never write the index.
  **Not built**
- **Config** is read with `git config --get` in the folder: `loom.statusContext` on each folder change, and `loom.tuiTabWidth` on each reload.
  **Not built**
- **Diffs** come from plain `git`, run in the folder, as the TUI does:

  | Row | Command |
  |-----|---------|
  | `[local changes]` | `git diff HEAD` |
  | Working file | `git diff HEAD -- <path>` |
  | Untracked working file | `git diff --no-index -- /dev/null <path>` |
  | Branch name | `git diff <oldest owned commit>^..<newest commit>`; "no commits of its own" when it owns none |
  | Commit | `git show --stat --patch <oid>` |
  | Commit file | `git show --format= <oid> -- <path>` |
  | Upstream | informational text: label, base subject and date, commits ahead |
  | Context commit | `git show <hash>` |

  Paths are relative to `cwd_prefix`, so git runs in the folder the panel follows.
  The diff is cached per row until the tree reloads.
  `git diff --no-index` exits 1 when it finds a diff, which is not an error.
  The 512 KB cap below applies to it.
  A branch's commits are the ones in its own group in the JSON.
  The array is expected newest first, as the tree draws it.
  Spec 019 gives render order for groups, not for the commits inside one.
  So the first entry should be the newest and the last the oldest.
  The coding step confirms this against real output.
  The branch form equals the TUI's `<parent-of-oldest-owned>..<tip>`.
  An oldest commit with no parent uses the empty tree as the base (`git hash-object -t tree /dev/null`).
  Co-located names share one diff, and a stacked branch shows only its own commits.
  **Not built**
- **Diff text limits**:
  above 512 KB of diff text, the first part shows, then "(diff truncated, open git loom for more)".
  This holds for every row, untracked files included.
  `exec` caps output at 8 MiB.
  A diff can reach that cap, or `exec` can reject for size.
  Then the panel shows the first 512 KB it has, or nothing if it has none, then the same truncated text.
  A binary file shows "binary file".
  Tabs expand to `loom.tuiTabWidth` spaces, else 4.
  A value below 1 or unparsable is ignored.
  Long diff lines stay whole, with no wrapping.
  The diff scrolls sideways, by shift-wheel or trackpad, in "Bottom" and in "Float" mode.
  **Not built**
- **Folder**: the live folder of the focused terminal or agent pane in the active tab.
  - The focus on a mod pane keeps the last folder.
  - With no focused terminal, the tab's first terminal gives it.
  - An agent in a worktree has that worktree as its folder, so the tree shows that worktree.
  - A change of folder reloads the tree at once.
  - A tab switch does the same.
  See [ADR-004](docs/decisions.md#adr-004-the-panel-follows-the-active-tab).
  **Not built**
- **Remote spaces**: the active space on another machine shows "Not supported on remote spaces".
  **Not built**

### Tree

- **Commits are collapsed** by default.
  Opening one shows a row per changed file, with its `<commit-sid>:<index>` ID.
  **Not built**
- **Local changes start open**, with every staged, unstaged and untracked file.
  **Not built**
- **Open state** is keyed by commit OID, so it survives a reload.
  A commit with a new OID closes again.
  **Not built**
- **The cursor row** decides the diff.
  Moving the cursor shows the diff of its row.
  In "Float" mode the float follows the cursor live, with no click.
  **Marked rows** are the rows set with `Space`.
  **Not built**

### Keys

The keys work while the panel has focus.
They are the TUI's keys from spec 020, for the parts the panel has.
See [ADR-002](docs/decisions.md#adr-002-v1-key-scope).

- **Move**: `↑`/`k` and `↓`/`j` move the cursor in the tree.
  **Not built**
- **Open and close**: `→`/`l`/`Enter` opens, `←`/`h` closes.
  `←` on a commit file jumps to its commit and closes it.
  **Not built**
- **`Space`** toggles the mark of the cursor row, and moves down.
  Marked rows hold one class of row: the header, working files, branch names, commits or commit files.
  A row of another class is refused with a text in the notice line, and the marks stay.
  On the upstream row or a context-commit row, `Space` changes no mark and shows "Cannot mark this row" in the notice line.
  The cursor still moves down, as on any row.
  The marks clear on reload, and when a row closes the rows it hides drop out.
  **Not built**
- **`Tab`** switches the arrow keys between tree and diff, in "Bottom" and in "Float" mode.
  With the diff focused, `↑`/`k` and `↓`/`j` scroll it.
  `PgUp` and `PgDn` always scroll the diff a page.
  The panel keeps the keyboard in "Float" mode.
  Click focuses and moves.
  The wheel scrolls the tree, and the float directly.
  **Not built**
- **`R` and `F5`** reload the tree at once, whether auto-reload is on or off.
  **Not built**
- **`A`** toggles auto-reload, for the session only.
  It starts on.
  The ⟳ in the header shows the state.
  **Not built**
- **`+` (or `=`) and `-`** show one more or one fewer context commit before the base, and reload.
  The count starts at `loom.statusContext`, else 1, with a floor of 1.
  It is kept for the session only.
  The panel passes it as `-n`.
  **Not built**
- **`?`** toggles the help dialog.
  **Not built**
- **`O`** runs `loom-panel.openTui`.
  It opens `git-loom tui` in a new Herdr tab of the active space, in the panel's current folder, for actions.
  The tab closes when the TUI ends.
  **Not built**
- **`Esc`** does one step per press:
  it closes the float if open, else clears the marked rows if any, else gives the keyboard back to the pane that had it.
  **Not built**
- **`q`** always gives the keyboard back at once, as space-patrol does.
  **Not built**
- **Focus command**: `loom-panel.focus` gives the panel the keyboard.
  It is bindable in `keys.json`.
  The repo ships a `keys.json` to merge, as herdr-space-patrol does, with `cmd-alt-l` bound to `loom-panel.focus`.
  The README says to merge it.
  `install.sh` checks that the key is free.
  It reads `keys.json` in `${HERDR_APP_HOME:-$HOME/.config/herdr-app}`, the same folder it installs into, as the sibling's `install.sh` does.
  The key counts as free when it is unbound or already bound to `loom-panel.focus`.
  The panel remembers the pane that had focus.
  **Not built**
- **No resize keys.**
  `Ctrl-←` and `Ctrl-→` (the TUI's pane width) have no meaning here.
  The drag handle sets the "Bottom" split.
  The float is resized by its edges.
  **Not built**
- **Action keys, for a later milestone**: `c` `C` `f` `F` `m` `s` `S` `b` `d` `a` `r` `M` `U` `u` `p` `P`, with the action log (`L`) and the trace (`T`) they need.
  Until then, `O` is the way to act.
  **Not built**

### Refresh

- **Auto-reload** is on by default.
  With it off, no event and no timer reloads.
  **Not built**
- **Watched folders**: the repo's top folder from `git rev-parse --show-toplevel`, which holds the working tree.
  In a linked worktree, `.git` is a file there, and the state is elsewhere:
  `HEAD`, the index, `rebase-merge` and `loom/state.json` live in the worktree's own dir (`git rev-parse --absolute-git-dir`), and the refs in the common dir (`git rev-parse --git-common-dir`).
  The panel also watches each of those two folders that lies outside the top folder.
  **Not built**
- **Events** reload the tree, with a throttle that is leading and trailing:
  the first event reloads at once, and events inside the next 2 s cause one more reload when that window ends.
  Events inside that window are filtered the same way as the first one.
  So an agent's edit shows within about 2 s.
  **Not built**
- **Ignored folders**: macOS and Windows also report events from git-ignored folders, so a build in `target/` fires all the time.
  A batch with a path inside a watched git dir, or with the root, reloads without a check.
  Otherwise the panel runs `git check-ignore -z --stdin -v -n` on the paths, which reports each path, ignored or not.
  A path is ignored when its source field is not empty and its pattern does not start with `!`.
  A negated pattern un-ignores the path, though `-v` still reports it.
  - Exit 0: some path is ignored.
    The batch reloads unless every path is ignored.
  - Exit 1: no path is ignored, so it reloads.
  - Exit 128: git failed, so it reloads.
  This is the simplest rule that keeps an agent's edits showing: git decides what is ignored, and the panel keeps no list.
  **Not built**
- **One load at a time.**
  A request during a load waits and runs once after it, and the last request wins.
  A result for a folder that is no longer current is dropped.
  **Not built**
- **A slow timer**, every 10 s, is the fallback for a watch that is reclaimed or rejected.
  It compares `HEAD`, the output of `git for-each-ref` and the output of `git --no-optional-locks status --porcelain=v2`.
  A difference reloads the tree.
  It costs three git calls per run, which is accepted for a fallback.
  When the panel has not drawn for 30 s, it slows to every 60 s, and goes back to its normal rate at the next draw.
  **Not built**
- **No notice** shows after a reload.
  **Not built**
- **A successful load** records what the timer compares.
  A failed load keeps the old record, shows its error, and the next event or timer retries.
  **Not built**
- **A change of folder** reloads at once, and watches the new folders.
  **Not built**
- **No check** while the window is hidden (`window()?.visible` is false), or while the space is remote.
  Herdr gives a mod no "shown" signal, so the panel cannot tell a hidden column or tab from a visible one.
  A visible window with a panel that has not drawn only slows the timer, as above.
  Watch events reload as usual.
  **Not built**

### Diff view

- **One global setting**, "Diff view": "Bottom" or "Float".
  It is kept across restarts, as is "Show hidden branches".
  It is chosen in the settings dialog, opened from the gear or from the palette command `loom-panel.settings`.
  See [ADR-005](docs/decisions.md#adr-005-one-diff-view-setting).
  **Not built**
- **Bottom**: the diff is under the tree.
  A drag handle between them sets the split, and the size is kept.
  **Not built**
- **Float**: a movable window over the center.
  Its size and place are kept across restarts.
  It follows the cursor row live.
  `Esc` or its close button hides it.
  It opens again when the cursor moves.
  **Not built**

### Placement

- **A block in `sidebar-right`.**
  The README gives the JSON line, and the owner adds it to the layout.
  `install.sh` never edits a layout.
  **Not built**
- **A tab by itself**: space-patrol's right-sidebar tabs take a mod that adds itself to the column.
  The tab has the title "git loom" and its own icon.
  The mod ships the icon and names it in its own `mod.json` with the key `icon`.
  Herdr's `mod.json` has no `icon` field: this key is a convention between the owner's mods.
  Reading it for the right-sidebar tabs is a change in the herdr-space-patrol repo, not here.
  See [ADR-003](docs/decisions.md#adr-003-placement-and-overlap).
  **Not built**

### Commands

- `loom-panel.focus`: focus the panel.
- `loom-panel.settings`: open the settings dialog.
- `loom-panel.openTui`: open `git-loom tui` in a tab, in the panel's current folder.
  Its palette entry is "Open git loom TUI".
  The three are in the command palette, and bindable in `keys.json`.
  **Not built**

## Built from

- `mod.json`: `place: "none"`, `focusable: true`, `icon` (see Placement), palette entries for its commands.
  **Not built**
- One `main.js` view with roles chosen by `props()`: the panel, `settings`, `help`, `diff` (the float).
  **Not built**
- Settings in `shared("loom-panel.settings")`: `{ diff: "bottom" | "float", split, float: { w, h }, hidden }`.
  The float's place is kept by its window `key` with `keep`.
  **Not built**
- `loom.js`: runs the checks and `git-loom --agent status -f`, checks the schema, builds the rows.
  `diff.js`: the diff commands of the table.
  `folder.js`: finds the folder from `focused()` and `panes()`.
  **Not built**
- `exec(cmd, args, { cwd })` for every program: `git-loom`, `git` and `ls`.
  `init()` starts nothing while `checking()` is true.
  **Not built**
- The `O` tab starts as space-patrol starts its git loom tab:
  `hc run --bg --no-parent --rm --cwd <folder> --label herdr.space=<id> --label herdr.tab=<new id> git-loom tui`.
  **Not built**
- `install.sh` copies `mods/loom-panel/` to `${HERDR_APP_HOME:-~/.config/herdr-app}/mods/loom-panel`, as in herdr-space-patrol.
  **Not built**

## Watch out

- No git call of the panel writes the index: every one uses `--no-optional-locks`.
  A write would fire the folder watch, which reloads, which writes again: a loop.
- The `zz` and short IDs come from git-loom.
  The panel must not make its own.
- A worktree has its own paused state.
  The panel reads the folder's own repo.
- A mod reached through a symlink is not reloaded when its files change: copy it in (`install.sh`).
- A mod's popup stops its async work when it closes.
  The panel hands work that waits to the main view through shared state.
- The panel complements gitview and space-patrol's "git loom" menu item.
  It changes neither.

## Done when

- The ⟳ shows in the header, and is dim after `A`.
- An idle repo does not reload in a loop: the panel's own reads cause no watch events that reload it.
- A folder that does not exist shows "Folder not found".
- A `git-loom` that prints no JSON shows "git-loom gave no readable answer".
- A paused operation in a worktree shows only in that worktree's panel.
- A paused plain git rebase shows the panel's own text and no button.
- A commit in a linked worktree, made by an agent, shows without `R`.
- A build in a git-ignored folder does not reload the tree.
- With git-loom off the `PATH`, the panel shows the warning and `cargo install git-loom`.
- In a folder that is not a repo, it shows "Not a git repository".
- In a repo with a paused loom operation, it shows the message and the "Open git loom" button.
- In a repo with an integration branch, the tree matches `git-loom status -f`, row for row.
- Moving the cursor to a working file, a commit or a commit file shows the diff in the table.
- "Bottom" and "Float" each work, and the choice, the split and the float's place survive a restart.
- Focusing an agent pane in a worktree shows that worktree's tree.
- An agent's edit shows in the tree without `R`.
- `O` opens the TUI in a tab, and quitting it closes the tab.
- `Esc` in float mode closes the float, and `Esc` again returns to the pane.
- A remote space shows "Not supported on remote spaces".
- `herdr-app check ~/.config/herdr-app/mods/loom-panel` passes.
