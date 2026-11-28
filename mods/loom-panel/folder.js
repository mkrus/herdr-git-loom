// The folder the panel follows: the live folder of the focused terminal or
// agent pane in the active tab (ADR-004).

import { spaces, panes, focused } from "herdr";

// `last` maps a tab id to the folder it showed. Returns { space, tab, remote, folder }.
export function follow(last) {
  const space = spaces().find((s) => s.active);
  const tab = space?.tabs.find((t) => t.active);
  if (!space || !tab) return { space: null, tab: null, remote: false, folder: null };
  const remote = space.machine != null;
  const ps = panes().filter((p) => p.tab === tab.id);
  const f = focused();
  const here = f?.tab === tab.id ? f : null;
  const pane = here?.pane ? ps.find((p) => p.pane === here.pane) : null;
  let folder = null;
  if (pane?.terminal && pane.cwd) folder = pane.cwd;
  else if (here && !here.pane && here.terminal && here.cwd) folder = here.cwd;
  else if (last.get(tab.id)) folder = last.get(tab.id);
  else folder = ps.find((p) => p.terminal && p.cwd)?.cwd ?? null;
  if (folder) last.set(tab.id, folder);
  return { space, tab, remote, folder };
}
