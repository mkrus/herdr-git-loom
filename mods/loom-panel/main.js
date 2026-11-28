// The git loom panel: the git-loom status tree of the repo in the active tab.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { panes, focused, terminals, run, theme, nextCommand, checking, home } from "herdr";
import { follow } from "./folder.js";

const MOD = "loom-panel";
const icon = (name, size = 12) => svg(`mods/workspace-chrome/${name}.svg`).size(size).flex_none();
const shortPath = (p) => {
  const h = home();
  return p && h !== "/" && (p === h || p.startsWith(`${h}/`)) ? `~${p.slice(h.length)}` : p ?? "";
};

export default class LoomPanel extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.back = null; // where Esc and q return: { pane, terminal } from focused()
    this.last = new Map(); // tab id -> the folder it showed
    this.where = follow(this.last);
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

  onKey(e, cx) {
    if (e.keystroke === "escape" || e.keystroke === "q") {
      this.goBack();
      cx.stop_propagation();
      cx.notify();
    }
  }

  render(_cx) {
    const t = theme();
    this.where = follow(this.last);
    const { folder, remote } = this.where;
    return v_flex().id("loom").track_focus(this.handle).on_key_down((e, cx) => this.onKey(e, cx))
      .size_full().min_h(0).bg(t.chrome).text_size(13).text_color(t.foreground)
      .child(h_flex().h(31).pl(16).pr(10).flex_none().items_center().justify_between().text_size(11.5).text_color(t.dim)
        .child("git loom")
        .child(h_flex().items_center().gap(4)
          .child(div().tooltip("Auto-reload").child("⟳"))
          .child(div().id("loom-gear").size(26).flex_none().flex().items_center().justify_center().rounded(6)
            .hover((s) => s.bg(t.hover).text_color(t.foreground)).tooltip("Settings").child(icon("settings", 14)))))
      .child(div().px(16).pb(6).flex_none().text_size(11.5).text_color(t.dim).truncate()
        .child(remote ? "Not supported on remote spaces" : shortPath(folder) || "No folder"));
  }
}
