// The diff of the selected row: the git commands of the spec, the size cap and the lines to draw.
// The rules are plain code, so a harness can run them (spec "Diffs" and "Diff text limits").

import { exec } from "herdr";

export const CAP = 512 * 1024;
export const TRUNCATED = "(diff truncated, open git loom for more)";
export const NO_COMMITS = "no commits of its own";
export const NO_CHANGES = "no changes";
export const BINARY = "binary file";

const git = (cwd, args) => exec("git", ["--no-optional-locks", ...args], { cwd });
const READ = ["--no-color", "--no-ext-diff"];
// A path with [ or * in it must match itself.
const literal = (path) => `:(literal)${path}`;

// Tab width: loom.tuiTabWidth when it is a whole number of 1 or more, else 4.
export async function tabWidth(folder) {
  try {
    const r = await git(folder, ["config", "--get", "loom.tuiTabWidth"]);
    const v = r.stdout.trim();
    const n = /^\d+$/.test(v) ? Number.parseInt(v, 10) : 0;
    return r.code === 0 && n >= 1 ? n : 4;
  } catch {
    return 4;
  }
}

// What the row shows: { text } printed as is, or { args, noIndex? } for a git call.
// A branch needs its base first, so it gives { branch: { tip, oldest } }.
export function plan(row) {
  switch (row.type) {
    case "header":
      return { args: ["diff", ...READ, "HEAD"] };
    case "file":
      if (row.state === "untracked") return { args: ["diff", ...READ, "--no-index", "--", "/dev/null", row.path], noIndex: true };
      return { args: ["diff", ...READ, "HEAD", "--", literal(row.path)] };
    case "branch":
      if (!row.oids?.length) return { text: NO_COMMITS };
      return { branch: { tip: row.oids[0], oldest: row.oids[row.oids.length - 1] } };
    case "commit":
      return { args: ["show", ...READ, "--stat", "--patch", row.oid] };
    case "cfile":
      return { args: ["show", ...READ, "--format=", row.commit, "--", literal(row.path)] };
    case "upstream": {
      const lines = [row.label, "", `${row.hash} ${row.subject}`];
      if (row.date) lines.push(row.date);
      lines.push("", row.ahead > 0 ? `${row.ahead} new ${row.ahead === 1 ? "commit" : "commits"}` : "no new commits");
      return { text: lines.join("\n") };
    }
    case "context":
      return { args: ["show", ...READ, row.hash] };
    default:
      return { text: "" };
  }
}

// The branch diff is <parent of the oldest owned commit>..<newest>.
// A root commit has no parent, so the base is the empty tree.
async function branchArgs(folder, { tip, oldest }) {
  const p = await git(folder, ["rev-parse", "--verify", "--quiet", `${oldest}^`]);
  let base = `${oldest}^`;
  // A root commit makes rev-parse exit 1 and print nothing; any other failure is an error.
  if (p.code === 1 && !String(p.stderr ?? "").trim()) {
    const e = await git(folder, ["hash-object", "-t", "tree", "/dev/null"]);
    base = e.stdout.trim();
  } else if (p.code !== 0) {
    throw new Error(String(p.stderr ?? "").trim().split("\n")[0] || `git exited ${p.code}`);
  }
  return ["diff", ...READ, `${base}..${tip}`];
}

// Cuts text above the cap at a line end. Returns { text, truncated }.
export function cap(text, limit = CAP) {
  if (text.length <= limit) return { text, truncated: false };
  const cut = text.lastIndexOf("\n", limit);
  return { text: text.slice(0, cut > 0 ? cut : limit), truncated: true };
}

// Where a scroll by lines or pages goes. `top` is the first shown line, `shown` the lines on screen.
// `to` is the line to hand to scroll_to_item, which moves the least that shows it.
export function scrollStep({ top, dir, page, shown, len }) {
  const rows = page ? Math.max(1, shown - 1) : 1;
  const next = Math.max(0, Math.min(Math.max(0, len - shown), top + dir * rows));
  return { top: next, to: dir > 0 ? Math.min(len - 1, next + shown - 1) : next };
}

// Runs the row's command. Returns { text, truncated } or { error }.
// exec hands back the first 8 MiB when output reaches its cap, so the cap above covers it.
export async function fetchDiff(row, folder) {
  const p = plan(row);
  if (p.text !== undefined) return { text: p.text, truncated: false };
  try {
    const args = p.branch ? await branchArgs(folder, p.branch) : p.args;
    const r = await git(folder, args);
    const out = cap(r.stdout);
    if (out.truncated) return out;
    const ok = r.code === 0 || (p.noIndex && r.code === 1);
    if (!ok) return { error: String(r.stderr ?? "").trim().split("\n")[0] || `git exited ${r.code}` };
    return out;
  } catch (err) {
    return { error: String(err?.message ?? err) };
  }
}

// One drawn line: { kind, text, sep?, band? }.
// Kinds: add, del, hunk, head, note, ctx, meta, and commit, field, subject, body for a commit's header.
// Git prints the header of a file after "diff " until its first "@@".
// `sep` marks a "diff " line after the first, which starts the next file.
// `band` marks the commit header: "commit <oid>", its fields, then the message, indented 4 spaces.
export function toLines(text, width = 4) {
  const tab = " ".repeat(width);
  const out = [];
  let state = "meta";
  let files = 0;
  // The part of a commit header: "fields", "msg", or null outside one.
  let part = null;
  let subject = false;
  for (const raw of text.split("\n")) {
    const line = raw.replace(/\t/g, tab);
    let kind;
    if (!out.length && /^commit [0-9a-f]+/.test(raw)) {
      part = "fields";
      out.push({ kind: "commit", text: line, band: true });
      continue;
    }
    if (part === "fields" && raw === "") part = "msg";
    else if (part === "msg" && raw !== "" && !raw.startsWith("    ")) part = null;
    if (part) {
      if (part === "fields") kind = "field";
      else if (raw === "") kind = "body";
      else if (!subject) {
        subject = true;
        kind = "subject";
      } else kind = "body";
      out.push({ kind, text: line === "" ? " " : line, band: true });
      continue;
    }
    if (/^Binary files .* differ$/.test(raw)) kind = "binary";
    else if (raw.startsWith("diff ")) {
      state = "head";
      kind = "head";
    } else if (state === "head") {
      if (raw.startsWith("@@")) {
        state = "hunk";
        kind = "hunk";
      } else kind = "head";
    } else if (state === "hunk") {
      if (raw.startsWith("@@")) kind = "hunk";
      else if (raw.startsWith("+")) kind = "add";
      else if (raw.startsWith("-")) kind = "del";
      else if (raw.startsWith("\\")) kind = "note";
      else kind = "ctx";
    } else kind = "meta";
    if (kind === "binary") out.push({ kind: "head", text: BINARY });
    else if (raw.startsWith("diff ") && files++ > 0) out.push({ kind, text: line, sep: true });
    else out.push({ kind, text: line === "" ? " " : line });
  }
  if (out.length && out[out.length - 1].text === " ") out.pop();
  return out;
}

// Whether drawn lines show something: not only "no changes" or "no commits of its own".
export const hasContent = (lines) =>
  lines.some((l) => !(l.text === NO_CHANGES && l.kind === "note") && !(l.text === NO_COMMITS && l.kind === "meta"));

// The lines of a fetched result, with the notice lines the spec asks for.
export function view(res, width) {
  if (res.error) return [{ kind: "note", text: res.error }];
  const lines = toLines(res.text, width);
  if (!lines.length && !res.truncated) lines.push({ kind: "note", text: NO_CHANGES });
  if (res.truncated) lines.push({ kind: "note", text: TRUNCATED });
  return lines;
}
