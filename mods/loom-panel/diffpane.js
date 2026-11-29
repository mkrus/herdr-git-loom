// The drawn diff: colored whole lines in a virtual list, with sideways scroll.
// The panel (Bottom mode) and the float window both draw it.

import { div } from "gpui-kit";
import { Scrollbar, v_virtual_list } from "gpui-base";
import { settings as appSettings } from "herdr";

export const DIFF_SIZE = 12;
export const DIFF_ROW = Math.ceil(DIFF_SIZE * 1.8);
const DIFF_CHAR = DIFF_SIZE * 0.64;

// `d` is { key, lines, longest }, or null while it loads. `scroll` is the list's scroll handle.
export function diffPane(t, d, scroll, idle) {
  if (!d) return div().flex_1().px(10).pt(6).text_size(12).text_color(t.dim).child(idle);
  const color = { add: t.ansi2, del: t.ansi1, hunk: t.ansi6, head: t.muted, note: t.dim, ctx: t.foreground, meta: t.foreground,
    commit: t.ansi3, field: t.dim, subject: t.foreground, body: t.muted };
  // A 2px line on top of the row that starts the next file.
  const line = (l) => div().relative().w_full().h(DIFF_ROW).flex_none().flex().items_center().px(10).whitespace_nowrap().text_color(color[l.kind])
    .when(l.kind === "add", (el) => el.bg(`${t.ansi2}18`)).when(l.kind === "del", (el) => el.bg(`${t.ansi1}18`))
    .when(l.band, (el) => el.bg(`${t.raised}99`))
    .when(l.kind === "head" || l.kind === "commit" || l.kind === "subject", (el) => el.font_semibold())
    .when(l.sep, (el) => el.child(div().absolute().left(0).right(0).top(0).h(2).bg(t.border)))
    .child(l.text);
  const width = Math.max(300, d.longest * DIFF_CHAR + 24);
  return div().id("loom-diff-pane").flex_1().min_h(0).size_full().relative().font_family(appSettings().font_family ?? "JetBrains Mono").text_size(DIFF_SIZE)
    .child(div().id(`loom-diff-x-${d.key}`).size_full().overflow_x_scrollbar()
      .child(div().w_full().min_w(width).h_full()
        .child(v_virtual_list("loom-diff", d.lines.length, DIFF_ROW, (i) => String(i), (range) => d.lines.slice(range.start, range.end).map(line))
          .track_scroll(scroll).size_full())))
    .child(Scrollbar.vertical("loom-diff").viewport_from_layout().absolute().inset_0());
}
