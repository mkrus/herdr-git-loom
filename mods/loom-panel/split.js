// The "Split" diff pane: a pane of this mod beside the focused pane of the active tab.
// It shows what the panel hands over in `live`, as the float does. Herdr keeps it with its tab.

import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { panes, run, focused } from "herdr";
import { diffPane } from "./diffpane.js";
import { settings, saveSettings } from "./store.js";
import { MOD, live } from "./float.js";
import { isQuiet, paneResize } from "./rules.js";

// How long a new pane waits for its copy to start and take the remembered width.
const NEW_MS = 3000;
// How long a resize toward the remembered width waits for its size report.
const RESIZE_MS = 2000;
const BAR = 28;

// The "Split" panes: every pane of this mod (the sidebar panel is a layout block, not a pane).
export const splitPanes = () => panes().filter((p) => p.mod === MOD);

// Marks the next copy as one the panel opened just now, so it takes the remembered width.
// A pane that Herdr restores with its tab keeps the size Herdr saved.
export const markNew = () => {
  live.splitNewUntil = Date.now() + NEW_MS;
};

// Keeps the last focused pane that is not this mod's in `live.lastFocus`, as { pane, terminal }.
// The panel and the diff pane both call it when they draw, since each draws on a focus change.
// The diff pane covers the time when the panel is behind another sidebar tab.
export function seeFocus() {
  const f = focused();
  if (!f?.pane && !f?.terminal) return;
  if (f.pane && panes().find((p) => p.pane === f.pane)?.mod === MOD) return;
  live.lastFocus = { pane: f.pane, terminal: f.terminal };
}

export function initSplit(view, cx, checking) {
  view.role = "pane";
  view.seen = -1;
  view.want = null; // the width to resize to, at the first size report
  view.width = null;
  if (checking) return;
  if (Date.now() < (live.splitNewUntil ?? 0)) {
    live.splitNewUntil = 0;
    view.want = settings().paneW;
    view.wantUntil = Date.now() + RESIZE_MS;
    view.tries = 0;
  }
  // Module state has no event, so the pane looks for a change.
  // It also sends the first resize once Herdr lists the pane, if the size came first.
  cx.timer.every(100, (cx) => {
    if (view.want != null && view.width && view.tries === 0) resizing(view, null);
    if (live.rev === view.seen) return;
    view.seen = live.rev;
    cx.notify();
  });
}

// Herdr ends the pane by closing the copy. A close by the panel is no dismissal.
export function closedSplit() {
  if (isQuiet(live.quietUntil, Date.now())) {
    live.quietUntil = 0;
    return;
  }
  live.dismissed = true;
}

const flip = (r) => ({ ...r, direction: r.direction === "left" ? "right" : "left" });

// A new pane resizes to the remembered width; the widths it reports after that are kept.
// pane.resize moves the pane's nearest border, which is its right one when a pane sits on its right.
// So a first resize that moves away from the width is sent again the other way, and two tries end it.
// The width a resize leaves, on target or not, is not saved: only a later change is.
function sized(view, s) {
  const w = Math.round(s.width);
  if (w <= 0 || w === view.width) return;
  const before = view.width;
  view.width = w;
  if (resizing(view, before)) return;
  // A zoomed pane fills its tab: that width is not the one to keep.
  if (splitPanes().some((p) => p.zoomed)) return;
  if (settings().paneW !== w) saveSettings({ paneW: w });
}

// True while the pane is still on its way to the remembered width, so its width is not saved.
// Until Herdr lists the pane, it waits; the deadline ends the wait.
function resizing(view, before) {
  if (view.want == null) return false;
  if (Date.now() >= view.wantUntil) {
    view.want = null;
    return false;
  }
  const own = splitPanes();
  if (own.length !== 1) return true;
  const w = view.width;
  let r = paneResize(w, view.want);
  if (!r || view.tries >= 2) {
    view.want = null;
    return true;
  }
  if (view.tries === 1 && Math.abs(view.want - w) >= Math.abs(view.want - before)) r = flip(r);
  view.tries++;
  view.wantUntil = Date.now() + RESIZE_MS;
  run("pane.resize", { pane: own[0].pane, ...r });
  return true;
}

// A click on the pane gives Herdr's keyboard to it, so the launcher hands it back to the panel.
// With no panel open, the launcher would only show a toast, so the click does nothing then.
export function splitView(t, view) {
  seeFocus();
  return v_flex().id("loom-split-pane").size_full().bg(t.background).text_color(t.foreground)
    .on_click(() => {
      if (live.panel) run("mod.open", { name: "loom-panel-focus" });
    })
    .on_size_change((s, cx) => {
      sized(view, s);
      cx.notify();
    })
    .child(h_flex().h(BAR).flex_none().px(12).items_center().text_size(12).text_color(t.dim)
      .child(div().flex_1().min_w(0).truncate().child(live.title)))
    .child(div().h(1).w_full().flex_none().bg(live.focus ? t.accent : t.border))
    .child(div().flex_1().min_h(0).child(diffPane(t, live.diff, live.scroll, "Pick a row in the git loom panel.")));
}
