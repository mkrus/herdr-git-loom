// Opens `git-loom tui` in a Herdr tab that closes when the TUI quits.
// `hc run` starts the program bare, with no login shell to stay behind.
// Labels that name a tab id Herdr does not know yet make Herdr show it as a new tab in that space.

import { exec, hc, notify } from "herdr";

// The tab id Herdr expects: "tb" and 32 hex digits.
export function newTabId(random = Math.random) {
  return `tb${Array.from({ length: 32 }, () => "0123456789abcdef"[Math.floor(random() * 16)]).join("")}`;
}

// The `hc` arguments for the TUI tab.
export function tuiArgs({ program, folder, space, tab, args = ["tui"] }) {
  return ["run", "--bg", "--no-parent", "--rm", "--cwd", folder, "--label", `herdr.space=${space}`, "--label", `herdr.tab=${tab}`, "--", program, ...args];
}

// Whether a TUI can open for `where` (a folder.js result): null, or why not.
export function tuiBlock(where) {
  if (!where?.space) return "No space is active";
  if (where.remote) return "Not supported on remote spaces";
  if (!where.folder) return "No folder";
  return null;
}

export const folderExists = (path) => exec("test", ["-d", path]).then((r) => r.code === 0, () => false);

// Opens the TUI for `where`. Returns the new tab id, or null after a notice.
export async function openTui(where) {
  if (!(await usable(where))) return null;
  // herdr-core may not have the login PATH, so the program is found first.
  const found = await exec("sh", ["-c", "command -v git-loom"]).catch(() => null);
  const program = found?.code === 0 ? found.stdout.trim() : null;
  if (!program) {
    notify({ title: "git-loom not found", level: "warning" });
    return null;
  }
  return start(where, program, ["tui"], "git loom");
}

// Opens a login shell in `where`'s folder. Returns the new tab id, or null after a notice.
export async function openTerminal(where) {
  if (!(await usable(where))) return null;
  const found = await exec("sh", ["-c", 'printf %s "$SHELL"']).catch(() => null);
  return start(where, found?.stdout.trim() || "/bin/zsh", ["-l"], "the terminal");
}

// Shows `where`'s folder in Finder.
export async function revealFolder(where) {
  if (!(await usable(where))) return;
  const r = await exec("open", [where.folder]).catch(() => null);
  if (r?.code !== 0) notify({ title: "Couldn't open Finder", body: r?.stderr?.trim() || "", level: "error" });
}

async function usable(where) {
  const block = tuiBlock(where);
  if (block) {
    notify({ title: "Can't open the folder", body: block, level: "warning" });
    return false;
  }
  if (!(await folderExists(where.folder))) {
    notify({ title: "Folder not found", body: where.folder, level: "warning" });
    return false;
  }
  return true;
}

async function start(where, program, args, what) {
  const tab = newTabId();
  const r = await hc(tuiArgs({ program, folder: where.folder, space: where.space.id, tab, args })).catch(() => null);
  if (r?.code !== 0) {
    notify({ title: `Couldn't start ${what}`, body: r?.stderr?.trim() || "", level: "error" });
    return null;
  }
  return tab;
}
