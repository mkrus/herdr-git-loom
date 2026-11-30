// The worktrees of the space folder's repo, for the folder line's menu.

import { git } from "./loom.js";

// `git worktree list --porcelain` text to [{ path, branch }].
// A bare or prunable entry is left out. A detached one has a null branch.
export function parseWorktrees(text) {
  const out = [];
  for (const block of String(text ?? "").split(/\n\s*\n/)) {
    const lines = block.split("\n");
    const path = lines.find((l) => l.startsWith("worktree "))?.slice(9);
    if (!path || lines.some((l) => l === "bare" || l.startsWith("prunable"))) continue;
    const ref = lines.find((l) => l.startsWith("branch "))?.slice(7);
    out.push({ path, branch: ref ? ref.replace(/^refs\/heads\//, "") : null });
  }
  return out;
}

// The worktrees of the repo at `folder`: [] when it is not a repo or has only one.
export async function worktrees(folder) {
  if (!folder) return [];
  try {
    const r = await git(folder, ["worktree", "list", "--porcelain"]);
    const list = r.code === 0 ? parseWorktrees(r.stdout) : [];
    return list.length > 1 ? list : [];
  } catch {
    return [];
  }
}

// The pinned folder of a tab when it is still a worktree in `list`, else null.
export const pinOf = (pins, tab, list) => {
  const p = tab ? pins.get(tab) : null;
  return p && list.some((w) => w.path === p) ? p : null;
};
