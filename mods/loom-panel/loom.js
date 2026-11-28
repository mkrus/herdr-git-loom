// Loads the git-loom status tree: the checks, the JSON answer and the rows.
// Every git call has --no-optional-locks, so a read never rewrites the index
// and the folder watch never sees its own reads.

import { exec } from "herdr";

export const SCHEMA = 1;

export const git = (cwd, args) => exec("git", ["--no-optional-locks", ...args], { cwd });
const firstLine = (s) => String(s ?? "").trim().split("\n")[0];

const PAUSED_PATHS = ["rebase-merge", "rebase-apply", "MERGE_HEAD", "CHERRY_PICK_HEAD", "loom/state.json"];
const PLAIN = {
  rebase: "A git rebase is in progress. Finish it with `git rebase --continue` or `git rebase --abort`.",
  merge: "A git merge is in progress. Finish it with `git merge --continue` or `git merge --abort`.",
  "cherry-pick": "A git cherry-pick is in progress. Finish it with `git cherry-pick --continue` or `git cherry-pick --abort`.",
};

const empty = (id, text, extra = {}) => ({ kind: "empty", id, text, ...extra });

// The count of commits at and before the base: loom.statusContext, else 1, floor 1.
export async function statusContext(folder) {
  try {
    const r = await git(folder, ["config", "--get", "loom.statusContext"]);
    const n = Number.parseInt(r.stdout.trim(), 10);
    return r.code === 0 && n >= 1 ? n : 1;
  } catch {
    return 1;
  }
}

// What is paused in the folder's git dir: "loom", "rebase", "merge", "cherry-pick" or null.
async function paused(folder) {
  const args = ["rev-parse", "--path-format=absolute", ...PAUSED_PATHS.flatMap((p) => ["--git-path", p])];
  let paths;
  try {
    const r = await git(folder, args);
    paths = r.stdout.split("\n").filter(Boolean);
    if (r.code !== 0 || paths.length !== PAUSED_PATHS.length) return null;
    // ls prints the paths that exist and fails when one is missing, so read what it printed.
    const ls = await exec("ls", ["-d", ...paths], { cwd: folder });
    const there = new Set(ls.stdout.split("\n").filter(Boolean));
    const has = (i) => there.has(paths[i]);
    if (has(4)) return "loom";
    if (has(0) || has(1)) return "rebase";
    if (has(2)) return "merge";
    if (has(3)) return "cherry-pick";
  } catch {
    return null;
  }
  return null;
}

// Runs the checks in the order of the spec and returns one of:
//   { kind: "tree", graph, rows } or { kind: "empty", id, text, sub?, code? }
export async function load({ folder, remote, n, all }) {
  if (remote) return empty("remote", "Not supported on remote spaces");
  if (!folder) return empty("no-folder", "No folder");
  let top;
  try {
    const r = await git(folder, ["rev-parse", "--show-toplevel"]);
    if (r.code !== 0) return empty("not-repo", "Not a git repository", { sub: folder });
    top = r.stdout.trim();
  } catch {
    return empty("no-folder", "Folder not found", { sub: folder });
  }
  const kind = await paused(folder);
  if (kind && kind !== "loom") return empty("paused-git", PLAIN[kind]);
  let r;
  try {
    r = await exec("git-loom", ["--agent", "status", "-n", String(n), ...(all ? ["--all"] : []), "-f"], { cwd: folder });
  } catch {
    return empty("not-installed", "git-loom is not installed", { warn: true, code: "cargo install git-loom" });
  }
  let json = null;
  try {
    json = JSON.parse(r.stdout.trim());
  } catch {}
  if (!json || (json.status !== "ok" && json.status !== "error")) return unreadable(r);
  if (json.status === "error") {
    if (typeof json.message !== "string" || !json.message) return unreadable(r);
    return empty(kind === "loom" ? "paused-loom" : "error", json.message);
  }
  const graph = json.graph;
  if (!graph || typeof graph !== "object") return unreadable(r);
  if (graph.schema !== SCHEMA) {
    return empty("schema", `git-loom reports graph schema ${graph.schema}. This panel supports schema ${SCHEMA}.`);
  }
  try {
    return { kind: "tree", graph, top, rows: buildRows(graph) };
  } catch {
    return unreadable(r);
  }
}

const unreadable = (r) => empty("unreadable", `git-loom gave no readable answer (exit ${r.code})`, { sub: firstLine(r.stderr) });

// The graph shape is in git-loom specs/019-agent.md, "The status graph".
// One row per entity, in the order of `git-loom status -f`. The JSON has no
// ids for rows, so each row's key comes from the ids git-loom prints.
export function buildRows(graph) {
  const rows = [];
  // The first row of a section has `gap`: space above it, except at the top of the tree.
  let section = false;
  const push = (r) => {
    if (section && rows.length) r.gap = true;
    section = false;
    rows.push(r);
  };
  const commit = (c) => push({ type: "commit", key: c.oid, id: c.id, oid: c.oid, hash: c.hash, subject: c.subject, files: c.files ?? [] });
  const lc = graph.local_changes;
  if (lc) {
    push({ type: "header", key: lc.id ?? "zz", id: lc.id ?? "zz" });
    for (const f of lc.files ?? []) push({ type: "file", key: `file:${f.id}`, id: f.id, path: f.path, status: `${f.index}${f.worktree}`, state: f.state });
  }
  section = true;
  for (const c of graph.loose_commits ?? []) commit(c);
  const groups = graph.branches ?? [];
  groups.forEach((g, i) => {
    // A group's lane runs on into the group it is stacked on, when that one is next.
    const stacked = Boolean(g.stacked_on) && Boolean(groups[i + 1]?.names?.some((n) => n.name === g.stacked_on));
    const from = rows.length;
    section = true;
    const oids = (g.commits ?? []).map((c) => c.oid);
    for (const n of g.names ?? []) push({ type: "branch", key: `branch:${n.id}`, id: n.id, name: n.name, remote: n.remote, oids });
    for (const c of g.commits ?? []) commit(c);
    for (const r of rows.slice(from)) {
      r.stacked = stacked;
      r.group = i;
    }
  });
  const up = graph.upstream;
  section = true;
  if (up) push({ type: "upstream", key: "upstream", label: up.label, hash: up.base_hash, subject: up.base_subject, date: up.base_date, ahead: up.commits_ahead ?? 0 });
  for (const c of graph.context_commits ?? []) push({ type: "context", key: `ctx:${c.hash}`, hash: c.hash, date: c.date, subject: c.subject });
  return rows;
}
