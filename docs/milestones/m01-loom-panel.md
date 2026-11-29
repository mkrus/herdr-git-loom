# Milestone 1: Loom panel v1

`RECIPE.md` is the spec, and it wins where this plan differs.
It binds `cmd-alt-l` to `mod.open:loom-panel-focus`, where this plan names `loom-panel.focus`.

## The request

The owner wants a Herdr panel for the right sidebar.
It shows the git-loom status tree of the repo in the active tab, with the diff of the selected row.
It follows an agent into its worktree, and it reloads when an agent edits files.
It supports the TUI's view keys, and one key that opens the TUI for actions.

## The problem

The owner must leave the agent view to see the loom tree.
The "git loom" menu item of space-patrol opens the whole TUI in a tab.
There is no always-visible tree beside the agents.

## Scope

Every rule in [RECIPE.md](../../RECIPE.md) marked **Not built**, except the action keys.
That is the panel, the checks and empty states, the tree, the diffs ("Bottom" and "Float"), the view keys, the refresh, the settings dialog, the help dialog and the three commands.
Files: `mods/loom-panel/`, `install.sh`, `keys.json`, `README.md`.

## Not in this milestone

- The action keys `c C f F m s S b d a r M U u p P`, with `L` and `T` ([ADR-002](../decisions.md#adr-002-v1-key-scope)).
- Any write to the repo.
- Remote spaces: only the message.
- Reading the `icon` key of `mod.json` in the right-sidebar tabs.
  That is a change in [herdr-space-patrol](https://github.com/mkrus/herdr-space-patrol) (its `panels.js` picks an icon by mod name).
  Follow-up for that repo; until it lands, the tab shows no icon.
- Editing a layout.
  The owner adds the block by hand.
- Tests.
  The project has none, and the sibling has none.

## Design by part

The whole mod is one view, as in space-patrol.
Patterns come from `mods/space-patrol/` in [herdr-space-patrol](https://github.com/mkrus/herdr-space-patrol): `main.js` for focus and `q`, the settings dialog and `shared` state, `panels.js` for the right sidebar, `launch.js` (line 72) for the `hc run` call of the git loom tab, `store.js` for kept settings.
The coding step reads them again, and reads `herdr.d.ts` and `gpui-kit.d.ts` for the real API.

### Files

| File | Role |
|------|------|
| `mods/loom-panel/mod.json` | `place: "none"`, `focusable: true`, `icon`, palette entries for the three commands |
| `mods/loom-panel/main.js` | One view, roles by `props()`: panel, `settings`, `help`, `diff` (float). Keys, focus, layout of the parts |
| `mods/loom-panel/loom.js` | The checks, `git-loom --agent status -f`, schema check, rows |
| `mods/loom-panel/diff.js` | The diff commands of the table, the cache, the cap, tab expansion |
| `mods/loom-panel/folder.js` | The folder from `focused()` and `panes()` |
| `mods/loom-panel/watch.js` | Folder watch, throttle, ignore check, slow timer |
| `mods/loom-panel/store.js` | `shared("loom-panel.settings")` and its defaults |
| `mods/loom-panel/icon.svg` | The tab icon |
| `mods/loom-panel/jsconfig.json` | As in the sibling |
| `install.sh` | As in the sibling, with the name `loom-panel`; it also checks the key `cmd-alt-l`.<br>It reads `keys.json` in `${HERDR_APP_HOME:-$HOME/.config/herdr-app}`, the folder it installs into.<br>It uses `grep` for the `"cmd-alt-l"` line in any section, as `install.sh` is POSIX `sh`.<br>It warns when another command holds the key, and it never edits that file. |
| `keys.json` | `cmd-alt-l` bound to `loom-panel.focus` in the `"global"` section, as the sibling's does, for the owner to merge by hand, as in herdr-space-patrol |
| `.gitignore` | `gpui-kit.d.ts` (the profile: never commit it) |

The names `watch.js` and `store.js` are the plan's choice; the spec names only the first three modules.

### Data (`loom.js`)

- Check order as in the spec: remote, `git rev-parse --show-toplevel`, paused, `git-loom --agent status -f`.
- Paused: one `git rev-parse --path-format=absolute --git-path ...` call, then `ls -d`.
  The coding step reads which paths `ls` printed, not its exit code.
- Every `git` call has `--no-optional-locks`.
  This is the guard against a reload loop.
- `-n` is the session count, starting at `loom.statusContext` (else 1, floor 1).
  `--all` follows the "Show hidden branches" setting.
- Rows are built in the order of the JSON, from the spec's "Tree" rule.
  The panel makes no ID.
- Error answers: the `message` as is, except the panel's own messages listed in ADR-001.

### Diff (`diff.js`)

- One function per table row, run with `exec("git", [...], { cwd })`.
- Cache by row key until the tree reloads.
- Cap at 512 KB, with the truncated line.
  Handle an `exec` that returns the 8 MiB cap, and one that rejects for size.
- Color a line by its first character, with the theme's added and removed colors.
- Lines stay whole, with no wrap.
  The diff scrolls sideways by shift-wheel or trackpad, in "Bottom" and in "Float" mode.
- `git diff --no-index` exit 1 is not an error.

### Refresh (`watch.js`)

- `watchFolder` on the top folder, plus the git dir and the common dir when they lie outside it.
- Leading and trailing 2 s throttle.
- `git check-ignore -z --stdin -v -n` as the spec says.
- A 10 s timer that compares `HEAD`, `git for-each-ref` and `git --no-optional-locks status --porcelain=v2`.
  It runs only while the window and the panel show.
- One load at a time; the last request wins; a result for an old folder is dropped.

### Open facts the coding step must confirm in the app

| Fact | Step | If it fails |
|------|------|-------------|
| Commit order inside a JSON branch group: newest first | 4 | Reverse the list in `diff.js` and in the rows, and tell the owner; the spec says "should" |
| A float window keeps its size by `key`/`keep` | 5 | Keep the size in `shared` too, as the spec's settings shape says |
| What `exec` returns at its 8 MiB cap, or if it rejects | 4 | Handle both, as the spec says |
| How `-n` counts context commits | 2 and 3 | Make `+` and `-` match what `git loom status -n` shows; tell the owner if the floor differs |

## Schema

No database.
Kept settings: `shared("loom-panel.settings")` as `{ diff: "bottom" | "float", split, float: { w, h }, hidden }`.
The first run has the defaults (`bottom`, a default split, 60% by 70%, `hidden: false`).

## The API

No public API changes.
New commands: `loom-panel.focus`, `loom-panel.settings`, `loom-panel.openTui`.

## Privacy

The panel reads repo text and runs local programs only.
It sends nothing to a server.

## Planning flags

- **Layout by hand.**
  The owner adds the `sidebar-right` block.
  The README gives the JSON line.
  `install.sh` never edits a layout.
  The mod shows nothing until then.
- **`keys.json`.**
  The repo ships one with `cmd-alt-l` bound to `loom-panel.focus`.
  The owner merges it by hand, and the README says so.
  `install.sh` checks that the key is free.
  It reads `keys.json` in `${HERDR_APP_HOME:-$HOME/.config/herdr-app}`, and never edits it.
  The key counts as free when it is unbound, or already bound to `loom-panel.focus`.
- **New external programs run with `exec`:** `git-loom` (`--agent status -f`), `git` (`rev-parse`, `config --get`, `diff`, `show`, `check-ignore`, `for-each-ref`, `status`, `hash-object`), `ls` (paused check).
  `hc run` starts the TUI tab.
- **New decision records:** none.
  ADR-001 to ADR-006 cover the design.
- **Migration:** none.
- **New setting:** the kept settings above.
  **New environment variable:** none.
- **Runbook:** none exists.
- **Another repo:** the tab icon needs a change in herdr-space-patrol.
  It is outside this milestone.
- **`init()` rule:** nothing starts and nothing writes while `checking()` is true.
  `herdr-app check` still runs `exec`, so the checks run for real.

## Tests that must exist

The project has no tests.
The "tests" are tries in the running app, and `herdr-app check`.
Each step ends with a check list; the coding step runs it and shows `herdr-app shot` output.
Fixtures are real folders made by hand: a git-loom repo with an integration branch, a linked worktree, a folder with no git, a repo with a paused rebase, one with a paused loom operation.

| Spec rule | Try |
|-----------|-----|
| Look, header, folder line | Shot of the panel in a loom repo; no fixed hex in the code |
| Tree matches `git-loom status -f` | Compare rows with `git-loom status -f` in a repo with stacked branches, loose commits, an empty branch and an upstream |
| Row marks | Shot with a collapsed commit, each remote state, each file state, a marked row |
| Empty states | Each one of the nine: rename `git-loom` off the PATH for one try (with `PATH` set in a test launch, not by editing system files), missing folder, non-repo, paused loom, paused rebase, a remote space, a stub `git-loom` that prints text and one that exits with no message, a schema 2 stub, a no-upstream repo |
| Order of checks | Remote space makes no `git` call (check with a `git` shim on PATH that logs) |
| Paused, in a worktree | Pause a rebase in one worktree; the other worktree's panel shows its tree |
| Hidden branches | Switch on; the tree gains the hidden branch; the setting survives a restart |
| Config `-n`, `loom.tuiTabWidth` | Set each with `git config`; check the count and the tab width |
| Diffs, each table row | Cursor on each row kind; compare with the command's output |
| Diff limits | A file over 512 KB, an untracked large file, a binary file, a diff over 8 MiB |
| Folder following | Focus a terminal in another folder, an agent in a worktree, a mod pane, and no terminal |
| Tree keys | Each key of the spec's "Keys" list, with the TUI as the reference |
| `Space` refusal | Mark a commit, then a working file: notice shows, marks stay; reload clears |
| `Space` on upstream or context commit | No mark changes; notice shows "Cannot mark this row" |
| Sideways scroll | A diff with a very long line: it stays whole; shift-wheel and trackpad scroll sideways, in "Bottom" and "Float" |
| Key check | `install.sh` with a scratch `HERDR_APP_HOME`: with `cmd-alt-l` unbound it stays quiet; bound to another command it warns and still installs; bound to `loom-panel.focus` it stays quiet |
| Float mode | Opens, follows the cursor, resizes, `Esc` closes, cursor move opens again, survives restart |
| Refresh | Agent edit in a worktree shows without `R`; a build in an ignored folder does not reload; idle repo shows no reload loop (watch the log); `A` off stops all reloads |
| Slow timer | Block the watch (or stop it) and change a ref; the timer reloads within 10 s |
| `O` | Opens the TUI tab in the folder; quitting it closes the tab |
| `herdr-app check` | Passes, for each step |

Failure paths in the table: no `git-loom`, no folder, no repo, bad JSON, bad schema, `exec` size rejection, `check-ignore` exit 128.
Shapes a real client sends: a repo with no integration branch, one with a detached `HEAD`, a worktree whose `.git` is a file.
The detached `HEAD` case shows whatever git-loom answers, as is; the coding step notes what it saw.

## Delivery

Each step is one branch.
Each one passes the profile's gate: `./install.sh`, then `herdr-app check ~/.config/herdr-app/mods/loom-panel`, then a try in the app with `herdr-app shot`.
Every commit subject is a short imperative sentence with no prefix.
Step 8 removes the **Not built** markers from `RECIPE.md`, since the coding role may not write it.

### Step 1: Install and an empty panel

Subject: "Add the loom-panel mod skeleton"

- Files: `install.sh`, `keys.json`, `.gitignore`, `mods/loom-panel/mod.json`, `main.js`, `folder.js`, `store.js`, `icon.svg`, `jsconfig.json`.
- A panel with the 31px header (title "git loom", gear with no action yet, ⟳ dim) and the folder line.
  Step 1 shows the folder; step 2 adds the integration branch, which needs the data.
- `folder.js` follows the active tab as ADR-004 says.
- `loom-panel.focus` works, with `q` and `Esc` returning the keyboard.
- Step 1 adds only the `focus` palette entry.
  Steps 5 and 7 add the other two.
- `install.sh` checks that `cmd-alt-l` is free in the `keys.json` in `${HERDR_APP_HOME:-$HOME/.config/herdr-app}`.
  The key is free when it is unbound, or bound to `loom-panel.focus`.
  The check warns if it is not.
- `keys.json` binds `cmd-alt-l` to `loom-panel.focus` in `"global"`.
- Done when: `./install.sh` and `herdr-app check` pass.
  The key check warns when another command holds the key.
  The owner's block shows the panel with the folder line.
  The folder changes with the focused pane, including an agent in a worktree.
- Spec "Done when" covered: focusing an agent pane in a worktree shows that worktree's folder.

### Step 2: Load and show the tree

Subject: "Show the git loom status tree"

- Files: `loom.js`, `main.js`, `store.js`.
- The checks, the schema check, the JSON rows, the row marks (remote state shapes, file status, "(N files)"), the empty states, one load at a time, `R` and `F5`.
- `-n` from `loom.statusContext`; `--all` from the setting (default off).
  Confirm how `-n` counts.
- The notice line exists here with no text yet.
- Done when: the spec's "Done when" items for empty states pass.
  These are: folder missing, no `git-loom`, not a repo, bad JSON, paused loom, paused plain rebase with no button, and remote space.
  The tree matches `git-loom status -f` row for row.
- A paused loom shows git-loom's message with no button.
  The button arrives in step 7.

### Step 3: Cursor, keys, marks, help

Subject: "Add the tree keys and the help dialog"

- Files: `main.js`.
- Cursor row, `↑↓jk`, open and close (`→lEnter`, `←h`, jump to commit), commit open state by OID, local changes start open, `Space` marks with the refusal notice, `+`/`=`/`-`, `?` help dialog, click and wheel.
- `Space` on the upstream or a context-commit row shows "Cannot mark this row".
  The cursor still moves down.
- `Esc` order: it clears marks, then gives the keyboard back (the float step adds the first part).
- Done when: each key matches the TUI; the notice clears on the next key; marks clear on reload; when a row closes, the marked rows it hides drop out; the help dialog lists the keys in groups.

### Step 4: Diffs in "Bottom" mode

Subject: "Show the diff of the selected row"

- Files: `diff.js`, `main.js`, `store.js`.
- All eight table rows, the cache, the 512 KB cap, binary file text, tab expansion, whole long lines with sideways scroll, line colors, the 4px drag handle with a kept split, `Tab`, `PgUp`, `PgDn`.
- Confirm the commit order in a branch group, and the 8 MiB behavior of `exec`.
- Done when: each row kind shows the right diff; a branch's diff matches the TUI's; a stacked branch shows only its own commits; an oldest commit with no parent works; the split survives a restart; a long line stays whole and scrolls sideways.

### Step 5: Settings dialog and the float

Subject: "Add the settings dialog and the float diff"

- Files: `main.js`, `store.js`, `mod.json` (the `loom-panel.settings` entry).
- "Diff view" and "Show hidden branches", applied at once; the gear and the command open it.
- The float window, movable by its title bar, with a close button, edge resize, first open at 60% by 70% centered, live follow, `Esc` closes, a cursor move opens it again; the tree takes the whole panel.
- Confirm that `key`/`keep` keeps the float's size and place.
- Sideways scroll also works in the float.
- Done when: both modes work and the choice, the split and the float's place survive a restart; `Esc` in float mode closes the float and `Esc` again returns to the pane.

### Step 6: Auto-reload

Subject: "Reload the tree when the repo changes"

- Files: `watch.js`, `main.js`.
- Watch folders, throttle, the ignore check, the slow timer, `A`, the ⟳ state, the reload record.
- Done when: an agent's edit and a commit in a linked worktree show without `R`; a build in an ignored folder does not reload; an idle repo does not loop (the log shows no reload); `A` off stops every reload; the timer catches a blocked watch.
- This step goes after the tree and the diff on purpose: a watch with no tree to refresh has no use.

### Step 7: Open the TUI

Subject: "Open git loom in a tab from the panel"

- Files: `main.js`, `mod.json` (the `loom-panel.openTui` entry).
- `O`, the command, the "Open git loom" button in the paused-loom empty state.
- The tab uses `hc run --bg --no-parent --rm --cwd <folder> --label herdr.space=<id> --label herdr.tab=<new id> git-loom tui`, as space-patrol does.
- Done when: `O` opens the TUI in the panel's folder; quitting it closes the tab; the button does the same.

### Step 8: Docs

Subject: "Document the loom-panel mod"

- For the documentation agent: `README.md` and the `RECIPE.md` marker removal.
- The README says what the mod is, and gives the keys and the commands.
  Its "Install" gives the `install.sh` run, the `sidebar-right` JSON line and a line to merge `keys.json`.
  It also names the follow-up for the icon.
- "Install" must match `install.sh` and `keys.json`.
- The coordinator updates the status in `docs/milestones/README.md` when the milestone lands.
  The documentation agent does not, since that table is a Planning write path.

### Parallel strands

None.
Every step edits `main.js`, and each builds on the one before.
Steps 6 and 7 touch different files (`watch.js`, and a small part of `main.js`), but both change `main.js`, so a parallel branch would conflict.
The docs step could start after step 7.

## Risks

- **Size.**
  The plan is much larger than a first reading of the request, and `main.js` can grow large.
  The spec asks for it all, so the plan does not cut.
  The owner settled this: one milestone, all 8 steps.
  A cheaper design exists: open the TUI in a tab, as the menu item does now.
  The owner wants an always-visible tree, so it is no substitute.
- **`gpui-kit` limits.**
  Edge-resize of a float, a drag handle and a key capture may not exist as the spec expects.
  The coding step finds this in step 4 or 5 and reports it, rather than change the rule.
- **Large repos.**
  `git-loom status` and three git calls every 10 s cost time on a big repo.
  The spec accepts it.
- **Schema bump.**
  A git-loom update can show the schema message until the panel changes.
- **Watch on macOS.**
  Ignored folders fire events.
  The `check-ignore` rule limits the cost.
  Its exit 128 always reloads, so a broken git fires reloads at the 2 s throttle.
- **No automated tests.**
  A regression shows only in a try by hand.
  Each step's check list is the guard.

## Open questions

None.
