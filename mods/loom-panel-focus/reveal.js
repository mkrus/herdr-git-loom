// The commands that bring the block showing `mod` to the front. No host import.

function pathTo(node, mod, trail = []) {
  if (!node) return null;
  const here = [...trail, node];
  if (node.content?.mod === mod) return here;
  for (const child of node.children ?? []) {
    const found = pathTo(child, mod, here);
    if (found) return found;
  }
  return null;
}

// [[command, args], ...], empty when the block shows already; null when the layout has no such block.
export function reveal(root, mod) {
  const path = pathTo(root, mod);
  if (!path) return null;
  const steps = [];
  path.forEach((node, i) => {
    if (node.hidden) steps.push(["layout.show", { id: node.id }]);
    const child = path[i + 1];
    if (node.type === "stack" && child && node.active !== child.id) steps.push(["layout.select", { stack: node.id, child: child.id }]);
  });
  return steps;
}
