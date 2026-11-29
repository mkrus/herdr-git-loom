// The settings and float rules, in plain code so a harness can run them.

export const DEFAULTS = { diff: "bottom", split: 0.5, float: { w: 0.6, h: 0.7 }, paneW: null, hidden: false, auto: true };
export const SPLIT_MIN = 0.15;
export const SPLIT_MAX = 0.85;
export const FLOAT_MIN = 240;
// The narrowest "Split" pane width that is kept, in px.
export const SPLIT_PANE_MIN = 200;

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
// The float window's key: the base key, or one an older version made to move the window.
export const FLOAT_KEY = "loom-panel.diff";
const windowKey = (k) => typeof k === "string" && (k === FLOAT_KEY || k.startsWith(`${FLOAT_KEY}.`));
// A float side is a share of the window (above 0, up to 1), or pixels (at least FLOAT_MIN).
const side = (v, d) => (isNum(v) && ((v > 0 && v <= 1) || v >= FLOAT_MIN) ? v : d);

// Kept settings from whatever was saved: a wrong or missing value falls back to its default.
export function normalize(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const f = r.float && typeof r.float === "object" ? r.float : {};
  return {
    diff: r.diff === "float" || r.diff === "split" ? r.diff : "bottom",
    split: isNum(r.split) ? Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, r.split)) : DEFAULTS.split,
    float: { w: side(f.w, DEFAULTS.float.w), h: side(f.h, DEFAULTS.float.h), ...(windowKey(f.key) ? { key: f.key } : {}) },
    // The "Split" pane's width, or null until a pane has shown one.
    paneW: isNum(r.paneW) && r.paneW >= SPLIT_PANE_MIN ? r.paneW : null,
    hidden: r.hidden === true,
    auto: r.auto !== false,
  };
}

// What Esc does: one step per press.
export const escapeStep = ({ floatOpen, marks }) => (floatOpen ? "float" : marks > 0 ? "marks" : "back");

// What the panel does about the float window: "open", "close" or "none".
// A dismissed float stays closed until the user picks a row: a key that moves the cursor, or a click.
// With no row (no tree), or a row with nothing to show, an open window closes, and it opens again
// at the next row with a diff. `content` is null while the row's diff loads: nothing changes then.
export function floatAction({ diff, open, dismissed, haveRow, content }) {
  if (diff !== "float" || !haveRow || content === false) return open ? "close" : "none";
  if (content == null) return "none";
  return !open && !dismissed ? "open" : "none";
}

// What the panel does about the "Split" pane: "open", "close" or "none".
// It opens for a row with a diff, and stays where it is through rows, reloads and tab changes.
// It closes only when the diff view is no longer "Split". A dismissed pane waits for a row pick.
export function splitAction({ diff, open, dismissed, haveRow, content }) {
  if (diff !== "split") return open ? "close" : "none";
  return !open && !dismissed && haveRow && content === true ? "open" : "none";
}

// The pane.resize that takes a "Split" pane from `width` to `want`, or null when it is close enough.
// The pane is on the right, so its left border moves: left grows it, right shrinks it.
export function paneResize(width, want) {
  const d = Math.round(want - width);
  if (Math.abs(d) < 2) return null;
  return { direction: d > 0 ? "left" : "right", px: Math.abs(d) };
}

// A close by the panel (a reopen, a close for no tree) is quiet for a second, so it is no dismissal.
// A deadline needs no timer, and a reopen that never starts stops hiding real closes when it passes.
export const QUIET_MS = 1000;
export const quietUntil = (now) => now + QUIET_MS;
export const isQuiet = (until, now) => now < until;

// The size to open the float with, in pixels, after a drag of its edges.
// `edges` has the sides dragged: { left, right, top, bottom } as -1, 0 or 1; `dx`, `dy` are the pointer's move.
export function resized({ w, h, dx, dy, edges }) {
  const grow = (size, delta, lo, hi) => Math.max(FLOAT_MIN, size + (hi ? delta : 0) - (lo ? delta : 0));
  return { w: grow(w, dx, edges.left, edges.right), h: grow(h, dy, edges.top, edges.bottom) };
}

// The title of the float: what the cursor row is.
export function rowTitle(row) {
  if (!row) return "";
  switch (row.type) {
    case "header": return "local changes";
    case "branch": return row.name;
    case "commit": return `${row.id ?? ""} ${row.subject ?? ""}`.trim();
    case "context": return `${row.hash ?? ""} ${row.subject ?? ""}`.trim();
    case "upstream": return row.label ?? "";
    default: return row.path ?? "";
  }
}

// A message as lines of parts, [{ text } | { code, after }]: a command in backticks, or a command
// after a colon at the end of a line (git, git-loom, loom or cargo, with an argument), is code.
// Punctuation right after a command goes in `after`, to stay with its box.
// A line with an unmatched backtick is plain text, since git-loom's messages come from outside.
export function messageParts(text) {
  const CMD = /^(.*:)\s+((?:git|git-loom|loom|cargo) \S.*)$/;
  return String(text).split("\n").filter((l) => l.trim()).map((line) => {
    const m = CMD.exec(line);
    if (m && !line.includes("`")) return [{ text: m[1] }, { code: m[2], after: "" }];
    const bits = line.split("`");
    if (bits.length % 2 === 0) return [{ text: line.trim() }];
    const parts = [];
    bits.forEach((p, i) => {
      if (i % 2) return parts.push({ code: p, after: "" });
      const punct = parts.length ? /^[.,;:!?)]+/.exec(p)?.[0] ?? "" : "";
      if (punct) parts[parts.length - 1].after = punct;
      const rest = p.slice(punct.length).trim();
      if (rest) parts.push({ text: rest });
    });
    return parts.filter((p) => p.code || p.text);
  });
}

// A long folder shows its end, which names the repo or worktree: …/worktrees/ios-widgets-small.
// It counts folder names only: not the "~", and not the empty part before a leading "/".
export function endPath(p) {
  const names = String(p).split("/").filter((n) => n && n !== "~");
  return p.length > 32 && names.length > 3 ? `…/${names.slice(-2).join("/")}` : p;
}

// A float size given as shares of the window, which only the first open uses: Herdr then sizes the window.
// In pixels, the window is sized by its content, so a drag can resize it live.
export const isShare = (f) => f.w <= 1 || f.h <= 1;
