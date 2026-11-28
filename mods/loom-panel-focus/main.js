// Brings the git loom panel to the front and gives it the keyboard.
// Herdr sends loom-panel.focus to shown copies only, so a key opens this mod
// instead ("mod.open:loom-panel-focus"). It draws nothing and closes itself.

import { View, div } from "gpui-kit";
import { checking, closeOverlay, layout, notify, props, run } from "herdr";
import { reveal } from "./reveal.js";

const PANEL = "loom-panel";

export default class LoomPanelFocus extends View {
  init(_props, cx) {
    if (checking()) return;
    const overlay = props()?.overlay;
    cx.spawn(async (cx) => {
      try {
        const steps = reveal(layout(), PANEL);
        if (!steps) return notify({ title: "git loom", body: "This layout has no git loom panel. See the git loom README.", level: "warning" });
        for (const [command, args] of steps) run(command, args);
        // The panel hears commands once it is drawn.
        if (steps.length) await cx.sleep(150);
        run(`${PANEL}.focus`);
      } catch (err) {
        notify({ title: "git loom", body: String(err?.message ?? err), level: "error" });
      } finally {
        if (overlay) closeOverlay(overlay);
      }
    });
  }

  render() {
    return div();
  }
}
