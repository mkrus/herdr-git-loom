// The git loom panel: the git-loom status tree of the repo in the active tab.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { panes, focused, terminals, run, theme, nextCommand, checking, home, props, openOverlay, closeOverlay } from "herdr";
import { follow } from "./folder.js";
import { load, statusContext } from "./loom.js";
import { settings } from "./store.js";
import * as tree from "./tree.js";

const MOD = "loom-panel";
const icon = (name, size = 12) => svg(`mods/workspace-chrome/${name}.svg`).size(size).flex_none();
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

const HELP = [
  ["Move", [["↑ k", "Cursor up"], ["↓ j", "Cursor down"]]],
  ["Open and close", [["→ l", "Open the row"], ["← h", "Close the row, or go to the parent of a file"], ["Enter", "Open or close the row"]]],
  ["Select", [["Space", "Mark the row and move down"], ["Esc", "Clear the marks"]]],
  ["Tree", [["R F5", "Reload the tree"], ["+ =", "Show one more context commit"], ["-", "Show one fewer context commit"]]],
  ["Panel", [["?", "Show or hide this help"], ["q", "Give the keyboard back"], ["Esc", "Give the keyboard back, when no row is marked"]]],
];

export default class LoomPanel extends View {
  init(_props, cx) {
    this.overlay = (props() ?? {}).overlay;
    if ((props() ?? {}).help) {
      this.role = "help";
      this.handle = cx.focus_handle();
      if (checking()) return;
      this.handle.focus();
      cx.timer.after(300, () => this.handle.focus());
      return;
    }
    this.handle = cx.focus_handle();
    this.scroll = ScrollHandle.new();
    this.tree = tree.newTree();
    this.back = null; // where Esc and q return: { pane, terminal } from focused()
    this.last = new Map(); // tab id -> the folder it showed
    this.where = follow(this.last);
    this.result = null; // the last load: { folder, ...loom.js result }
    this.notice = "";
    this.n = 1; // commits at and before the base, for this folder
    this.nFolder = null;
    this.asked = null; // the key of the last load asked for
    this.want = null;
    this.busy = false;
    if (checking()) return;
    cx.spawn(async (cx) => {
      for (;;) {
        const c = String(await nextCommand()).split(".").pop();
        try {
          if (c === "focus") this.takeFocus();
        } catch (err) {
          console.log(`loom-panel: ${c} failed: ${err}`);
        }
        cx.notify();
      }
    });
  }

  takeFocus() {
    if (!this.handle.is_focused()) {
      const f = focused();
      const own = f?.pane && panes().find((p) => p.pane === f.pane)?.mod === MOD;
      this.back = f && !own ? { pane: f.pane, terminal: f.terminal } : null;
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
          let res;
          try {
            res = await load({ ...w, n: this.n });
          } catch (err) {
            res = { kind: "empty", id: "unreadable", text: "The panel could not load the tree", sub: String(err?.message ?? err) };
          }
          const now = this.where;
          if (w.folder === now.folder && w.remote === now.remote) {
            if (this.result?.folder !== w.folder) this.tree = tree.newTree();
            else tree.clearMarks(this.tree);
            this.result = { ...res, folder: w.folder };
          }
          cx.notify();
        }
      } finally {
        this.busy = false;
      }
    });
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
    let reveal = false;
    this.notice = "";
    if (k === "escape" && st.marks.size) tree.clearMarks(st);
    else if (k === "escape" || k === "q") this.goBack();
    else if (k === "r" || k === "shift-r" || k === "f5") this.reload(cx);
    else if (k === "?" || k === "shift-/" || e.key_char === "?") openOverlay({ mod: MOD, kind: "dialog", width: 480, props: { help: true } });
    else if (k === "+" || k === "=" || k === "shift-=" || e.key_char === "+" || k === "-") this.context(k === "-" ? -1 : 1, cx);
    else if (!rows) return;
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
    this.where = follow(this.last);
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
          .child(div().tooltip("Auto-reload").child("⟳"))
          .child(div().id("loom-gear").size(26).flex_none().flex().items_center().justify_center().rounded(6)
            .hover((s) => s.bg(t.hover).text_color(t.foreground)).tooltip("Settings").child(icon("settings", 14)))))
      .child(h_flex().px(16).pb(6).gap(8).flex_none().text_size(11.5).text_color(t.dim)
        .child(div().min_w(0).truncate().child(remote ? "" : shortPath(shown)))
        .when(res?.kind === "tree" && res.graph.integration_branch, (el) => el.child(div().flex_none().child(res.graph.integration_branch))))
      .child(this.body(t, res, res?.kind === "tree" ? tree.settle(res.rows, this.tree) : []))
      .child(div().id("loom-notice").h(22).px(16).flex_none().flex().items_center().text_size(11.5).text_color(t.dim).truncate().child(this.notice));
  }

  body(t, res, vis) {
    if (!res) return div().flex_1().px(16).text_size(12).text_color(t.dim).child(checking() ? "" : "Loading...");
    if (res.kind === "empty") return this.emptyState(t, res);
    const files = res.rows.filter((r) => r.type === "file").length;
    return v_flex().id("tree").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.scroll).pb(6)
      .children(vis.map((r) => this.row(t, r, files)));
  }

  emptyState(t, res) {
    return v_flex().id("loom-empty").flex_1().min_h(0).px(16).pt(8).gap(8).text_size(12).text_color(t.muted)
      .child(div().flex().gap(6).when(res.warn, (el) => el.child(div().text_color(t.working).child("⚠"))).child(v_flex().flex_1().min_w(0).children(res.text.split("\n").map((l) => div().child(l)))))
      .when(res.code, (el) => el.child(div().px(8).py(4).rounded(4).bg(t.raised).text_color(t.foreground).child(res.code)))
      .when(res.sub, (el) => el.child(div().text_size(11.5).text_color(t.dim).child(res.sub)));
  }

  row(t, r, files) {
    const st = this.tree;
    const id = (text) => div().w(26).flex_none().text_size(11.5).text_color(t.dim).truncate().child(text ?? "");
    const hint = (text) => div().flex_none().text_size(11.5).text_color(t.dim).child(text);
    const base = h_flex().id(`row-${r.key}`).h(22).flex_none().items_center().gap(6).px(10).text_size(13)
      .when(r.key === st.cursor, (el) => el.bg(t.selected))
      .on_click((_e, cx) => {
        this.takeFocus();
        tree.select(this.rows() ?? [], st, r.key);
        this.notice = "";
        cx.notify();
      })
      .child(div().w(10).flex_none().text_size(11.5).text_color(t.foreground).child(st.marks.has(r.key) ? "✓" : ""))
      .child(div().w(8).flex_none().text_color(t.dim).child(r.stacked ? "│" : ""));
    if (r.type === "header") {
      return base.child(id(r.id)).child(div().text_color(t.muted).child("local changes"))
        .when(!tree.isOpen(st, r) && files > 0, (el) => el.child(hint(`(${files} ${files === 1 ? "file" : "files"})`)));
    }
    if (r.type === "cfile") {
      return base.pl(34).child(id(r.id)).child(div().w(20).flex_none().text_size(11.5).text_color(t.dim).child(r.status))
        .child(div().flex_1().min_w(0).truncate().child(r.path));
    }
    if (r.type === "file") {
      const color = r.state === "conflicted" ? t.blocked : r.state === "untracked" ? t.dim : t.foreground;
      return base.pl(22).child(id(r.id)).child(div().w(20).flex_none().text_size(11.5).text_color(color).child(r.status))
        .child(div().flex_1().min_w(0).truncate().text_color(color).child(r.path));
    }
    if (r.type === "branch") {
      const m = r.remote ? REMOTE[r.remote] ?? NEVER : NEVER;
      return base.child(id(r.id)).child(div().min_w(0).truncate().font_semibold().child(r.name))
        .child(div().flex_none().text_size(11.5).text_color(t[m.color]).tooltip(m.tip).child(m.mark));
    }
    if (r.type === "commit") {
      return base.pl(r.depth ? 22 : 10).child(id(r.id)).child(div().flex_1().min_w(0).truncate().child(r.subject))
        .when(r.files.length > 0 && !tree.isOpen(st, r), (el) => el.child(hint(`(${r.files.length} ${r.files.length === 1 ? "file" : "files"})`)));
    }
    if (r.type === "upstream") {
      return base.child(div().flex_none().text_color(t.dim).child("●")).child(div().min_w(0).truncate().child(r.label))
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
