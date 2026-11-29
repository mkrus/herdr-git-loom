// The settings dialog: "Diff view" (Bottom, Float or Split), "Auto-reload" and "Show hidden branches". Each change applies at once.

import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { closeOverlay } from "herdr";
import { settings, saveSettings } from "./store.js";
import { live } from "./float.js";

const VIEWS = [["bottom", "Bottom", "Under the tree"], ["float", "Float", "In a window you can move and resize"], ["split", "Split", "In a pane beside the active terminal"]];
const HINTS = { bottom: "The diff shows under the tree.", float: "The diff shows in a window over the center.", split: "The diff shows in a pane on the right of the active tab." };

export function settingsView(t, view) {
  const o = view.overlay;
  const s = settings();
  const segment = ([id, label, tip], i) => {
    const on = s.diff === id;
    return h_flex().id(`diff-${id}`).flex_1().min_w(0).h_full().px(8).items_center().justify_center().cursor_pointer().text_size(12.5)
      .when(i > 0, (el) => el.border_l_1().border_color(t.border))
      .when(on, (el) => el.bg(t.selected).text_color(t.foreground).font_semibold())
      .when(!on, (el) => el.text_color(t.muted).hover((st) => st.bg(t.hover)))
      .tooltip(tip)
      .on_click((_e, cx) => {
        // Choosing Float or Split shows the diff again, even after the user closed it.
        live.dismissed = false;
        live.splitFails = 0;
        saveSettings({ diff: id });
        cx.notify();
      })
      .child(label);
  };
  const toggle = (key, label, hint) => h_flex().id(`set-${key}`).gap(12).items_center().cursor_pointer()
    .on_click((_e, cx) => {
      saveSettings({ [key]: !s[key] });
      cx.notify();
    })
    .child(v_flex().flex_1().min_w(0).gap(2)
      .child(div().text_size(12.5).child(label))
      .child(div().text_size(11.5).text_color(t.dim).child(hint)))
    .child(div().w(32).h(18).flex_none().rounded(9).p(2).flex().items_center()
      .bg(s[key] ? t.solid : t.input).when(s[key], (el) => el.justify_end())
      .child(div().size(14).rounded(7).bg(s[key] ? t.solid_foreground : t.background)));
  return v_flex().id("loom-settings").track_focus(view.handle).w_full().p(20).gap(16).bg(t.popover).text_color(t.foreground)
    .on_key_down((e, cx) => {
      if (e.keystroke === "escape" || e.keystroke === "enter" || e.keystroke === "q") {
        closeOverlay(o);
        cx.stop_propagation();
      }
    })
    .child(div().text_size(15).font_semibold().child("git loom settings"))
    .child(v_flex().gap(8)
      .child(div().text_size(12).font_medium().text_color(t.muted).child("Diff view"))
      .child(h_flex().h(30).rounded(8).border_1().border_color(t.border).overflow_hidden().children(VIEWS.map(segment)))
      .child(div().text_size(11.5).text_color(t.dim).child(HINTS[s.diff])))
    .child(toggle("auto", "Auto-reload", "Reload the tree when the repo changes."))
    .child(toggle("hidden", "Show hidden branches", "Run git loom status with --all."))
    .child(h_flex().pt(4).justify_end()
      .child(h_flex().id("set-done").h(30).px(12).items_center().rounded(8).border_1().border_color(t.solid).bg(t.solid)
        .text_color(t.solid_foreground).text_size(12.5).font_medium().cursor_pointer().hover((st) => st.opacity(0.88))
        .on_click(() => closeOverlay(o)).child("Done")));
}
