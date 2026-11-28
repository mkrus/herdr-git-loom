// The "Float" diff window: its link to the panel, and its view.
// The panel and the window are two copies of the mod, and Herdr has no message between copies.
// Module code is shared by copies, so `live` lives at module scope on purpose: it is how the panel hands the diff over.
// A reinstall loads new module code, which splits the old copies from the new ones until both reload.

import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { openOverlay, closeOverlay, props, settings as appSettings } from "herdr";
import { diffPane } from "./diffpane.js";
import { settings, saveSettings } from "./store.js";
import { resized, stripOffset, quietUntil, isQuiet } from "./rules.js";

export const MOD = "loom-panel";
export const KEY = "loom-panel.diff";
const BAR = 28;
const EDGE = 6;

// id: the open window. dismissed: closed until the user picks a row.
// quietUntil: until then a close is the panel closing or reopening the window, so it is no dismissal.
// diff, scroll, title, focus: what the panel shows in it. rev: counts changes, for the window to see.
export const live = { id: null, dismissed: false, quietUntil: 0, diff: null, scroll: null, title: "", focus: false, rev: 0 };

export const publish = (change) => {
  Object.assign(live, change);
  live.rev++;
};

// Opens or replaces the window by its key, so Herdr remembers where it sits.
export function openFloat(size, at) {
  const f = size ?? settings().float;
  live.id = openOverlay({ mod: MOD, kind: "window", key: KEY, keep: true, width: f.w, height: f.h, ...(at ? { at } : {}), props: { diff: true } });
  return live.id;
}

// Marks the next close as the panel's own, for a second: a reopen that never starts must not hide real closes.
export const quiet = () => {
  live.quietUntil = quietUntil(Date.now());
};

// `dismiss`: the person closed it, so it stays closed until they pick a row.
export function closeFloat(dismiss = false) {
  const id = live.id;
  live.id = null;
  if (dismiss) live.dismissed = true;
  else quiet();
  if (id) closeOverlay(id);
}

// The window's own copy of the view.
export function initFloat(view, cx, checking) {
  view.role = "diff";
  view.overlay = props().overlay;
  view.size = null;
  view.drag = null; // { edges, x, y, w, h, dx, dy, ox, oy } while an edge is dragged
  view.seen = -1;
  if (checking) return;
  live.id = view.overlay;
  live.dismissed = false;
  live.quietUntil = 0;
  // Module state has no event, so the window looks for a change.
  cx.timer.every(100, (cx) => {
    if (live.rev === view.seen) return;
    view.seen = live.rev;
    cx.notify();
  });
}

// Herdr ends the window by closing the copy. A close by the panel is no dismissal.
export function closedFloat(view) {
  if (view.role !== "diff" || isQuiet(live.quietUntil, Date.now())) return;
  if (live.id === view.overlay) live.id = null;
  live.dismissed = true;
}

export function floatView(t, view) {
  if (settings().diff !== "float") {
    closeOverlay(view.overlay);
    return div();
  }
  const d = view.drag;
  // Event positions and sizes are window px; the overlay's width and height are script px.
  const zoom = Number(appSettings().zoom) || 1;
  const size = view.size ?? { width: 0, height: 0 };
  const shown = d ? resized({ w: d.w, h: d.h, dx: d.dx / zoom, dy: d.dy / zoom, edges: d.edges }) : null;
  const strip = (id, edges, cursor, place) => {
    let el = div().id(`float-${id}`).absolute().flex_none();
    el = place(el);
    el = cursor(el);
    return el.on_mouse_down("left", (e, cx) => {
      cx.stop_propagation();
      const lp = e.local_position ?? { x: 0, y: 0 };
      // The window's top left, from where this strip lies in it.
      const off = stripOffset(edges, size.width, size.height, EDGE * zoom);
      view.drag = { edges, x: e.position.x, y: e.position.y, w: size.width / zoom, h: size.height / zoom, dx: 0, dy: 0, ox: e.position.x - lp.x - off.x, oy: e.position.y - lp.y - off.y };
      cx.notify();
    });
  };
  const handles = [
    strip("l", { left: 1 }, (e) => e.cursor_ew_resize(), (e) => e.left(0).top(EDGE).bottom(EDGE).w(EDGE)),
    strip("r", { right: 1 }, (e) => e.cursor_ew_resize(), (e) => e.right(0).top(EDGE).bottom(EDGE).w(EDGE)),
    strip("t", { top: 1 }, (e) => e.cursor_ns_resize(), (e) => e.top(0).left(EDGE).right(EDGE).h(EDGE)),
    strip("b", { bottom: 1 }, (e) => e.cursor_ns_resize(), (e) => e.bottom(0).left(EDGE).right(EDGE).h(EDGE)),
    strip("tl", { top: 1, left: 1 }, (e) => e.cursor_nwse_resize(), (e) => e.top(0).left(0).size(EDGE)),
    strip("br", { bottom: 1, right: 1 }, (e) => e.cursor_nwse_resize(), (e) => e.bottom(0).right(0).size(EDGE)),
    strip("tr", { top: 1, right: 1 }, (e) => e.cursor_nesw_resize(), (e) => e.top(0).right(0).size(EDGE)),
    strip("bl", { bottom: 1, left: 1 }, (e) => e.cursor_nesw_resize(), (e) => e.bottom(0).left(0).size(EDGE)),
  ];
  const end = (cx) => {
    const g = view.drag;
    view.drag = null;
    if (g) {
      const s = resized({ w: g.w, h: g.h, dx: g.dx / zoom, dy: g.dy / zoom, edges: g.edges });
      saveSettings({ float: { w: Math.round(s.w), h: Math.round(s.h) } });
      quiet();
      // `at` is in window px, so the shift of a left or top edge goes back to them.
      const at = g.edges.left || g.edges.top ? { x: Math.round(g.ox + (g.edges.left ? (g.w - s.w) * zoom : 0)), y: Math.round(g.oy + (g.edges.top ? (g.h - s.h) * zoom : 0)) } : undefined;
      openFloat({ w: Math.round(s.w), h: Math.round(s.h) }, at);
    }
    cx.notify();
  };
  return v_flex().id("loom-float").size_full().relative().bg(t.chrome).text_color(t.foreground)
    .on_size_change((s, cx) => {
      view.size = s;
      cx.notify();
    })
    .when(Boolean(d), (el) => el
      .on_window_mouse_move((e, cx) => {
        if (!e.pressed_button) return end(cx);
        d.dx = e.position.x - d.x;
        d.dy = e.position.y - d.y;
        cx.notify();
      })
      .on_window_mouse_up("left", (_e, cx) => end(cx)))
    .child(h_flex().h(BAR + EDGE).flex_none().pl(12).pr(EDGE).pt(EDGE).items_center().gap(8).text_size(12).text_color(t.dim)
      .child(div().flex_1().min_w(0).truncate().child(live.title))
      .when(Boolean(shown), (el) => el.child(div().flex_none().child(`${Math.round(shown.w)} x ${Math.round(shown.h)}`)))
      .child(div().id("float-close").size(22).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click((_e, cx) => {
          cx.stop_propagation();
          closeOverlay(view.overlay);
        })
        .tooltip("Close").child("✕")))
    .child(div().h(1).w_full().flex_none().bg(live.focus ? t.accent : t.border))
    .child(div().flex_1().min_h(0).pr(EDGE).pb(EDGE).child(diffPane(t, live.diff, live.scroll, "")))
    .children(handles);
}
