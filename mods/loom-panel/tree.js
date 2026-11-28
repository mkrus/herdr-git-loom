// The cursor, the open state and the marks of the tree.
// No gpui here: the rules of spec 020 ("Tree Content and Open/Close", "Selection") run in plain code.
// State: { cursor: row key, at: its index, open: Map key -> bool, marks: Set of keys, cls: class of the marks }.

export const CANNOT = "Cannot mark this row";

const CLASS = { header: "local changes", file: "files", branch: "branches", commit: "commits", cfile: "commit files" };

export const newTree = () => ({ cursor: null, at: 0, open: new Map(), marks: new Set(), cls: null });

const hasKids = (r) => r.type === "header" || (r.type === "commit" && r.files.length > 0);

// Local changes start open, commits closed.
export const isOpen = (st, r) => st.open.get(r.key) ?? r.type === "header";

// The rows on screen: the rows of loom.js plus a commit's file rows while it is open.
export function visible(rows, st) {
  const out = [];
  let filesShown = true;
  for (const r of rows) {
    if (r.type === "header") filesShown = isOpen(st, r);
    if (r.type === "file" && !filesShown) continue;
    out.push(r);
    if (r.type === "commit" && isOpen(st, r)) {
      for (const f of r.files) out.push({ type: "cfile", key: `cfile:${f.id}`, id: f.id, commit: r.oid, group: r.group, stacked: r.stacked, path: f.path, status: String(f.index ?? "").trim() });
    }
  }
  return out;
}

// Keeps the cursor on its row, else on the row now at its place; returns the rows on screen.
export function settle(rows, st) {
  const vis = visible(rows, st);
  if (!vis.length) {
    st.cursor = null;
    st.at = 0;
    return vis;
  }
  let i = vis.findIndex((r) => r.key === st.cursor);
  if (i < 0) i = Math.min(st.at, vis.length - 1);
  st.cursor = vis[i].key;
  st.at = i;
  return vis;
}

export function move(rows, st, delta) {
  const vis = settle(rows, st);
  if (!vis.length) return;
  st.at = Math.max(0, Math.min(vis.length - 1, st.at + delta));
  st.cursor = vis[st.at].key;
}

export function select(rows, st, key) {
  const vis = settle(rows, st);
  const i = vis.findIndex((r) => r.key === key);
  if (i >= 0) {
    st.at = i;
    st.cursor = key;
  }
}

// A hidden row cannot stay marked.
function prune(rows, st) {
  const shown = new Set(visible(rows, st).map((r) => r.key));
  for (const k of st.marks) if (!shown.has(k)) st.marks.delete(k);
  if (!st.marks.size) st.cls = null;
}

export function open(rows, st) {
  const r = settle(rows, st)[st.at];
  if (r && hasKids(r)) st.open.set(r.key, true);
}

// Closes the row, or jumps to the parent of a file row and closes that.
export function close(rows, st) {
  const vis = settle(rows, st);
  const r = vis[st.at];
  if (!r) return;
  let target = null;
  if (hasKids(r) && isOpen(st, r)) target = r;
  else if (r.type === "file" || r.type === "cfile") {
    for (let i = st.at - 1; i >= 0 && !target; i--) if (hasKids(vis[i])) target = vis[i];
  }
  if (!target) return;
  st.open.set(target.key, false);
  prune(rows, st);
  select(rows, st, target.key);
}

export function toggle(rows, st) {
  const r = settle(rows, st)[st.at];
  if (!r || !hasKids(r)) return;
  if (isOpen(st, r)) close(rows, st);
  else open(rows, st);
}

// Marks or unmarks the cursor row and moves down; returns the notice text, "" for none.
export function mark(rows, st) {
  const r = settle(rows, st)[st.at];
  if (!r) return "";
  const cls = CLASS[r.type];
  if (!cls) {
    move(rows, st, 1);
    return CANNOT;
  }
  if (st.marks.has(r.key)) {
    st.marks.delete(r.key);
    if (!st.marks.size) st.cls = null;
  } else {
    if (st.cls && st.cls !== cls) return `selection holds ${st.cls}; Esc clears it`;
    st.marks.add(r.key);
    st.cls = cls;
  }
  move(rows, st, 1);
  return "";
}

export function clearMarks(st) {
  st.marks.clear();
  st.cls = null;
}
