# Loom Panel

A Herdr panel for the right sidebar.
It shows the state of the git repository in the active tab, as the git-loom status tree.
Select a working file or a commit, and its diff shows under the tree, in a floating window, or in a pane of the active tab.
It follows the folder of the active tab, so an agent's worktree shows when the agent works in one.

![Loom Panel](preview.png)

A rule with the marker **Not built** has no code yet.
Every other rule is in the code.
Each rule loses its marker when the code makes it true.

## What you see

- **Look**: as space-patrol, with theme colors only and no fixed hex.
  The header is 31px, with the title "git loom" and a gear button.
  Tree rows are 22px, with 8px between the sections of the tree.
  Secondary info is 11.5px `dim` text.
  The drag handle is 4px, and the diff title bar is 28px.
- **Panel header**: the title "git loom" and a gear button.
  The gear opens the settings dialog.
  While no diff title bar is on screen, the three view icons are beside the gear:
  with no tree, in "Float" before the first float since the pick or after you closed it,
  and in "Split" with no pane in the active tab.
  In "Float", a float closed for a row with no diff does not show them, so they do not come and go.
- **Folder line**: the repo folder with `~` for home, and the integration branch from `integration_branch`.
  A folder longer than 32 characters, with more than three names (`~` is not a name), shows `…/` and its last two names.
  An example is `…/worktrees/ios-widgets-small`.
  Any other long folder is cut at its end.
  The full folder is in its tooltip.
  When the space folder's repo has more than one worktree, the whole line opens a menu, with a `▾` at its right end.
  The menu has "Follow the focused pane", then each worktree with its branch, or "detached".
  A picked worktree is shown in the active tab until you pick "Follow the focused pane".
  Then the `▾` takes the accent color.
- **Notice line**: one line of dim text at the foot of the panel, for a short refusal such as a refused `Space`, and for the state after `A`.
  It clears on the next key.
  A reload sets no notice.
- **Tree**, filling the panel in "Float" and "Split" mode, and the top part in "Bottom" mode.
  One row per entity, in the order of `git-loom status -f`:
  the `[local changes]` header (`zz`), working files, branch names, commits, commit files, the upstream marker, and context commits.
  Empty groups come first, then the top of each stack down, as `branches` lists them.
  An empty branch group shows only its names.
  Commits in `loose_commits` show on the integration line, as the TUI draws them.
  Each row shows its short ID, except the upstream row and the context-commit rows, which have none.
  A commit row omits the abbreviated hash.
  The sections are the local changes, the loose commits, each branch group, and the upstream marker with its context commits.
- **Graph rail**, left of each row, as git-loom's status draws its graph (git-loom spec 001):
  - The integration line runs from a corner at `[local changes]` down to a dot at the upstream marker.
  - Each loose commit, and the upstream marker, has a dot on it.
  - Each branch group has a lane to the right of the integration line.
    It opens with a corner at its first name (`╭─`) and has a dot at each commit.
    On its last row it closes into the integration line (`├╯`).
  - A group stacked on the group below keeps its lane open into that group, as the TUI's `││` does.
  - An empty group opens and closes on its one row.
  - A short line leads from the lane to each branch name, and to `[local changes]`.
  - The lines are 2px, and the dots are 8px.
    The integration line and its dots are `muted`.
    Each branch group takes the next bright ANSI color for its lane, dots and join: `ansi12`, `ansi13`, `ansi14`, `ansi10`, `ansi11`, then again.
    The lines run on through the gaps between sections, and the rail sits at the same place on every row.
- **Id tags**: the short id of `[local changes]`, a branch or a commit is a rounded tag, 32×18px with a 5px radius.
  Its text is 12.5px semibold in the lane's color, on that color at 20% opacity.
  The tags of `[local changes]` and loose commits are `muted`, as the integration line is.
  File rows keep a plain `dim` id.
- **No connector rows**: the TUI's `├╯` rows are not rows here.
  A lane closes on a row, so the cursor has nothing to skip.
- **Row marks**:
  a collapsed commit with files shows a dim "(N files)";
  a branch shows its remote state (synced, different, gone, never pushed) as a shape, never only a color;
  a working file shows its `XY` status and is tinted when conflicted, dimmed when untracked, and plain when tracked;
  a marked row shows a `✓`.
  The cursor row has a subtle background.
- **Diff title bar**, in every mode: the row's title, then three icons that pick the diff view.
  In the "Split" pane, a click on an icon also gives the keyboard back to the panel.
  The icons are "Bottom" (`panel-bottom`), "Split" (`panel-right`) and "Float" (`float.svg`, a window over a window).
  The icon of the view in use has the `selected` background.
- **Diff, "Bottom" mode**: under the tree, with a 4px drag handle between the two, then the title bar.
  The diff has no colors from git.
  Lines are colored by their first character, with the theme's added and removed colors.
  When the diff holds more than one file, a 2px line in `border` sits above each file after the first.
  A commit's header sits on a band in `raised` at 60% opacity, from its `commit` line to the end of its message.
  The `commit` line is semibold in the theme's yellow, and the `Author` and `Date` fields are `dim`.
  The subject is semibold, and the rest of the message is `muted`.
  While the diff of a new row loads, the area shows a dim "Loading...".
- **Diff, "Float" mode**: a window over the Herdr window, with the title bar and a close button.
  A drag of the right edge, the bottom edge or the bottom-right corner resizes it live.
  The left and top edges do not resize it: Herdr has no call to move a window.
  The grab areas are 6px wide and transparent.
  They lie over the content, and the diff runs to the window's right and bottom edges.
  A drag of the title bar moves it.
  It first opens centered over the whole Herdr window, 60% wide and 70% high.
  The tree takes the whole panel.
- **Diff, "Split" mode**: a pane on the right of the focused pane in the active tab, with Herdr's pane header.
  Under the header is the title bar.
  The tree takes the whole panel.
- **Settings dialog**: a switch "Auto-reload", on by default,
  and a switch "Show hidden branches", off by default.
  Changes apply at once.
  The dialog closes on `Esc`, `q` or `Enter`, and has a "Done" button.
- **Empty states**, each replacing the tree with a message, centered in its place.
  The first line is 15px, and the others are 14px `muted`; the words wrap, centered.
  A warning has a 22px ⚠ above the text, and a second line, such as the folder, is 13px `dim`.
  A command shows in a box, in Herdr's terminal font at 13px, the font of the diff.
  A command is text in backticks, or a command after a colon at the end of a line that starts with `git`, `git-loom`, `loom` or `cargo`.
  The "Open git loom" button is under the text.
  The states:
  - git-loom not installed: a warning and the line `cargo install git-loom`.
  - Folder not found: "Folder not found", with the folder.
  - Not a git repo: "Not a git repository", with the folder.
  - A paused git-loom operation: git-loom's message as the text, and a button "Open git loom" that opens the TUI.
  - A paused plain git operation (no git-loom state): the panel's own text for the kind, such as "A git rebase is in progress. Finish it with `git rebase --continue` or `git rebase --abort`.", and no button, since the TUI cannot continue it.
  - A remote space: "Not supported on remote spaces".
  - No folder for the active tab: "No folder".
  - An answer with no readable JSON, or an error with no `message`: "git-loom gave no readable answer (exit N)", with the first line of its stderr.
  - A graph schema other than 1: a message that names the schema found and the one supported.
  - Any other error, a repo with no upstream or integration branch included: git-loom's own `message`, as is.
  - An error while loading that no other state covers: "The panel could not load the tree", with the error text.
- **Loading**: before the first load result, and after a folder change until the new load lands, the tree area shows a dim "Loading...".
- **Help dialog** (`?`): the keys of the panel, in groups.

## How it behaves

### Data

- **Tree source**: `git-loom --agent status -f`, run in the folder, parsed as JSON.
  The graph has `schema`, `integration_branch`, `cwd_prefix`, `local_changes`, `branches`, `loose_commits`, `upstream` and `context_commits`.
  The panel never parses the rendered tree.
  See [ADR-001](docs/decisions.md#adr-001-data-source-contract).
- **Order of checks** on each load, stopping at the first that applies:
  1. The active space is on another machine: "Not supported on remote spaces", with no `git` call.
  2. `git rev-parse --show-toplevel` in the folder.
     If `exec` rejects, show "Folder not found".
     If git exits non-zero, show "Not a git repository" with the folder.
  3. The paused check, below.
  4. `git-loom --agent status -f`, with `-n` and `--all` as the settings say.
     If `exec` rejects here, the folder is known good, so show the not-installed warning.
     This is the one detector for a missing git-loom.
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
    - Rebase (`rebase-merge` or `rebase-apply`): "A git rebase is in progress. Finish it with `git rebase --continue` or `git rebase --abort`."
    - Merge (`MERGE_HEAD`): "A git merge is in progress. Finish it with `git merge --continue` or `git merge --abort`."
    - Cherry-pick (`CHERRY_PICK_HEAD`): "A git cherry-pick is in progress. Finish it with `git cherry-pick --continue` or `git cherry-pick --abort`."
    - When several exist, rebase wins, then merge, then cherry-pick.
  - `loom/state.json` wins over all three.
- **Schema**: the panel reads `graph.schema` first and accepts only 1.
  Any other value shows the schema empty state, and no tree.
- **Hidden branches**: with "Show hidden branches" on, `status` runs with `--all`.
  The setting is global and kept across restarts.
- **Git calls** use `--no-optional-locks`, and never write the index.
- **Config** is read with `git config --get` in the folder: `loom.statusContext` on each folder change, and `loom.tuiTabWidth` on each reload.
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
  The array is newest first, as the tree draws it: the first entry is the newest and the last the oldest.
  The branch form equals the TUI's `<parent-of-oldest-owned>..<tip>`.
  An oldest commit with no parent uses the empty tree as the base (`git hash-object -t tree /dev/null`).
  Co-located names share one diff, and a stacked branch shows only its own commits.
- **Diff text limits**:
  above 512 KB of diff text, the first part shows, then "(diff truncated, open git loom for more)".
  This holds for every row, untracked files included.
  The cut counts characters (`text.length`), and falls at a line end.
  An `exec` rejection shows its message as an error.
  A binary file shows "binary file".
  Tabs expand to `loom.tuiTabWidth` spaces, else 4.
  A value below 1 or unparsable is ignored.
  Long diff lines stay whole, with no wrapping.
  The diff scrolls sideways, by shift-wheel or trackpad, in every mode.
- **Folder**: the worktree picked in the folder line's menu for the active tab, else the live folder of the focused terminal or agent pane in the active tab.
  - The menu lists `git worktree list --porcelain` in the space folder, without bare and prunable entries.
    The list loads again for a new space, after each tree load, and when the menu opens.
    A pick that is no longer in the list is dropped.
  - The focus on a mod pane keeps the last folder.
  - With no focused terminal, the folder last shown for that tab gives it.
    A tab that has shown none uses its first terminal.
  - A Claude Code pane gives its session's folder instead, so the tree follows the session into a worktree.
    Claude Code keeps its process in the folder it started in, so the pane's live folder stays there.
    The session's folder is often a subfolder of the repo, which git-loom accepts.
  - The panel finds the config folder with the session file `<config>/sessions/<pid>.json` once per process.
    `<config>` is the process's `CLAUDE_CONFIG_DIR`, read with `ps -wwE`, else `~/.claude`, else a `~/.claude-*` folder.
    With no session file, it looks on each look for the first 10 s, then about every 30 s.
  - It reads the session file on each look, since a new session (`/clear`, `/resume`) in the same process gets a new id.
    The file names the transcript `<config>/projects/<start folder>/<sessionId>.jsonl`.
    The start folder's name there has each character other than a letter or digit as `-`.
  - The folder is the last `cwd` in the last 64 KB of the transcript, or in the last 1 MB when those hold none.
    It is read at once for a newly focused Claude Code pane, then every 2 s while one has the focus.
  - A read that finds no folder keeps the folder from before, also for a new session, and the log notes it once.
    A new session (`/clear`) does not move the process, and a resumed one has its folders in its transcript.
    With no folder yet, the session's start folder stands in; with no session file, the pane's live folder.
  - The session's folder counts only while the same process runs in the pane.
    When Claude Code exits, or a new one starts there, the pane's own folder is back until the new session is read.
  - A change of folder reloads the tree at once.
  - A tab switch does the same.
  See [ADR-004](docs/decisions.md#adr-004-the-panel-follows-the-active-tab).
- **Remote spaces**: the active space on another machine shows "Not supported on remote spaces".

### Tree

- **Commits are collapsed** by default.
  Opening one shows a row per changed file, with its `<commit-sid>:<index>` ID.
- **Local changes start open**, with every staged, unstaged and untracked file.
  A closed header row shows "(N files)" ("(1 file)" for one), as a closed commit row does.
- **Open state** is keyed by commit OID, so it survives a reload.
  A commit with a new OID closes again.
- **The cursor row** decides the diff.
  Moving the cursor shows the diff of its row.
  In "Float" mode the float follows the cursor live, with no click.
  **Marked rows** are the rows set with `Space`.

### Keys

The keys work while the panel has focus.
They are the TUI's keys from spec 020, for the parts the panel has.
See [ADR-002](docs/decisions.md#adr-002-v1-key-scope).

- **Move**: `↑`/`k` and `↓`/`j` move the cursor in the tree.
- **Open and close**: `→`/`l` opens, `←`/`h` closes, and `Enter` toggles the row open or closed, as git-loom's TUI does.
  `←` on a commit file jumps to its commit and closes it.
  `←` on a working file jumps to the `[local changes]` header and closes it.
- **`Space`** toggles the mark of the cursor row, and moves down.
  Marked rows hold one class of row: the header, working files, branch names, commits or commit files.
  A row of another class is refused with `selection holds <class>; Esc clears it` in the notice line, as in the TUI.
  The marks and the cursor stay put.
  On the upstream row or a context-commit row, `Space` changes no mark and shows "Cannot mark this row" in the notice line.
  The cursor still moves down, as on any row.
  The marks clear on reload, and when a row closes the rows it hides drop out.
- **`Tab`** switches the arrow keys between tree and diff, in every mode.
  With the diff focused, `↑`/`k` and `↓`/`j` scroll it.
  `PgUp` and `PgDn` always scroll the diff a page.
  The panel keeps the keyboard in "Float" and "Split" mode.
  Click focuses and moves.
  The wheel scrolls the tree, and the float or the pane directly.
- **`R` and `F5`** reload the tree at once, whether auto-reload is on or off.
- **`A`** flips the "Auto-reload" setting.
  The notice line then shows "Auto-reload is on" or "Auto-reload is off".
- **`+` (or `=`) and `-`** show one more or one fewer context commit before the base, and reload.
  The count starts at `loom.statusContext`, else 1, with a floor of 1.
  It is kept for the session only.
  The panel passes it as `-n`.
- **`?`** toggles the help dialog.
  The help dialog closes on `Esc`, `q` or `?`.
- **A closed dialog** gives the keyboard back to the panel, when the panel had it as the dialog opened.
  This holds for the help and the settings dialog.
- **`O`** (`shift-o`, or the character "O") runs `loom-panel.openTui`.
  It opens `git-loom tui` in a new Herdr tab of the active space, in the panel's current folder, for actions.
  The tab closes when the TUI ends.
  The tab runs the full path that `command -v git-loom` finds: `hc run … -- <path> tui`.
  A refusal shows as a Herdr toast, not in the notice line.
  The refusals are: no active space, a remote space, no folder, a folder that is missing, git-loom not found, and a failure of `hc`.
  Once Herdr lists the tab, the panel shows it and names it "git loom".
- **`Esc`** does one step per press:
  it closes the float if open, else clears the marked rows if any, else gives the keyboard back to the pane that had it.
- **`q`** always gives the keyboard back at once, as space-patrol does.
- **Focus command**: `mod.open:loom-panel-focus` brings the panel to the front and gives it the keyboard.
  It selects the panel's tab in each stack that holds it, shows each hidden column above it, then sends `loom-panel.focus`.
  A layout without the panel gives a Herdr toast, and so does an error.
  It is bindable in `keys.json`.
  The repo ships a `keys.json`, as herdr-space-patrol does, with `cmd-alt-l` bound to `mod.open:loom-panel-focus`.
  `install.sh` adds the binding, as "Install" below says.
  The panel remembers the pane that had focus.
- **No resize keys.**
  `Ctrl-←` and `Ctrl-→` (the TUI's pane width) have no meaning here.
  The drag handle sets the "Bottom" split.
  The float is resized by its right and bottom edges.
- **Action keys, for a later milestone**: `c` `C` `f` `F` `m` `s` `S` `b` `d` `a` `r` `M` `U` `u` `p` `P`, with the action log (`L`) and the trace (`T`) they need.
  Until then, `O` is the way to act.
  **Not built**

### Refresh

- **Auto-reload** is a global setting, on by default and kept across restarts.
  With it off, no event and no timer reloads.
  When it turns on, the panel compares at once.
  While a load runs, or the window is hidden, it compares at the next chance.
- **Watched folders**: the repo's top folder from `git rev-parse --show-toplevel`, which holds the working tree.
  In a linked worktree, `.git` is a file there, and the state is elsewhere:
  `HEAD`, the index, `rebase-merge` and `loom/state.json` live in the worktree's own dir (`git rev-parse --absolute-git-dir`), and the refs in the common dir (`git rev-parse --git-common-dir`).
  The panel also watches each of those two folders that lies outside the top folder.
- **Events** reload the tree, with a throttle that is leading and trailing:
  the first event reloads at once, and events inside the next 2 s cause one more reload when that window ends.
  Events inside that window are filtered the same way as the first one.
  So an agent's edit shows within about 2 s.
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
- **One load at a time.**
  A request during a load waits and runs once after it, and the last request wins.
  A result for a folder that is no longer current is dropped.
- **A slow timer**, every 10 s, is the fallback for a watch that is reclaimed or rejected.
  It compares `HEAD`, the output of `git for-each-ref` and the output of `git --no-optional-locks status --porcelain=v2`.
  A difference reloads the tree.
  It costs three git calls per run, which is accepted for a fallback.
  When the panel has not drawn for 30 s, it slows to every 60 s, and goes back to its normal rate at the next draw.
- **No notice** shows after a reload.
- **A successful load** records what the timer compares.
  A failed load keeps the old record, shows its error, and the next event or timer retries.
- **A change of folder** reloads at once, and watches the new folders.
- **No check** while the window is hidden (`window()?.visible` is false), or while the space is remote.
  Herdr gives a mod no "shown" signal, so the panel cannot tell a hidden column or tab from a visible one.
  A visible window with a panel that has not drawn only slows the timer, as above.
  Watch events reload as usual.

### Diff view

- **One global setting**, "Diff view": "Bottom", "Float" or "Split".
  It is kept across restarts, as is "Show hidden branches".
  It is chosen by the icons in the diff's title bar, or in the panel header when no title bar is on screen.
  A choice shows the diff again, even after you closed it, and lets a split that failed try again.
  See [ADR-005](docs/decisions.md#adr-005-one-diff-view-setting).
- **Bottom**: the diff is under the tree.
  A drag handle between them sets the split, and the size is kept.
- **Float**: a movable window.
  Its size and place are kept across restarts.
  It follows the cursor row live.
  It shows only for a row with something to see.
  A row whose diff is only "no changes" or "no commits of its own" closes it,
  and the next row with a diff opens it again.
  While a row's diff loads, the float stays as it is.
  `Esc` or its close button hides it.
  It opens again when you pick a row: a key that moves the cursor, or a click on a row.
  A space or folder change, a tree reload, or a tree that goes and comes back keeps it hidden.
- **Split**: a pane on the right of the focused pane in the active tab.
  It opens for the first row with something to see, as the float does.
  It follows the cursor row live.
  It stays in the tab where it opened, through other tabs, empty rows and reloads.
  Other tabs get no pane while it is open.
  Herdr keeps it with its tab across restarts.
  Its width is kept: a new pane opens at the last width the pane had.
  The keyboard stays where it was when the pane opens.
  Closing the pane hides it until you pick a row; it then opens in the active tab.
  Another diff view closes it.
  `Esc` does not close it.
  A click on it leaves the keyboard with the panel, and `q` returns to the pane you focused last.
  With no panel open, a click on it gives it the keyboard, which it does not use.
  The pane keeps the last diff while the panel is closed.
  A pane that Herdr restores shows "Pick a row in the git loom panel." until the panel hands it a diff.

### Placement

- **A block in `sidebar-right`.**
  `install.sh` adds it, and the README gives the JSON line to add it by hand.
- **A tab by itself**: space-patrol's right-sidebar tabs take a mod that adds itself to the column.
  The tab has the title "git loom" and its own icon.
  The mod ships `icon.svg` and names it in its own `mod.json` with the key `icon`.
  Herdr's `mod.json` has no `icon` field: this key is a convention between the owner's mods.
  The tab shows the icon only after space-patrol reads the key.
  That is a change in the herdr-space-patrol repo, not here.
  See [ADR-003](docs/decisions.md#adr-003-placement-and-overlap).
  **Not built**

### Install

- `install.sh` works in `${HERDR_APP_HOME:-$HOME/.config/herdr-app}`.
  It copies both mods, then adds the block and the key where they are missing.
  `--copy-only` copies the mods and leaves the layout and `keys.json` alone.
- **The block** goes into the shown layout, the one `shared.json` names, else `main`.
  It goes at the end of the one stack in the `sidebar-right` column, or of the column when that has no stack or several.
  A layout that has the panel anywhere stays as it is.
- **The key** is `cmd-alt-l` for `mod.open:loom-panel-focus`, in `"global"`.
  It is added only when the layout has the panel, and `install.sh` says so when it is not.
  A binding to `loom-panel.focus` becomes the new one.
  A binding to any other command, in any section, stays, and `install.sh` names it.
- **Files it leaves alone**, with a message that says what to add by hand:
  a layout of Herdr's own (`installed.json` lists it), a layout with no `sidebar-right` column,
  a file it cannot read or write, and a file whose formatting a rewrite would lose.
  It does not create a missing `keys.json`.
  With no `python3`, it only copies the mods.
- Before its first change to a file, it copies the file to `<name>.before-loom-panel`.
  A backup that exists stays.
  It writes a file in one step, so Herdr never reads half of it.
  See [ADR-007](docs/decisions.md#adr-007-installsh-adds-the-block-and-the-key).

### Commands

- `mod.open:loom-panel-focus`: bring the panel to the front and focus it.
  It works while the panel's tab is hidden.
- `loom-panel.focus`: focus the panel, while it shows.
- `loom-panel.settings`: open the settings dialog.
- `loom-panel.openTui`: open `git-loom tui` in a tab, in the panel's current folder.
  Its palette entry is "Open git loom TUI".
  It and `loom-panel.settings` work only while the panel shows.
  The palette lists `mod.open:loom-panel-focus`, `loom-panel.settings` and `loom-panel.openTui`.
  `loom-panel.focus` has no palette entry.
  All four are bindable in `keys.json`.

## Built from

- `mod.json`: `place: "none"`, `focusable: true`, `icon` (see Placement), palette entries for its commands.
  `icon.svg` is the icon, and `jsconfig.json` is for the editor.
- `main.js`: one view with roles chosen by `props()`: the panel, `settings`, `help`, `diff` (the float), `pane` (the "Split" pane).
- Settings in `shared("loom-panel.settings")`: `{ diff: "bottom" | "float" | "split", split, float: { w, h }, paneW, hidden, auto }`.
  The float's place is kept by its window `key` with `keep`.
  A key in the settings as `float.key`, which an older version saved, is still used.
- The float is sized by its content once its size is in pixels: the view sets its own width and height.
  The first open uses shares of the window (60% × 70%); the first size report saves pixels and opens it again in its place.
- Herdr keeps a window's top left, and has no call to move a window, so only the right and bottom edges resize it.
- The "Split" pane is `pane.split {direction: "right", mod, props: { diffPane: true }}`.
  Every pane of this mod in `panes()` is a "Split" pane: the panel is a layout block, not a pane.
  The pane saves its width (`paneW`) at each size report, except while it is zoomed.
  A pane the panel just opened first resizes to `paneW` with `pane.resize`.
  That moves the pane's nearest border, so a resize that goes the wrong way is sent again the other way.
  After two tries it stops, and the width a resize leaves is not saved.
  A size report that comes before Herdr lists the pane waits for the listing, for up to 2 s.
  After three splits whose pane never shows, the panel stops splitting until "Split" is chosen again.
  A pane that Herdr restores with its tab keeps its size.
  A click on the pane gives the keyboard back to the panel, through `loom-panel-focus`.
- The other files of `mods/loom-panel/`:
  - `loom.js`: runs the checks and `git-loom --agent status -f`, checks the schema, builds the rows.
  - `diff.js`: the diff commands of the table.
  - `diffpane.js`, `float.js` and `split.js`: the diff under the tree, the float window and the "Split" pane.
  - `folder.js`: finds the folder from `focused()` and `panes()`.
  - `agent.js`: finds a Claude Code session's folder from its session file and transcript.
  - `tree.js`: the cursor, the open state and the marks.
  - `rail.js`: which lines and dots each row's rail has.
  - `watch.js`: the folder watch, the ignore filter and the fallback timer.
  - `rules.js`: the Esc step, the float and "Split" pane rules, the split limits, and the long-folder shortening.
  - `settings.js`: the settings dialog.
  - `modes.js`: the diff view icons and the diff title bar.
  - `store.js`: the settings in shared state.
  - `tui.js`: opens `git-loom tui` in a tab.
- `mods/loom-panel-focus/`: a launcher that draws nothing and closes itself, a 2 px window without a frame.
  `reveal.js` finds the `layout.show` and `layout.select` commands from `layout()`, and `main.js` runs them.
  It waits 150 ms after a change, since the panel hears commands once it is drawn.
- `exec(cmd, args, { cwd })` for every program: `git-loom`, `git`, `ls` (the paused check), `sh` (the check-ignore stdin, `command -v git-loom` and the session file search), `tail` (the transcript) and `test` (the folder check for `O`).
  `hc` starts the TUI tab.
  `init()` starts nothing while `checking()` is true.
- The `O` tab starts as space-patrol starts its git loom tab:
  `hc run --bg --no-parent --rm --cwd <folder> --label herdr.space=<id> --label herdr.tab=<new id> -- <full path of git-loom> tui`.
- `install.sh` is POSIX `sh` with `rsync`, and a `python3` script inside it edits the JSON.

## Watch out

- No git call of the panel writes the index: every one uses `--no-optional-locks`.
  A write would fire the folder watch, which reloads, which writes again: a loop.
- The `zz` and short IDs come from git-loom.
  The panel must not make its own.
- A worktree has its own paused state.
  The panel reads the folder's own repo.
- Herdr sends `<mod>.<command>` to shown copies only.
  A key bound to `loom-panel.focus` does nothing while another tab of the sidebar is in front.
- The launcher's 150 ms wait is fixed, and Herdr does not say whether a command arrived.
  A panel that draws later shows, but does not get the keyboard.
- Herdr keeps a `keys.json` with any edit as the owner's, so new default shortcuts need adding by hand.
- A mod reached through a symlink is not reloaded when its files change: copy it in (`install.sh`).
- A mod's popup stops its async work when it closes.
  The panel hands work that waits to the main view through shared state.
- The panel complements gitview and space-patrol's "git loom" menu item.
  It changes neither.

## Done when

- With "Auto-reload" off, an edit shows only after `R`, also after a restart.
- In Float mode, a float closed with `Esc` stays hidden after a change of space and back.
- It shows again after `j` in the tree, or after a click on a row.
- In Float mode, a row with no changes shows no float, and closes an open one.
- A second `install.sh` changes no byte of the layout or `keys.json`.
- With another sidebar tab in front, `cmd-alt-l` shows the panel and gives it the keyboard.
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
- "Bottom", "Float" and "Split" each work, and the choice, the split, the float's place and the pane's width survive a restart.
- In Split mode, the pane opens beside the focused pane, and the keyboard stays where it was.
- In Split mode, a new pane opens at the width the last pane had.
- Focusing an agent pane in a worktree shows that worktree's tree.
- An agent's edit shows in the tree without `R`.
- `O` opens the TUI in a tab, and quitting it closes the tab.
- `Esc` in float mode closes the float, and `Esc` again returns to the pane.
- A remote space shows "Not supported on remote spaces".
- `herdr-app check ~/.config/herdr-app/mods/loom-panel` passes.
