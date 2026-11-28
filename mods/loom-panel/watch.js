// Auto-reload: folder watches, a 2 s throttle, the ignore check and a 10 s fallback.
// Its git calls have --no-optional-locks, so the panel's own reads cause no watch event.

import { exec, watchFolder } from "herdr";
import { git } from "./loom.js";

export const WINDOW_MS = 2000;
export const TICK_MS = 10000;
export const SLOW_AFTER_MS = 30000;
export const SLOW_TICK_MS = 60000;
// A timer tick can land a little early, so a compare is due a little before its pace.
export const TICK_MARGIN_MS = 1000;
const CHUNK = 200;
const MAX_PENDING = 5000;
const MAX_EMPTY = 3;

const bare = (p) => (p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p);
export const within = (dir, p) => p === dir || p.startsWith(`${dir}/`);

// The folders to watch: the top folder, and the git dir and common dir when they lie outside it.
// A folder inside another watched folder adds nothing, since a watch is recursive.
export function watchedFolders({ top, gitDir, commonDir }) {
  const outside = [...new Set([gitDir, commonDir].filter((d) => d && !within(top, d)))];
  return [top, ...outside.filter((d) => !outside.some((e) => e !== d && within(e, d)))];
}

// "reload" for a batch that needs no ignore check, else "check".
// A path in a git dir, a watched root, or an empty batch reloads at once.
export function classify(paths, { roots, gitDirs }) {
  if (paths.length === 0) return "reload";
  const hot = (p) => roots.includes(p) || gitDirs.some((d) => within(d, p));
  return paths.some(hot) ? "reload" : "check";
}

// Whether a check-ignore answer calls for a reload of the batch `paths`.
// Exit 0 with every path ignored is the only answer that does not.
// A path is ignored when its source is not empty and its pattern does not start with "!".
export function reloadVerdict(code, stdout, paths) {
  if (code !== 0) return true;
  const f = stdout.split("\0");
  const ignored = new Set();
  for (let i = 0; i + 3 < f.length; i += 4) {
    if (f[i] !== "" && !f[i + 2].startsWith("!")) ignored.add(f[i + 3]);
  }
  return paths.some((p) => !ignored.has(p));
}

// Leading and trailing throttle: the first event fires at once,
// and events inside the next window cause one more fire when it ends.
export class Throttle {
  constructor({ ms = WINDOW_MS, now, after, fire }) {
    Object.assign(this, { ms, now, after, fire, last: null, pending: false, timer: false });
  }

  event() {
    const t = this.now();
    if (this.last === null || t - this.last >= this.ms) {
      this.last = t;
      this.pending = false;
      this.fire();
      return;
    }
    this.pending = true;
    if (this.timer) return;
    this.timer = true;
    this.after(this.last + this.ms - t, () => {
      this.timer = false;
      if (!this.pending) return;
      this.pending = false;
      this.last = this.now();
      this.fire();
    });
  }
}

// Whether the fallback timer compares now.
// Herdr gives no "shown" signal, so a panel that has not drawn for 30 s checks every 60 s.
export function tickDue({ now, drawnAt, checkedAt }) {
  const every = now - drawnAt > SLOW_AFTER_MS ? SLOW_TICK_MS : TICK_MS;
  return now - checkedAt >= every - TICK_MARGIN_MS;
}

// A load that gave no answer about the repo: the next event or timer retries it.
export const loadFailed = (res) => res?.kind === "empty" && ["unreadable", "error", "not-installed"].includes(res.id);

// What the timer compares: HEAD, the refs and the status, with their exit codes.
export async function snapshot(folder) {
  const run = async (args) => {
    try {
      const r = await git(folder, args);
      return `${r.code}\n${r.stdout}`;
    } catch {
      return "none";
    }
  };
  const parts = await Promise.all([run(["rev-parse", "HEAD"]), run(["for-each-ref"]), run(["status", "--porcelain=v2"])]);
  return parts.join("\0");
}

// What a timer tick makes of the window: hidden remembers a hidden window,
// and the first tick that sees it visible again compares at once, with no render needed.
export const seeWindow = (hidden, visible) => ({ hidden: !visible, catchUp: hidden && visible });

// Takes the snapshot, then runs the load, so a change in between shows in the next compare.
export async function loadSeen(w, run) {
  const seen = w.folder && !w.remote ? await snapshot(w.folder) : null;
  return { seen, res: await run() };
}

// The timer reloads when the last good load was for another folder or saw other state.
export const isStale = (rec, folder, snap) => !rec || rec.folder !== folder || rec.snap !== snap;
export async function changed(rec, folder) {
  return isStale(rec, folder, await snapshot(folder));
}

async function repoDirs(folder) {
  const r = await git(folder, ["rev-parse", "--path-format=absolute", "--show-toplevel", "--absolute-git-dir", "--git-common-dir"]);
  const l = r.stdout.split("\n").filter(Boolean).map(bare);
  return r.code === 0 && l.length === 3 ? { top: l[0], gitDir: l[1], commonDir: l[2] } : null;
}

// exec has no stdin, so sh feeds the paths to --stdin as NUL-separated names.
export const CHECK = 'printf "%s\\0" "$@" | git --no-optional-locks check-ignore -z --stdin -v -n';

// True when some path of the batch is not ignored. Git failing counts as not ignored.
async function anyTracked(top, paths) {
  for (let i = 0; i < paths.length; i += CHUNK) {
    const chunk = paths.slice(i, i + CHUNK);
    try {
      const r = await exec("sh", ["-c", CHECK, "sh", ...chunk], { cwd: top });
      if (reloadVerdict(r.code, r.stdout, chunk)) return true;
    } catch {
      return true;
    }
  }
  return false;
}

// Watches the folders of one repo and calls `reload` for a change that shows.
// `enabled()` says whether an event may reload now (auto-reload on, window visible).
export class Watcher {
  constructor({ cx, reload, enabled }) {
    this.cx = cx;
    this.reload = reload;
    this.enabled = enabled;
    this.watches = new Map(); // folder -> { stopped, handle }
    this.dirs = null;
    this.gen = 0;
    this.paths = new Set(); // paths of events in this window that need the ignore check
    this.force = false; // an event that reloads without the check
    this.throttle = new Throttle({ now: () => Date.now(), after: (ms, f) => cx.timer.after(ms, f), fire: () => this.flush() });
  }

  // Watches the repo of `folder`, or nothing for null.
  async sync(folder) {
    const gen = ++this.gen;
    let dirs = null;
    try {
      dirs = folder ? await repoDirs(folder) : null;
    } catch {}
    if (gen !== this.gen) return;
    const want = dirs ? watchedFolders(dirs) : [];
    this.dirs = dirs && { ...dirs, roots: want, gitDirs: [dirs.gitDir, dirs.commonDir] };
    for (const [f, w] of this.watches) {
      if (want.includes(f)) continue;
      w.stopped = true;
      w.handle?.cancel();
      this.watches.delete(f);
    }
    for (const f of want) {
      if (this.watches.has(f)) continue;
      const w = { stopped: false, handle: null };
      this.watches.set(f, w);
      this.cx.spawn(() => this.run(f, w));
    }
  }

  // True when a folder that should be watched has no live watch.
  missing() {
    return this.dirs !== null && watchedFolders(this.dirs).some((f) => !this.watches.has(f));
  }

  stop() {
    this.gen++;
    this.dirs = null;
    for (const w of this.watches.values()) {
      w.stopped = true;
      w.handle?.cancel();
    }
    this.watches.clear();
  }

  // One watch's loop. It ends when stopped, or when the system rejects the watch; the timer covers that.
  async run(folder, w) {
    for (let empty = 0; !w.stopped; ) {
      let paths;
      try {
        w.handle = watchFolder(folder);
        paths = await w.handle;
      } catch (err) {
        console.log(`loom-panel: watch of ${folder} ended: ${err}`);
        break;
      }
      if (w.stopped) break;
      // An empty batch is a reclaimed watch: restart it and reload, but give up if it repeats.
      if (paths.length === 0 && ++empty > MAX_EMPTY) break;
      if (paths.length > 0) empty = 0;
      this.event(paths.map(bare));
    }
    if (this.watches.get(folder) === w) this.watches.delete(folder);
  }

  event(paths) {
    if (!this.dirs || !this.enabled()) return;
    if (classify(paths, this.dirs) === "reload") this.force = true;
    else {
      for (const p of paths) {
        if (this.paths.size >= MAX_PENDING) {
          this.force = true;
          break;
        }
        this.paths.add(p);
      }
    }
    this.throttle.event();
  }

  async flush() {
    const { force, dirs } = this;
    const paths = [...this.paths];
    this.force = false;
    this.paths.clear();
    if (!dirs || !this.enabled()) return;
    if (force || (await anyTracked(dirs.top, paths))) this.reload();
  }
}
