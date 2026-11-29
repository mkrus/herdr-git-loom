// The "Float" diff window: its link to the panel, and its view.
// The panel and the window are two copies of the mod, and Herdr has no message between copies.
// Module code is shared by copies, so `live` lives at module scope on purpose: it is how the panel hands the diff over.
// A reinstall loads new module code, which splits the old copies from the new ones until both reload.

import { div } from "gpui-kit";
import { v_flex } from "gpui-base";
import { openOverlay, closeOverlay, props, settings as appSettings } from "herdr";
import { diffPane } from "./diffpane.js";
import { settings, saveSettings } from "./store.js";
import { titleBar, BAR } from "./modes.js";
import { resized, quietUntil, isQuiet, isShare, FLOAT_KEY } from "./rules.js";

export const MOD = "loom-panel";
const EDGE = 6;

// id: the open window. dismissed: closed until the user picks a row.
// quietUntil: until then a close is the panel closing or reopening the window, so it is no dismissal.
// diff, scroll, title, focus: what the panel shows in it. rev: counts changes, for the window to see.
// panel: a panel copy is open. splitNewUntil, splitFails: see split.js and the panel's syncSplit.
// dialog: the help or settings dialog the panel opened while it had the keyboard.
export const live = { dialog: null, id: null, dismissed: false, quietUntil: 0, diff: null, scroll: null, title: "", focus: false, rev: 0, panel: false, lastFocus: null, floatSeen: false, splitNewUntil: 0, splitFails: 0 };

export const publish = (change) => {
  Object.assign(live, change);
  live.rev++;
};

// Opens or replaces the window by its key, so Herdr remembers where it sits.
// A size in pixels opens it sized by its content, which floatView sets; shares give Herdr the size.
export function openFloat() {
  const f = settings().float;
  live.id = openOverlay({ mod: MOD, kind: "window", key: f.key ?? FLOAT_KEY, keep: true,
    ...(isShare(f) ? { width: f.w, height: f.h } : {}), props: { diff: true } });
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
  view.drag = null; // { edges, x, y, w, h, dx, dy } while an edge is dragged
  view.seen = -1;
  if (checking) return;
  live.id = view.overlay;
  live.dismissed = false;
  live.floatSeen = true;
  // quietUntil stays: after a reopen, the old window's close may come after this copy starts.
  // Module state has no event, so the window looks for a change.
  cx.timer.every(100, (cx) => {
    if (live.rev === view.seen) return;
    view.seen = live.rev;
    cx.notify();
  });
}

// Herdr ends the window by closing the copy. A close by the panel is no dismissal.
// The close the quiet deadline was for uses it up, so a real close right after still counts.
export function closedFloat(view) {
  if (view.role !== "diff") return;
  if (isQuiet(live.quietUntil, Date.now())) {
    live.quietUntil = 0;
    return;
  }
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
      // A content-sized window starts from the size the panel gave it; a size report can lag behind.
      const f0 = settings().float;
      const base = isShare(f0) ? { w: size.width / zoom, h: size.height / zoom } : { w: f0.w, h: f0.h };
      view.drag = { edges, x: e.position.x, y: e.position.y, ...base, dx: 0, dy: 0 };
      cx.notify();
    });
  };
  // Only the right and bottom edges resize: Herdr has no call to move a window, and keeps its top left.
  // The strips have no background and lie over the content, which runs to the edge.
  const handles = [
    strip("r", { right: 1 }, (e) => e.cursor_ew_resize(), (e) => e.right(0).top(EDGE).bottom(EDGE).w(EDGE)),
    strip("b", { bottom: 1 }, (e) => e.cursor_ns_resize(), (e) => e.bottom(0).left(EDGE).right(EDGE).h(EDGE)),
    strip("br", { bottom: 1, right: 1 }, (e) => e.cursor_nwse_resize(), (e) => e.bottom(0).right(0).size(EDGE)),
  ];
  // The window has resized live, so the drag's end only saves the size.
  const end = (cx) => {
    const g = view.drag;
    view.drag = null;
    if (g) {
      const s = resized({ w: g.w, h: g.h, dx: g.dx / zoom, dy: g.dy / zoom, edges: g.edges });
      const key = settings().float.key;
      saveSettings({ float: { w: Math.round(s.w), h: Math.round(s.h), ...(key ? { key } : {}) } });
    }
    cx.notify();
  };
  // Sized by its content: the saved size, or the size a drag gives now.
  const f = settings().float;
  const fixed = shown ?? (isShare(f) ? null : f);
  return v_flex().id("loom-float").when(Boolean(fixed), (el) => el.w(Math.round(fixed.w)).h(Math.round(fixed.h))).when(!fixed, (el) => el.size_full())
    .relative().bg(t.chrome).text_color(t.foreground)
    .on_size_change((s, cx) => {
      view.size = s;
      // The first open is sized by shares of the window: keep its size in pixels, and open it
      // again in its place, sized by its content, so a drag can resize it live.
      // settings() reads the saved pixels at once, so the new copy does not reopen again.
      if (isShare(settings().float) && !view.drag && s.width > 0) {
        const key = settings().float.key;
        saveSettings({ float: { w: Math.round(s.width / zoom), h: Math.round(s.height / zoom), ...(key ? { key } : {}) } });
        quiet();
        openFloat();
      }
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
    .child(titleBar(t, live.title, { el: (b) => b.h(BAR + EDGE).pt(EDGE), extra: div().id("float-close").size(22).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click((_e, cx) => {
          cx.stop_propagation();
          closeOverlay(view.overlay);
        })
        .tooltip("Close").child("✕") }))
    .child(div().h(1).w_full().flex_none().bg(live.focus ? t.accent : t.border))
    .child(div().flex_1().min_h(0).child(diffPane(t, live.diff, live.scroll, "")))
    .children(handles);
}
