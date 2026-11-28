// The live folder of a Claude Code session. Claude Code keeps its process in the folder it
// started in, and moves into a worktree only inside itself. Its transcript records the folder
// with each message: the session file (<config>/sessions/<pid>.json) names the transcript.

import { exec, readTextFile } from "herdr";

// The transcript's folder under <config>/projects: Claude Code's name for the start folder.
export const projectDir = (cwd) => String(cwd).replace(/[^A-Za-z0-9]/g, "-");

// The folder of the last transcript line that has one, or null.
export function lastCwd(text) {
  const lines = String(text).split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].includes('"cwd"')) continue;
    try {
      const cwd = JSON.parse(lines[i]).cwd;
      if (typeof cwd === "string" && cwd.startsWith("/")) return cwd;
    } catch {
      // The first line of a tail is cut.
    }
  }
  return null;
}

// CLAUDE_CONFIG_DIR from `ps -wwE` output (the command, then its environment), or null.
// A path with a space cannot be told apart from the next variable, so it is not found.
export function configDir(psOut) {
  const m = /(?:^|\s)CLAUDE_CONFIG_DIR=(\/\S+)/.exec(String(psOut));
  return m ? m[1] : null;
}

// The config folder with the process's session file: its CLAUDE_CONFIG_DIR, else ~/.claude, else ~/.claude-*.
const FIND = 'for d in "$2" "$HOME/.claude" "$HOME"/.claude-*; do [ -n "$d" ] && [ -f "$d/sessions/$1.json" ] && { printf "%s\\n" "$d"; exit 0; }; done; exit 1';

// The config folder of a Claude Code process, or null with no session file.
export async function findConfig(pid) {
  if (!/^\d+$/.test(String(pid ?? ""))) return null;
  // The whole environment of the process: read one variable, and never log it.
  const env = await exec("ps", ["-wwE", "-p", String(pid), "-o", "command="]);
  const found = await exec("sh", ["-c", FIND, "sh", String(pid), configDir(env.stdout) ?? ""]);
  return found.code === 0 && found.stdout.trim() ? found.stdout.trim() : null;
}

// The session a process runs now: { transcript, start }, or null.
// Claude Code rewrites the file as the session goes, and a new session (/clear, /resume) gets a new id.
export async function readSession(dir, pid) {
  let session;
  try {
    session = JSON.parse((await readTextFile(`${dir}/sessions/${pid}.json`)) ?? "");
  } catch {
    return null;
  }
  if (!session?.sessionId || typeof session.cwd !== "string") return null;
  return { transcript: `${dir}/projects/${projectDir(session.cwd)}/${session.sessionId}.jsonl`, start: session.cwd };
}

// The last folder in a transcript, or null when it cannot be read or holds none near its end.
export async function readCwd(transcript) {
  // A tool result can fill a long line, so a short tail may hold no folder.
  for (const bytes of [65536, 1048576]) {
    const r = await exec("tail", ["-c", String(bytes), transcript]);
    if (r.code !== 0) return null;
    const cwd = lastCwd(r.stdout);
    if (cwd) return cwd;
  }
  return null;
}

// The next record of a process: { pid, dir, transcript, start, cwd, failed }.
// A read that finds no folder keeps the folder it had: a new session (/clear) does not move the
// process, and a resumed one has its folders in its transcript already.
// With no folder yet, the session's start folder stands in.
export function nextRecord(prev, session, cwd) {
  return { ...prev, ...session, cwd: cwd ?? prev.cwd ?? session?.start ?? null, failed: !cwd };
}

// A process with no session file: the panel looks for one on each look for FIRST_MS after the
// first try, since a new process writes it soon, then once per RETRY_MS.
export const FIRST_MS = 10000;
export const RETRY_MS = 30000;
export const lookForConfig = ({ dir, firstAt, lookedAt }, now) =>
  !dir && (firstAt == null || now - firstAt < FIRST_MS || now - lookedAt >= RETRY_MS);
