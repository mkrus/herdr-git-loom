// The git loom panel: the git-loom status tree of the repo in the active tab.

import { View, div } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle, VirtualListScrollHandle, Popup } from "gpui-base";
import { spaces, panes, focused, terminals, run, theme, nextCommand, checking, home, props, window, openOverlay, closeOverlay, settings as appSettings } from "herdr";
import { follow, focusedAgent } from "./folder.js";
import { findConfig, readSession, readCwd, nextRecord, lookForConfig } from "./agent.js";
import { load, statusContext } from "./loom.js";
import { fetchDiff, hasContent, scrollStep, tabWidth, view } from "./diff.js";
import { diffPane, DIFF_ROW } from "./diffpane.js";
import { endPath, escapeStep, floatAction, splitAction, messageParts, rowTitle, SPLIT_MIN, SPLIT_MAX } from "./rules.js";
import { settings, saveSettings } from "./store.js";
import { Watcher, TICK_MS, tickDue, seeWindow, loadSeen, changed, loadFailed } from "./watch.js";
import { MOD, live, publish, quiet, openFloat, closeFloat, initFloat, closedFloat, floatView } from "./float.js";
import { splitPanes, markNew, initSplit, closedSplit, splitView, seeFocus } from "./split.js";
import { settingsView } from "./settings.js";
import { titleBar, modeIcons, icon } from "./modes.js";
import { openTui, openTerminal, revealFolder } from "./tui.js";
import * as tree from "./tree.js";
import { rails } from "./rail.js";
import { worktrees, pinOf } from "./worktrees.js";

// How long Herdr may take to list a new diff pane, or to drop a closed one.
const SPLIT_WAIT = 1500;
// How often the focused Claude Code session's folder is read again.
const AGENT_MS = 2000;
const shortPath = (p) => {
  const h = home();
  return p && h !== "/" && (p === h || p.startsWith(`${h}/`)) ? `~${p.slice(h.length)}` : p ?? "";
};

// A branch's remote state is a shape, never only a color.
const REMOTE = {
  synced: { mark: "✓", color: "done", tip: "Pushed and in sync" },
  different: { mark: "↑", color: "working", tip: "Differs from its remote" },
  gone: { mark: "✗", color: "blocked", tip: "Its remote branch is gone" },
};
const NEVER = { mark: "○", color: "dim", tip: "Never pushed" };
// Branch lane colors, in turn: bright blue, magenta, cyan, green, yellow.
const LANES = ["ansi12", "ansi13", "ansi14", "ansi10", "ansi11"];
// A branch group's color; the integration line and loose commits are `muted`.
const laneColor = (t, group) => (group == null ? t.muted : t[LANES[group % LANES.length]] ?? t.muted);

const HELP = [
  ["Move", [["↑ k", "Cursor up"], ["↓ j", "Cursor down"]]],
  ["Open and close", [["→ l", "Open the row"], ["← h", "Close the row, or go to the parent of a file"], ["Enter", "Open or close the row"]]],
  ["Select", [["Space", "Mark the row and move down"], ["Esc", "Clear the marks"]]],
  ["Diff", [["Tab", "Switch the arrow keys between tree and diff"], ["↑ k ↓ j", "Scroll the diff, when it has the keys"], ["PgUp PgDn", "Scroll the diff a page"]]],
  ["Tree", [["R F5", "Reload the tree"], ["A", "Turn auto-reload on or off"], ["+ =", "Show one more context commit"], ["-", "Show one fewer context commit"]]],
  ["Panel", [["O", "Open git loom in a tab, for actions"], ["?", "Show or hide this help"], ["q", "Give the keyboard back"], ["Esc", "Close the float, else clear the marks, else give the keyboard back"]]],
];

export default class LoomPanel extends View {
  init(_props, cx) {
    const p = props() ?? {};
    this.overlay = p.overlay;
    if (p.diff) return initFloat(this, cx, checking());
    if (p.diffPane) return initSplit(this, cx, checking());
    if (p.help || p.settings) {
      this.role = p.help ? "help" : "settings";
      this.handle = cx.focus_handle();
      if (checking()) return;
      this.handle.focus();
      cx.timer.after(300, () => this.handle.focus());
      return;
    }
    this.handle = cx.focus_handle();
    this.scroll = ScrollHandle.new();
    this.dscroll = VirtualListScrollHandle.new();
    this.dcache = new Map(); // row key -> { lines, longest }, until the tree reloads
    this.diff = null; // what the diff pane shows: { key, lines, longest }
    this.dkey = null; // the row key the diff was asked for
    this.opening = false; // the float is being opened
    this.splitAt = 0; // when the panel last split a pane for the diff
    this.splitClosedAt = 0; // when the panel last closed the diff pane
    this.splitFrom = null; // the pane the diff pane was split from
    this.tuiBusy = false; // the TUI tab is being opened
    this.dwant = null;
    this.dbusy = false;
    this.dgen = 0;
    this.dpend = null; // the top line last asked for, until the layout shows it
    this.diffFocus = false; // true when the arrow keys scroll the diff
    this.dragging = false;
    this.split = settings().split;
    this.tabW = 4;
    this.tree = tree.newTree();
    this.back = null; // where Esc and q return: { pane, terminal } from focused()
    this.last = new Map(); // tab id -> the folder it showed
    this.agents = new Map(); // terminal -> its Claude Code process: { pid, dir, transcript, start, cwd, failed }
    this.agentBusy = false;
    this.pins = new Map(); // tab id -> the worktree picked in the folder line's menu
    this.wt = { folder: null, list: [] }; // the space folder's worktrees, when it has more than one
    this.wtFolder = null; // the active space's folder
    this.wtWant = null;
    this.wtBusy = false;
    this.wtOpen = false; // the folder line's menu is open
    this.wtShutAt = 0; // when a press outside last shut the menu
    this.wtHandle = cx.focus_handle(); // the menu's, for Escape
    this.wtKeys = false; // the panel had the keyboard when the menu opened
    this.where = follow(this.last, this.agents);
    this.result = null; // the last load: { folder, ...loom.js result }
    this.notice = "";
    this.n = 1; // commits at and before the base, for this folder
    this.nFolder = null;
    this.asked = null; // the key of the last load asked for
    this.want = null;
    this.busy = false;
    this.autoWas = settings().auto; // the auto-reload setting last drawn, to see it turn on
    this.rec = null; // what the last good load saw: { folder, snap }
    this.failed = false; // the last load gave no answer
    this.ticking = false;
    this.hidden = false; // the window was hidden at a timer tick; the next tick that sees it visible compares
    this.drawnAt = Date.now(); // when render last ran
    this.checkedAt = 0; // when the fallback last compared
    this.synced = undefined; // the folder the watch was set for
    this.acx = cx; // the init cx, which the Watcher also uses
    this.watch = new Watcher({ cx, reload: () => this.reload(cx), enabled: () => settings().auto && window()?.visible !== false });
    if (checking()) return;
    live.panel = true;
    cx.timer.every(TICK_MS, () => this.tick());
    cx.timer.every(AGENT_MS, () => this.lookAgent(this.acx, true));
    cx.spawn(async (cx) => {
      for (;;) {
        const c = String(await nextCommand()).split(".").pop();
        try {
          if (c === "focus") this.takeFocus();
          else if (c === "settings") this.openSettings();
          else if (c === "openTui") await this.openTui();
        } catch (err) {
          console.log(`loom-panel: ${c} failed: ${err}`);
        }
        cx.notify();
      }
    });
  }

  openSettings() {
    this.openDialog(420, { settings: true });
  }

  // Herdr gives the keyboard to the active pane when a dialog closes.
  // When the panel had it, the panel takes it back once the dialog's copy closes.
  openDialog(width, p) {
    const keys = this.handle.is_focused();
    const id = openOverlay({ mod: MOD, kind: "dialog", width, props: p });
    if (!keys) return;
    live.dialog = id;
    const wait = () => {
      if (live.dialog === id) return void this.acx.timer.after(100, wait);
      this.handle.focus();
      this.acx.timer.after(100, () => this.handle.focus());
    };
    this.acx.timer.after(100, wait);
  }

  async openTui() {
    return this.openTab(openTui, "openTui");
  }

  async openTab(open, name) {
    if (this.tuiBusy) return;
    this.tuiBusy = true;
    try {
      const space = this.where.space?.id;
      const tab = await open(this.where);
      if (tab) this.acx.spawn(async (cx) => {
        try {
          await this.showTab(cx, space, tab);
        } catch (err) {
          console.log(`loom-panel: ${name} failed: ${err}`);
        }
      });
    } catch (err) {
      console.log(`loom-panel: ${name} failed: ${err}`);
    } finally {
      this.tuiBusy = false;
    }
  }

  // Herdr makes the tab a moment after `hc run`: wait for it, then show and name it.
  async showTab(cx, space, tab) {
    const listed = () => spaces().some((s) => s.tabs.some((t) => t.id === tab));
    for (let i = 0; i < 20 && !listed(); i++) await cx.sleep(100);
    if (!listed()) return;
    run("space.select", { id: space });
    run("tab.select", { id: tab });
    run("tab.rename", { id: tab, name: "git loom" });
  }

  async close() {
    if (this.role === "help" || this.role === "settings") {
      if (live.dialog === this.overlay) live.dialog = null;
    } else if (this.role === "diff") closedFloat(this);
    else if (this.role === "pane") closedSplit();
    else if (!this.role && !checking()) {
      this.watch.stop();
      live.panel = false;
      closeFloat();
    }
  }

  takeFocus() {
    if (!this.handle.is_focused()) {
      const f = focused();
      const own = f?.pane && panes().find((p) => p.pane === f.pane)?.mod === MOD;
      // From the diff pane, the way back is the pane the user focused last, else the pane it split.
      if (!own) this.back = f ? { pane: f.pane, terminal: f.terminal } : null;
      else this.back = live.lastFocus ?? (this.splitFrom ? { pane: this.splitFrom } : null);
    }
    this.handle.focus();
  }

  goBack() {
    const b = this.back;
    this.back = null;
    if (b?.pane && panes().some((p) => p.pane === b.pane)) run("pane.focus", { pane: b.pane });
    else if (b?.terminal && terminals().some((t) => t.address === b.terminal)) run("pane.focus", { terminal: b.terminal });
    else run("pane.go", { direction: "left" });
  }

  // One load at a time: a request during a load waits, and the last one wins.
  reload(cx) {
    const { folder, remote } = this.where;
    this.want = { folder, remote, all: settings().hidden };
    if (this.busy) return;
    this.busy = true;
    cx.spawn(async (cx) => {
      try {
        while (this.want) {
          const w = this.want;
          this.want = null;
          if (w.folder && !w.remote && w.folder !== this.nFolder) {
            this.n = await statusContext(w.folder);
            this.nFolder = w.folder;
          }
          if (w.folder && !w.remote) this.tabW = await tabWidth(w.folder);
          let res;
          let seen = null;
          try {
            ({ seen, res } = await loadSeen(w, () => load({ ...w, n: this.n })));
          } catch (err) {
            res = { kind: "empty", id: "unreadable", text: "The panel could not load the tree", sub: String(err?.message ?? err) };
          }
          const now = this.where;
          if (w.folder === now.folder && w.remote === now.remote) {
            if (this.result?.folder !== w.folder) {
              this.tree = tree.newTree();
              this.diff = null;
            } else tree.clearMarks(this.tree);
            this.dcache.clear();
            this.dgen++;
            this.dkey = null;
            this.result = { ...res, folder: w.folder };
            this.failed = loadFailed(res);
            if (!this.failed) this.rec = { folder: w.folder, snap: seen };
            const watched = w.remote ? null : w.folder;
            if (watched !== this.synced || (watched && (!this.watch.dirs || this.watch.missing()))) {
              this.synced = watched;
              this.watch.sync(watched).catch((err) => console.log(`loom-panel: watch failed: ${err}`));
            }
          }
          cx.notify();
        }
      } finally {
        this.busy = false;
      }
      this.loadWorktrees(this.wtFolder);
    });
  }

  // One worktree list at a time, and the last request wins.
  loadWorktrees(folder) {
    this.wtWant = folder;
    if (this.wtBusy || checking()) return;
    this.wtBusy = true;
    this.acx.spawn(async (cx) => {
      try {
        while (this.wtWant !== null) {
          const f = this.wtWant;
          this.wtWant = null;
          const list = await worktrees(f);
          const was = this.wt;
          this.wt = { folder: f, list };
          if (was.folder !== f || JSON.stringify(was.list) !== JSON.stringify(list)) cx.notify();
        }
      } finally {
        this.wtBusy = false;
      }
    });
  }

  // The followed folder, or the worktree picked for the active tab.
  // A pick that is no longer a worktree of the space folder is dropped.
  locate() {
    const at = follow(this.last, this.agents);
    const sf = at.space && !at.remote ? at.space.folder || home() : null;
    this.wtFolder = sf;
    if (sf !== this.wt.folder && sf !== this.wtWant) this.loadWorktrees(sf);
    const tab = at.tab?.id;
    if (!tab || !this.pins.has(tab)) return at;
    if (this.wt.folder !== sf) return { ...at, folder: this.pins.get(tab) };
    const pin = pinOf(this.pins, tab, this.wt.list);
    if (!pin) this.pins.delete(tab);
    return pin ? { ...at, folder: pin } : at;
  }

  pick(path, cx) {
    const tab = this.where.tab?.id;
    if (tab && path) this.pins.set(tab, path);
    else if (tab) this.pins.delete(tab);
    this.shutMenu(cx);
  }

  // The menu takes the keyboard for Escape, and gives it back to the panel or the pane that had it.
  openMenu(cx) {
    this.wtKeys = this.handle.is_focused();
    if (!this.wtKeys) this.takeFocus();
    this.wtOpen = true;
    this.loadWorktrees(this.wtFolder);
    this.wtHandle.focus();
    cx.notify();
  }

  // A press outside gives the keyboard to what it lands on, so `back` is false for it.
  shutMenu(cx, back = true) {
    if (!this.wtOpen) return;
    this.wtOpen = false;
    if (this.wtKeys) this.handle.focus();
    else if (back) this.goBack();
    cx.notify();
  }

  // Reads the focused Claude Code session's folder: at once for a new one, else on the timer.
  // A new process in the terminal starts over. Its config folder is found once (lookForConfig says
  // when a missing one is looked for again); its small session file is read on each look, since the session can change.
  lookAgent(cx, again = false) {
    const a = focusedAgent();
    const prev = this.agents.get(a?.terminal);
    const known = prev?.pid === a?.pid;
    if (!a || this.agentBusy || (!again && known) || window()?.visible === false) return;
    this.agentBusy = true;
    cx.spawn(async (cx) => {
      try {
        let base = known ? prev : { pid: a.pid };
        const now = Date.now();
        if (lookForConfig(base, now)) base = { ...base, dir: await findConfig(a.pid), firstAt: base.firstAt ?? now, lookedAt: now };
        const session = base.dir ? await readSession(base.dir, a.pid) : null;
        const next = nextRecord(base, session, session ? await readCwd(session.transcript) : null);
        if (next.failed && !base.failed) console.log(`loom-panel: no folder from the session of terminal ${a.terminal}`);
        this.agents.set(a.terminal, next);
        this.agentErr = null;
        if (next.cwd !== prev?.cwd || !known) cx.notify();
      } catch (err) {
        if (String(err) !== this.agentErr) console.log(`loom-panel: session folder failed: ${err}`);
        this.agentErr = String(err);
      } finally {
        this.agentBusy = false;
      }
    });
  }

  // The fallback for a watch that the system reclaimed or rejected.
  // A true `now` skips the pace check.
  async tick(now = false) {
    const { folder, remote } = this.where;
    const t = Date.now();
    const visible = window()?.visible !== false;
    const seen = seeWindow(this.hidden, visible);
    if (!visible) this.hidden = true;
    if (this.ticking || this.busy || !settings().auto || !folder || remote || !visible) return;
    this.hidden = seen.hidden;
    now = now || seen.catchUp;
    if (!now && !tickDue({ now: t, drawnAt: this.drawnAt, checkedAt: this.checkedAt })) return;
    this.ticking = true;
    this.checkedAt = t;
    try {
      if (this.failed || (await changed(this.rec, folder))) this.reload(this.acx);
    } catch (err) {
      console.log(`loom-panel: timer failed: ${err}`);
    } finally {
      this.ticking = false;
    }
  }

  // Shows the diff of the cursor row. A cached one shows at once; else the last request wins.
  syncDiff(row, cx) {
    const key = row?.key ?? null;
    if (key === this.dkey) return;
    this.dkey = key;
    if (!row) {
      this.diff = null;
      return;
    }
    const hit = this.dcache.get(key);
    if (hit) this.showDiff(key, hit);
    else {
      if (this.diff?.key !== key) this.diff = null;
      this.fetchRow(row, cx);
    }
  }

  showDiff(key, d) {
    if (this.diff?.key !== key) {
      this.dscroll.scroll_to_item(0);
      this.dpend = { top: 0, from: this.dscroll.offset().y };
    }
    this.diff = { key, ...d };
  }

  fetchRow(row, cx) {
    this.dwant = row;
    if (this.dbusy) return;
    this.dbusy = true;
    cx.spawn(async (cx) => {
      try {
        while (this.dwant) {
          const r = this.dwant;
          this.dwant = null;
          const folder = this.result?.folder;
          const gen = this.dgen;
          const lines = view(await fetchDiff(r, folder), this.tabW);
          const d = { lines, longest: lines.reduce((m, l) => Math.max(m, l.text.length), 0) };
          if (gen !== this.dgen) continue;
          this.dcache.set(r.key, d);
          if (!this.dwant && r.key === this.dkey) {
            this.showDiff(r.key, d);
            cx.notify();
          }
        }
      } finally {
        this.dbusy = false;
      }
    });
  }

  // Scrolls the diff by lines, or by pages when `page` is set.
  scrollDiff(dir, page, cx) {
    const h = this.dscroll;
    const d = this.diff;
    if (!d) return;
    // offset() is the last layout's, so until it changes the top is the one asked for last.
    const y = h.offset().y;
    const top = this.dpend && this.dpend.from === y ? this.dpend.top : Math.round(y / DIFF_ROW);
    const shown = Math.floor(h.viewport_size().height / DIFF_ROW);
    const step = scrollStep({ top, dir, page, shown, len: d.lines.length });
    this.dpend = { top: step.top, from: y };
    h.scroll_to_item(step.to);
    cx.notify();
  }

  // The panel's own rows, when it shows a tree.
  rows() {
    const res = this.result?.folder === this.where.folder ? this.result : null;
    return res?.kind === "tree" ? res.rows : null;
  }

  onKey(e, cx) {
    const k = e.keystroke;
    const rows = this.rows();
    const st = this.tree;
    const before = st.cursor;
    let reveal = false;
    this.notice = "";
    const esc = k === "escape" ? escapeStep({ floatOpen: live.id != null, marks: st.marks.size }) : null;
    if (esc === "float") {
      closeFloat(true);
    } else if (esc === "marks") tree.clearMarks(st);
    else if (esc === "back" || k === "q") this.goBack();
    else if (k === "r" || k === "shift-r" || k === "f5") this.reload(cx);
    else if (k === "shift-a" || e.key_char === "A") {
      const auto = !settings().auto;
      saveSettings({ auto });
      this.notice = auto ? "Auto-reload is on" : "Auto-reload is off";
    }
    else if (k === "shift-o" || e.key_char === "O") this.openTui();
    else if (k === "?" || k === "shift-/" || e.key_char === "?") this.openDialog(480, { help: true });
    else if (k === "+" || k === "=" || k === "shift-=" || e.key_char === "+" || k === "-") this.context(k === "-" ? -1 : 1, cx);
    else if (!rows) return;
    else if (k === "tab") this.diffFocus = !this.diffFocus;
    else if (k === "pageup" || k === "pagedown") this.scrollDiff(k === "pageup" ? -1 : 1, true, cx);
    else if (this.diffFocus && (k === "up" || k === "k" || k === "down" || k === "j")) this.scrollDiff(k === "up" || k === "k" ? -1 : 1, false, cx);
    else if (k === "up" || k === "k" || k === "down" || k === "j") {
      tree.move(rows, st, k === "up" || k === "k" ? -1 : 1);
      reveal = true;
    } else if (k === "right" || k === "l") tree.open(rows, st);
    else if (k === "left" || k === "h") tree.close(rows, st);
    else if (k === "enter") tree.toggle(rows, st);
    else if (k === "space" || e.key_char === " ") {
      this.notice = tree.mark(rows, st);
      reveal = true;
    } else return;
    if (reveal) {
      tree.settle(rows, st);
      this.scroll.scroll_to_item(st.at);
    }
    // The user's own move shows a dismissed float again; a tree reload or a folder change does not.
    if (st.cursor !== before) live.dismissed = false;
    cx.stop_propagation();
    cx.notify();
  }

  // One more or one fewer context commit before the base, never below one.
  context(delta, cx) {
    if (!this.where.folder || this.where.remote) return;
    const n = Math.max(1, this.n + delta);
    if (n === this.n) return;
    this.n = n;
    this.reload(cx);
  }

  render(cx) {
    const t = theme();
    if (this.role === "help") return this.helpView(t);
    if (this.role === "settings") return settingsView(t, this);
    if (this.role === "diff") return floatView(t, this);
    if (this.role === "pane") return splitView(t, this);
    this.where = this.locate();
    seeFocus();
    if (!checking()) this.lookAgent(this.acx);
    this.drawnAt = Date.now();
    if (this.hidden && window()?.visible !== false && !checking()) this.tick(true);
    const { auto } = settings();
    if (auto && !this.autoWas && !checking()) this.tick(true);
    this.autoWas = auto;
    const { folder, remote } = this.where;
    const key = `${folder}|${remote}|${settings().hidden}`;
    // render is the one place that sees a folder change, since Herdr calls it on each live change.
    if (key !== this.asked && !checking()) {
      this.asked = key;
      this.reload(cx);
    }
    const res = this.result?.folder === folder ? this.result : null;
    const shown = res?.kind === "tree" ? res.top : folder;
    return v_flex().id("loom").track_focus(this.handle).on_key_down((e, cx) => this.onKey(e, cx))
      .size_full().min_h(0).bg(t.chrome).text_size(13).text_color(t.foreground)
      .child(h_flex().h(31).pl(16).pr(10).flex_none().items_center().justify_between().text_size(11.5).text_color(t.dim)
        .child("git loom")
        .child(h_flex().items_center().gap(4)
          .when(!this.diffShown(res), (el) => el.child(modeIcons(t)))
          .child(div().id("loom-gear").size(26).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer()
            .hover((s) => s.bg(t.hover).text_color(t.foreground)).tooltip("Settings").on_click(() => this.openSettings())
            .child(icon("settings", 14)))))
      .child(this.folderLine(t, res, shown, remote))
      .child(this.main(t, res, cx))
      .child(div().id("loom-notice").h(22).px(16).flex_none().flex().items_center().text_size(11.5).text_color(t.dim).truncate().child(this.notice));
  }

  // The folder and the integration branch. With worktrees in the space folder, a menu picks the one shown.
  folderLine(t, res, shown, remote) {
    const tip = remote ? "" : shortPath(shown);
    const branch = res?.kind === "tree" ? res.graph.integration_branch : null;
    const line = h_flex().pr(16).pb(6).gap(8).flex_none().items_center().text_size(11.5).text_color(t.dim);
    const parts = (el) => el
      .child(div().min_w(0).truncate().child(remote ? "" : endPath(tip)))
      .when(Boolean(branch), (el) => el.child(div().flex_none().child(branch)));
    // A list of another space's folder is not shown while the new one loads.
    const list = remote || this.wt.folder !== this.wtFolder ? [] : this.wt.list;
    if (!list.length) return line.pl(16).child(parts(h_flex().min_w(0).gap(8).when(!remote, (el) => el.tooltip(tip))));
    const pin = this.where.tab ? this.pins.get(this.where.tab.id) ?? null : null;
    const trigger = parts(h_flex().id("loom-where").w_full().min_w(0).gap(8).items_center().px(4).rounded(5).cursor_pointer()
      .when(this.wtOpen, (el) => el.bg(t.hover).text_color(t.foreground))
      .hover((s) => s.bg(t.hover).text_color(t.foreground)).tooltip(pin ? `${tip} (picked)` : tip)
      // The press that shut the menu from outside also lands here, and must not open it again.
      .on_click((_e, cx) => {
        if (this.wtOpen) this.shutMenu(cx);
        else if (Date.now() - this.wtShutAt > 300) this.openMenu(cx);
        else if (!this.wtKeys) this.goBack();
      }))
      .child(div().flex_1())
      .child(div().flex_none().text_color(pin ? t.accent : t.dim).child("▾"));
    const item = (id, path, label, sub) => h_flex().id(`loom-wt-${id}`).h(26).px(8).gap(8).items_center().rounded(5).cursor_pointer()
      .hover((s) => s.bg(t.hover)).when(Boolean(path), (el) => el.tooltip(shortPath(path))).on_click((_e, cx) => this.pick(path, cx))
      .child(div().w(12).flex_none().child(pin === path ? "✓" : ""))
      .child(div().min_w(0).truncate().text_color(t.foreground).child(label))
      .when(Boolean(sub), (el) => el.child(div().flex_none().text_color(t.dim).child(sub)));
    const menu = v_flex().id("loom-where-list").track_focus(this.wtHandle).min_w(220).max_w(360).p(4).mt(4).rounded(8).border_1().border_color(t.border).bg(t.popover)
      .text_size(12).text_color(t.dim)
      .on_mouse_down_out((_e, cx) => {
        this.wtShutAt = Date.now();
        this.shutMenu(cx, false);
      })
      .on_key_down((e, cx) => {
        if (e.keystroke !== "escape") return;
        this.shutMenu(cx);
        cx.stop_propagation();
      })
      .child(item("follow", null, "Follow the focused pane", ""))
      .child(div().h(1).my(4).bg(t.border))
      .children(list.map((w, i) => item(i, w.path, endPath(shortPath(w.path)), w.branch ?? "detached")));
    return line.pl(12).child(Popup.new("loom-where-menu", trigger).anchor("top_left").flex_1().min_w(0)
      .when(this.wtOpen, (el) => el.content(menu)));
  }

  // The tree, and under it the diff of the cursor row with a drag handle between them.
  main(t, res, cx) {
    const vis = res?.kind === "tree" ? tree.settle(res.rows, this.tree) : [];
    const body = this.body(t, res, vis);
    if (res?.kind !== "tree") {
      this.syncFloat(null, cx);
      return body;
    }
    const row = vis[this.tree.at];
    this.syncDiff(row, cx);
    this.syncFloat(row, cx);
    if (settings().diff !== "bottom") return body;
    const split = Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, this.dragging ? this.split : settings().split));
    const grow = (f) => div().flex().flex_col().flex_basis(0).flex_grow(f).min_h(0);
    return v_flex().id("loom-split").flex_1().min_h(0)
      .when(this.dragging, (el) => el
        .on_window_mouse_move((e, cx) => {
          if (!e.pressed_button) return this.endDrag(cx);
          this.split = e.local_position.y / e.bounds.height;
          cx.notify();
        })
        .on_window_mouse_up("left", (_e, cx) => this.endDrag(cx)))
      .child(grow(split).child(body))
      .child(div().id("loom-handle").h(4).w_full().flex_none().cursor_row_resize().bg(this.diffFocus ? t.accent : t.border)
        .hover((s) => s.bg(t.accent))
        .on_mouse_down("left", (_e, cx) => {
          this.split = split;
          this.dragging = true;
          cx.stop_propagation();
          cx.notify();
        }))
      .child(grow(1 - split)
        .child(titleBar(t, rowTitle(row)))
        .child(div().flex().flex_col().flex_1().min_h(0).child(diffPane(t, this.diff, this.dscroll, checking() ? "" : "Loading..."))));
  }

  // Whether a diff title bar is, or soon will be, on screen. If not, the panel header has the view icons.
  // Split: a pane in the active tab. Bottom: a tree. Float: a tree, a float shown since the last pick,
  // and not closed by the user; the float closes on rows with no diff, and the icons do not come and go with it.
  diffShown(res) {
    const d = settings().diff;
    if (d === "split") return splitPanes().some((p) => p.tab === this.where.tab?.id);
    if (res?.kind !== "tree") return false;
    return d === "bottom" || (live.floatSeen && !live.dismissed);
  }

  // Hands the diff to the float window and the "Split" pane, and opens or closes them.
  syncFloat(row, cx) {
    const title = rowTitle(row);
    if (live.diff !== this.diff || live.title !== title || live.focus !== this.diffFocus || live.scroll !== this.dscroll) {
      publish({ diff: this.diff, title, focus: this.diffFocus, scroll: this.dscroll });
    }
    const content = this.diff ? hasContent(this.diff.lines) : null;
    const act = floatAction({ diff: settings().diff, open: live.id != null || this.opening, dismissed: live.dismissed, haveRow: Boolean(row), content });
    if (act === "open") {
      this.opening = true;
      cx.timer.after(0, () => {
        this.opening = false;
        if (live.id == null) openFloat();
      });
    } else if (act === "close") cx.timer.after(0, () => closeFloat());
    this.syncSplit(row, content, cx);
  }

  // Herdr lists a new pane, and drops a closed one, a moment later: an open or close in the last
  // 1.5 s counts as done. After three splits that never show, the panel stops trying.
  syncSplit(row, content, cx) {
    const now = Date.now();
    const listed = splitPanes();
    if (listed.length) live.splitFails = 0;
    const open = listed.length > 0 || now - this.splitAt < SPLIT_WAIT;
    const act = splitAction({ diff: settings().diff, open, dismissed: live.dismissed, haveRow: Boolean(row), content });
    if (act === "open" && live.splitFails < 3) {
      this.splitAt = now;
      cx.timer.after(0, () => this.openSplit(cx));
    } else if (act === "close" && listed.length && now - this.splitClosedAt >= SPLIT_WAIT) {
      this.splitClosedAt = now;
      cx.timer.after(0, () => {
        for (const p of splitPanes()) {
          quiet();
          try {
            run("pane.close", { pane: p.pane });
          } catch (err) {
            console.log(`loom-panel: the diff pane could not close: ${err}`);
          }
        }
      });
    }
  }

  // Splits the focused pane of the active tab, and gives the keyboard back to whoever had it.
  openSplit(cx) {
    if (splitPanes().length) return;
    const tab = this.where.tab?.id;
    const inTab = panes().filter((p) => p.tab === tab && p.mod !== MOD);
    const target = inTab.find((p) => p.focused) ?? inTab.find((p) => p.pane === this.back?.pane) ?? inTab[0];
    if (!target) return;
    const keys = this.handle.is_focused();
    this.splitFrom = target.pane;
    markNew();
    try {
      run("pane.split", { pane: target.pane, direction: "right", mod: MOD, props: { diffPane: true } });
    } catch (err) {
      console.log(`loom-panel: the diff pane could not open: ${err}`);
      return;
    }
    // Once Herdr lists the pane, the keyboard goes back to whoever had it.
    const back = (tries) => {
      if (!splitPanes().length) {
        if (tries > 0) cx.timer.after(100, () => back(tries - 1));
        else if (++live.splitFails === 3) console.log("loom-panel: the diff pane did not show after three splits; pick the Split icon again to retry");
        return;
      }
      if (keys) this.handle.focus();
      else if (panes().some((p) => p.pane === target.pane)) run("pane.focus", { pane: target.pane });
    };
    cx.timer.after(100, () => back(SPLIT_WAIT / 100));
  }

  endDrag(cx) {
    if (!this.dragging) return;
    this.dragging = false;
    this.split = Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, this.split));
    saveSettings({ split: this.split });
    cx.notify();
  }

  body(t, res, vis) {
    if (!res) return div().flex_1().px(16).text_size(12).text_color(t.dim).child(checking() ? "" : "Loading...");
    if (res.kind === "empty") return this.emptyState(t, res);
    const files = res.rows.filter((r) => r.type === "file").length;
    const rail = rails(vis);
    return v_flex().id("tree").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.scroll).pb(6)
      .children(vis.map((r, i) => this.row(t, r, files, rail[i])));
  }

  emptyState(t, res) {
    const button = (id, label, fn) => div().id(id).px(12).py(6).rounded(6).bg(t.raised).text_size(13).text_color(t.foreground).cursor_pointer()
      .hover((s) => s.bg(t.hover)).on_click(fn).child(label);
    // Commands in Herdr's terminal font, as the diff; long ones break between words into fixed lines.
    const codeLines = (text) => text.split(/\s+/).filter(Boolean).reduce((ls, w) => {
      if (ls.length && ls[ls.length - 1].length + 1 + w.length <= 30) ls[ls.length - 1] += ` ${w}`;
      else ls.push(w);
      return ls;
    }, []);
    const code = (text) => div().max_w_full().flex_none().px(8).py(3).rounded(5).bg(t.raised).text_color(t.foreground)
      .font_family(appSettings().font_family ?? "JetBrains Mono").text_size(13)
      .child(v_flex().children(codeLines(text).map((l) => div().whitespace_nowrap().child(l))));
    const line = (parts, first) => {
      const stacked = parts.some((p) => p.code && codeLines(p.code).length > 1);
      return (stacked ? v_flex().gap(6) : h_flex().flex_wrap().gap(5))
      .max_w_full().flex_none().justify_center().items_center()
      .text_size(first ? 15 : 14).text_color(first ? t.foreground : t.muted)
      .children(parts.flatMap((p) => (p.code ? [h_flex().max_w_full().items_center().child(code(p.code)).when(Boolean(p.after), (el) => el.child(p.after))]
        : stacked ? [div().child(p.text)] : p.text.split(/\s+/).filter(Boolean).map((w) => div().child(w)))));
    };
    // pb leaves room for the header and folder line above, so the text sits in the middle of the panel.
    return v_flex().id("loom-empty").flex_1().min_h(0).px(20).pb(30).gap(10).items_center().justify_center()
      .when(res.warn, (el) => el.child(div().text_size(22).text_color(t.working).child("⚠")))
      .children(messageParts(res.text).map((parts, i) => line(parts, i === 0)))
      .when(res.code, (el) => el.child(code(res.code)))
      .when(res.sub, (el) => el.child(div().max_w_full().flex_none().text_center().text_size(13).text_color(t.dim).child(res.sub)))
      .when(res.id === "paused-loom", (el) => el.child(div().id("loom-open-tui").mt(4).px(12).py(6).rounded(6).bg(t.raised).text_size(13).text_color(t.foreground).cursor_pointer()
        .hover((s) => s.bg(t.hover)).on_click(() => this.openTui()).child("Open git loom")))
      .when(res.id === "not-repo" || res.id === "error", (el) => el.child(h_flex().flex_none().gap(8).mt(4)
        .child(button("loom-open-terminal", "Open terminal", () => this.openTab(openTerminal, "openTerminal")))
        .child(button("loom-reveal", "Reveal in Finder", () => revealFolder(this.where)))));
  }

  // The rail cell of a row: 2px lines and commit dots, drawn in the row and in the gap above it.
  // The integration line is `muted`; each branch lane takes the next bright ANSI color.
  railCell(t, x, gap, group) {
    const X = [5, 15], MID = 11, W = 2;
    const c0 = t.muted, c1 = laneColor(t, group);
    const v = (lane, y, h) => div().absolute().left(X[lane]).top(y).w(W).h(h).bg(lane ? c1 : c0);
    const h = (x0, x1, c) => div().absolute().left(x0).top(MID).w(x1 - x0).h(W).bg(c);
    const dot = (lane) => div().absolute().left(X[lane] - 3).top(MID - 3).size(8).rounded_full().bg(lane ? c1 : c0);
    return div().relative().w(24).h(22).flex_none()
      .when(gap && x.up0, (el) => el.child(v(0, -8, 8))).when(gap && x.up1, (el) => el.child(v(1, -8, 8)))
      .when(x.up0, (el) => el.child(v(0, 0, MID))).when(x.down0, (el) => el.child(v(0, MID, 22 - MID)))
      .when(x.up1, (el) => el.child(v(1, 0, MID))).when(x.down1, (el) => el.child(v(1, MID, 22 - MID)))
      .when(x.join, (el) => el.child(h(X[0], X[1] + W, c1)))
      .when(x.out0, (el) => el.child(h(X[0], 24, c0))).when(x.out1, (el) => el.child(h(X[1], 24, c1)))
      .when(x.dot0, (el) => el.child(dot(0)))
      .when(x.dot1, (el) => el.child(dot(1)));
  }

  row(t, r, files, rail) {
    const st = this.tree;
    const id = (text) => div().w(32).flex_none().pl(4).text_size(11.5).text_color(t.dim).truncate().child(text ?? "");
    // The id of local changes, a branch or a commit: a rounded tag in its lane's color.
    const tag = (text) => {
      const c = laneColor(t, r.group);
      return div().w(32).h(18).flex_none().flex().items_center().justify_center().rounded(5)
        .bg(`${c}33`).text_color(c).text_size(12.5).font_semibold().child(text ?? "");
    };
    const hint = (text) => div().flex_none().text_size(11.5).text_color(t.dim).child(text);
    const base = h_flex().id(`row-${r.key}`).h(22).flex_none().items_center().gap(6).px(10).text_size(13)
      .when(r.gap, (el) => el.mt(8))
      .when(r.key === st.cursor, (el) => el.bg(t.selected))
      .on_click((_e, cx) => {
        this.takeFocus();
        tree.select(this.rows() ?? [], st, r.key);
        live.dismissed = false; // a click on a row is the user's pick
        this.notice = "";
        cx.notify();
      })
      .child(div().w(10).flex_none().text_size(11.5).text_color(t.foreground).child(st.marks.has(r.key) ? "✓" : ""))
      .child(this.railCell(t, rail ?? {}, r.gap, r.group));
    if (r.type === "header") {
      return base.child(tag(r.id)).child(div().text_color(t.muted).child("local changes"))
        .when(!tree.isOpen(st, r) && files > 0, (el) => el.child(hint(`(${files} ${files === 1 ? "file" : "files"})`)));
    }
    if (r.type === "cfile") {
      return base.child(div().w(24).flex_none()).child(id(r.id)).child(div().w(20).flex_none().text_size(11.5).text_color(t.dim).child(r.status))
        .child(div().flex_1().min_w(0).truncate().child(r.path));
    }
    if (r.type === "file") {
      const color = r.state === "conflicted" ? t.blocked : r.state === "untracked" ? t.dim : t.foreground;
      return base.child(div().w(12).flex_none()).child(id(r.id)).child(div().w(20).flex_none().text_size(11.5).text_color(color).child(r.status))
        .child(div().flex_1().min_w(0).truncate().text_color(color).child(r.path));
    }
    if (r.type === "branch") {
      const m = r.remote ? REMOTE[r.remote] ?? NEVER : NEVER;
      return base.child(tag(r.id)).child(div().min_w(0).truncate().font_semibold().child(r.name))
        .child(div().flex_none().text_size(11.5).text_color(t[m.color]).tooltip(m.tip).child(m.mark));
    }
    if (r.type === "commit") {
      return base.child(tag(r.id)).child(div().flex_1().min_w(0).truncate().child(r.subject))
        .when(r.files.length > 0 && !tree.isOpen(st, r), (el) => el.child(hint(`(${r.files.length} ${r.files.length === 1 ? "file" : "files"})`)));
    }
    if (r.type === "upstream") {
      return base.child(div().min_w(0).truncate().child(r.label))
        .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(`${r.hash} ${r.subject}`))
        .when(r.ahead > 0, (el) => el.child(div().flex_none().text_size(11.5).text_color(t.working).child(`+${r.ahead} new`)));
    }
    return base.text_color(t.dim).child(div().flex_none().child("·")).child(div().flex_1().min_w(0).truncate().text_size(11.5).child(`${r.hash} ${r.date} ${r.subject}`));
  }

  helpView(t) {
    const o = this.overlay;
    const group = ([title, keys]) => v_flex().gap(4)
      .child(div().text_size(12).font_medium().text_color(t.muted).child(title))
      .children(keys.map(([key, what]) => h_flex().gap(12).text_size(12.5)
        .child(div().w(70).flex_none().text_color(t.foreground).child(key))
        .child(div().flex_1().min_w(0).text_color(t.dim).child(what))));
    return v_flex().id("loom-help").track_focus(this.handle).w_full().p(20).gap(14).bg(t.popover).text_color(t.foreground)
      .on_key_down((e, cx) => {
        if (e.keystroke === "escape" || e.keystroke === "q" || e.keystroke === "?" || e.keystroke === "shift-/" || e.key_char === "?") {
          closeOverlay(o);
          cx.stop_propagation();
        }
      })
      .child(div().text_size(15).font_semibold().child("git loom keys"))
      .children(HELP.map(group));
  }
}
