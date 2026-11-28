// The folder the panel follows: the live folder of the focused terminal or
// agent pane in the active tab (ADR-004).

import { spaces, panes, focused, terminals } from "herdr";

// The focused pane's Claude Code process in a local space: { terminal, pid }, or null.
export function focusedAgent() {
  const space = spaces().find((s) => s.active);
  const f = focused();
  if (!space || space.machine != null || !f?.terminal) return null;
  const pane = f.pane ? panes().find((p) => p.pane === f.pane) : null;
  if (pane && pane.app !== "claude-code") return null;
  const t = terminals().find((x) => x.address === f.terminal);
  if (!pane && t?.agent !== "claude-code" && t?.status?.app !== "claude-code") return null;
  const pid = t?.foreground?.pid;
  return pid ? { terminal: f.terminal, pid } : null;
}

// The Claude Code session's folder for a terminal, while the same process runs there.
function agentCwd(agents, terminal) {
  const a = agents.get(terminal);
  return a?.cwd && terminals().find((t) => t.address === terminal)?.foreground?.pid === a.pid ? a.cwd : null;
}

// `last` maps a tab id to the folder it showed.
// `agents` maps a terminal to its Claude Code session ({ pid, cwd, ... }), whose folder wins over the pane's.
// Returns { space, tab, remote, folder }.
export function follow(last, agents = new Map()) {
  const space = spaces().find((s) => s.active);
  const tab = space?.tabs.find((t) => t.active);
  if (!space || !tab) return { space: null, tab: null, remote: false, folder: null };
  const remote = space.machine != null;
  const ps = panes().filter((p) => p.tab === tab.id);
  const f = focused();
  const here = f?.tab === tab.id ? f : null;
  const pane = here?.pane ? ps.find((p) => p.pane === here.pane) : null;
  let folder = null;
  const own = pane?.terminal ? agentCwd(agents, pane.terminal) || pane.cwd : null;
  const block = here && !here.pane && here.terminal ? agentCwd(agents, here.terminal) || here.cwd : null;
  if (own) folder = own;
  else if (block) folder = block;
  else if (last.get(tab.id)) folder = last.get(tab.id);
  else folder = ps.find((p) => p.terminal && p.cwd)?.cwd ?? null;
  if (folder) last.set(tab.id, folder);
  return { space, tab, remote, folder };
}
