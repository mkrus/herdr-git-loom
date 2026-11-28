// The graph rail beside the tree rows, as git-loom draws its status graph (spec 001):
// lane 0 is the integration line, and lane 1 holds a branch group (RECIPE.md "Graph rail").
// The panel has no connector rows, so a group's close (├╯) is drawn on its last row.

// For each row on screen: { up0, down0, dot0, out0, up1, down1, dot1, out1, join } where
// up/down are the halves of a lane's line, dot a commit, out a line from the lane to the row's text,
// and join a line between the two lanes at the row's middle.
export function rails(vis) {
  const top = vis.findIndex((r) => r.type === "header");
  const end = vis.findIndex((r) => r.type === "upstream");
  const last = end >= 0 ? end : vis.reduce((at, r, i) => (r.type === "context" ? at : i), -1);
  const start = top >= 0 ? top : 0;
  return vis.map((r, i) => {
    const on0 = i >= start && i <= last;
    const rail = {
      up0: on0 && i > start, down0: on0 && i < last, dot0: false, out0: false,
      up1: false, down1: false, dot1: false, out1: false, join: false,
    };
    if (r.type === "header") rail.out0 = true;
    if (r.type === "upstream" || (r.type === "commit" && r.group == null)) rail.dot0 = on0;
    if (r.group == null) return rail;
    const prev = vis[i - 1], next = vis[i + 1];
    const first = prev?.group !== r.group;
    const lastOfGroup = next?.group !== r.group;
    // The group above runs its lane into this one when it is stacked on it.
    const fromAbove = first && prev?.group != null && prev.stacked;
    rail.up1 = !first || fromAbove;
    rail.down1 = !lastOfGroup || r.stacked;
    rail.dot1 = r.type === "commit";
    rail.out1 = r.type === "branch";
    // A lane opens as a corner (╭─) on its own; it meets the integration line only where it closes (├╯).
    rail.join = lastOfGroup && !r.stacked;
    return rail;
  });
}
