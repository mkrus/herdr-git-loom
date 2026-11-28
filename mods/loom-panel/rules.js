// The settings and float rules, in plain code so a harness can run them.

export const DEFAULTS = { diff: "bottom", split: 0.5, float: { w: 0.6, h: 0.7 }, hidden: false, auto: true };
export const SPLIT_MIN = 0.15;
export const SPLIT_MAX = 0.85;
export const FLOAT_MIN = 240;

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
// The float window's key: the base key, or one made for a move (see moveKey).
export const FLOAT_KEY = "loom-panel.diff";
const windowKey = (k) => typeof k === "string" && (k === FLOAT_KEY || k.startsWith(`${FLOAT_KEY}.`));
// A float side is a share of the window (above 0, up to 1), or pixels (at least FLOAT_MIN).
const side = (v, d) => (isNum(v) && ((v > 0 && v <= 1) || v >= FLOAT_MIN) ? v : d);

// Kept settings from whatever was saved: a wrong or missing value falls back to its default.
export function normalize(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const f = r.float && typeof r.float === "object" ? r.float : {};
  return {
    diff: r.diff === "float" ? "float" : "bottom",
    split: isNum(r.split) ? Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, r.split)) : DEFAULTS.split,
    float: { w: side(f.w, DEFAULTS.float.w), h: side(f.h, DEFAULTS.float.h), ...(windowKey(f.key) ? { key: f.key } : {}) },
    hidden: r.hidden === true,
    auto: r.auto !== false,
  };
}

// What Esc does: one step per press.
export const escapeStep = ({ floatOpen, marks }) => (floatOpen ? "float" : marks > 0 ? "marks" : "back");

// What the panel does about the float window: "open", "close" or "none".
// A dismissed float stays closed until the user picks a row: a key that moves the cursor, or a click.
// With no row (no tree) an open window closes, and it opens again when a row returns.
export function floatAction({ diff, open, dismissed, haveRow }) {
  if (diff !== "float" || !haveRow) return open ? "close" : "none";
  return !open && !dismissed ? "open" : "none";
}

// Where an edge strip of `edge` px lies in a window of w by h, as its top left corner.
// `edges` has the sides it sits on: { left, right, top, bottom }.
export function stripOffset(edges, w, h, edge) {
  return {
    x: edges.right ? w - edge : edges.left ? 0 : edge,
    y: edges.bottom ? h - edge : edges.top ? 0 : edge,
  };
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

// A drag of a left or top edge, or a corner with one, must move the window. Herdr keeps a window's
// top left when it is opened again under its key, and ignores `at`, so the move needs a new key.
export const movesWindow = (edges) => Boolean(edges.left || edges.top);
export const moveKey = (now) => `${FLOAT_KEY}.${now}`;
