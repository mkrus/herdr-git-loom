// The diff view icons (Bottom, Split and Float), and the diff title bar that holds them.
// A pick is kept in the settings, so the last view comes back after a restart.

import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { settings, saveSettings } from "./store.js";
import { live, quiet } from "./float.js";

export const BAR = 28;

// A Herdr icon from workspace-chrome.
export const icon = (name, size = 12) => svg(`mods/workspace-chrome/${name}.svg`).size(size).flex_none();

const MODES = [
  ["bottom", "mods/workspace-chrome/panel-bottom.svg", "Show the diff under the tree"],
  ["split", "mods/workspace-chrome/panel-right.svg", "Show the diff in a pane of the tab"],
  ["float", "mods/loom-panel/float.svg", "Show the diff in a floating window"],
];

// A pick shows the diff again, even after the user closed it, and lets a failed split try again.
// The float closes itself when the view changes, and that close is no dismissal.
// The panel forgets the float at once, so it does not close it a second time.
export function pickMode(id) {
  live.dismissed = false;
  live.splitFails = 0;
  if (settings().diff === id) return;
  live.floatSeen = false;
  if (live.id != null) {
    quiet();
    live.id = null;
  }
  saveSettings({ diff: id });
}

// `after` runs after a pick: the "Split" pane hands the keyboard back with it.
export function modeIcons(t, after) {
  const now = settings().diff;
  return h_flex().flex_none().gap(2).children(MODES.map(([id, path, tip]) => {
    const on = now === id;
    return div().id(`mode-${id}`).size(22).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer()
      .when(on, (el) => el.bg(t.selected).text_color(t.foreground))
      .when(!on, (el) => el.text_color(t.dim).hover((s) => s.bg(t.hover).text_color(t.foreground)))
      // A press that is not stopped drags the float.
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => {
        cx.stop_propagation();
        pickMode(id);
        after?.();
        cx.notify();
      })
      .tooltip(tip)
      .child(svg(path).size(13).flex_none());
  }));
}

// The diff title bar: the row's title, the view icons, and `extra` (the float's close button).
export function titleBar(t, title, { after, extra, el } = {}) {
  let bar = h_flex().h(BAR).flex_none().pl(12).pr(6).gap(8).items_center().text_size(12).text_color(t.dim);
  if (el) bar = el(bar);
  return bar
    .child(div().flex_1().min_w(0).truncate().child(title))
    .child(modeIcons(t, after))
    .when(Boolean(extra), (b) => b.child(extra));
}
