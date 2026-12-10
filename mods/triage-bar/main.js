import { View, div, svg, image } from "gpui-kit";
import { Button, h_flex } from "gpui-base";
import { spaces, panes, checking, run, openOverlay, props, theme, window, shared, setShared, layout, settings, nextCommand } from "herdr";
import { SIDEBAR, DEFAULT_SIDEBAR_WIDTH, expanded, findNode, railWidth, sidebarMode, sidebarWidthKey, resizeSidebar, rememberWidth, toggleSidebar, hideSidebar, showSidebar } from "./sidebar.js";
import { flatTabs, step, arrange } from "./order.js";
import { clampText } from "./text.js";

// Triage Bar, derived from Herdr's sheet-tabs. Two parts, chosen by props.part:
//   "top":    the window's own strip: sidebar restore, new tab, Files/Changes and
//             the window buttons. It keeps the drag area under the title bar.
//   "bottom": every space's tabs in one row, ordered by what needs the person
//             (blocked > done > working > idle), each tinted in its status color.

// Same as the agents mod: drops a status glyph, keeps a leading bracket or quote.
const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").replace(/^\[ [!.] \] /, "").trim();
// Every tab chip is the same size; a label wraps to at most two lines.
const CHIP_WIDTH = 200;
const CHIP_HEIGHT = 50;
const TEXT_MAX_HEIGHT = 42;
// About two lines of the chip's text column, in text.js units (wide char = 2).
const TEXT_BUDGET = 40;
// The status mark (working spinner ring) beside the label.
const MARK_SIZE = 18;

const CHIP_GAP = 6;
const SLIDE_MS = 260;

// Sticky places (order.js arrange): kept in shared state so both copies agree.
const MEMO_KEY = "triage-bar.order";
const arranged = () => arrange(flatTabs(spaces()), shared(MEMO_KEY) ?? {});

// The sidebar's space colors (sheet-side): a theme token or #rrggbb, cyan by default.
const spaceColor = (t, color) => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color)
  ? color : t[color ?? "ansi6"] ?? t.ansi6;

// A tab Herdr named (unnamed, or after its program) follows its agent's live
// title, as the agents list does; a name the person gave stays.
function label(tab, lead) {
  const prog = lead?.program?.name;
  const base = tab.named ? tab.name : prog ?? "Terminal";
  if (!lead?.program?.agent) return base;
  const live = clean(lead.title);
  const path = /^[~/]|^[A-Za-z]:\\/.test((lead.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== lead.terminal && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== lead.program.key;
  return (tab.name === prog || !tab.named) && telling ? live : base;
}

function mix(background, foreground, weight) {
  const hex = c => (c ?? "#000000").slice(0, 7);
  const [bg, fg] = [hex(background), hex(foreground)];
  return "#" + [1, 3, 5].map(i => {
    const base = parseInt(bg.slice(i, i + 2), 16);
    const ink = parseInt(fg.slice(i, i + 2), 16);
    return Math.round(base + (ink - base) * weight).toString(16).padStart(2, "0");
  }).join("");
}

function shownPanel(panel, body) {
  return panel && !panel.hidden ? body?.active ?? null : null;
}

function savedPanels() {
  try {
    const panels = JSON.parse(localStorage.getItem("panels") ?? "{}");
    if (panels && typeof panels === "object" && !Array.isArray(panels)) return panels;
  } catch {}
  return {};
}

export default class TriageBar extends View {
  init(_props, cx) {
    this.part = props()?.part === "bottom" ? "bottom" : "top";
    // "triage-bar.next" / ".prev" from keys.json (layout:triage-bar). Either copy may
    // get it; both would pick the same tab from the same state, so it stays one step.
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (c === "next" || c === "prev") this.cycle(c === "next" ? 1 : -1);
      }
    });
  }

  // Next or previous tab in the bottom row's order, across spaces.
  cycle(dir) {
    const tabs = arranged().order;
    const target = step(tabs, tabs.find(t => t.shown)?.id ?? null, dir);
    if (target) this.select(target);
  }

  // ---- top strip: the parts of sheet-tabs that are not tabs ----

  savePanel(space, value) {
    const panels = savedPanels();
    if (checking() || panels[space] === value) return;
    localStorage.setItem("panels", JSON.stringify({ ...panels, [space]: value }));
  }

  showPanel(value, cx) {
    const pending = { want: value };
    this.pending = pending;
    cx.timer.after(1000, cx => {
      if (this.pending !== pending) return;
      this.pending = null;
      cx.notify();
    });
    if (value) {
      run("layout.select", { stack: "panel-body", child: value });
      run("layout.show", { id: "panel" });
    } else {
      run("layout.hide", { id: "panel" });
    }
  }

  choosePanel(space, value, cx) {
    if (space) this.savePanel(space.id, value);
    this.showPanel(value, cx);
  }

  syncSidebar(sidebar) {
    const previous = this.sidebarMode;
    const mode = this.sidebarMode = sidebarMode();
    if (!sidebar) return;
    const width = sidebar.size?.px ?? DEFAULT_SIDEBAR_WIDTH;
    if (mode === "hide" && !expanded(width) && (previous === "rail" || sidebar.hidden)) {
      if (previous === "rail" && !sidebar.hidden) hideSidebar();
      const remembered = shared(sidebarWidthKey());
      resizeSidebar(expanded(remembered) ? remembered : DEFAULT_SIDEBAR_WIDTH);
    } else if (mode === "rail" && previous === "hide" && sidebar.hidden) {
      if (expanded(width)) setShared(sidebarWidthKey(), width);
      resizeSidebar(railWidth());
      showSidebar();
    }
  }

  // Restores the panel a space last had open when the shown space changes.
  syncPanel(space, panel, body, enabled, cx) {
    if (!space || !panel) return;
    const now = shownPanel(panel, body);
    const stored = savedPanels()[space.id];
    if (space.id !== this.space) {
      const switching = this.space !== undefined;
      this.space = space.id;
      this.pending = null;
      const want = enabled.includes(stored) ? stored : null;
      if (switching && want !== now) {
        this.showPanel(want, cx);
        return;
      }
    }
    if (this.pending && this.pending.want !== now) return;
    this.pending = null;
    if (now !== null || typeof stored !== "string" || enabled.includes(stored)) {
      this.savePanel(space.id, now);
    }
  }

  renderTop(cx, t) {
    const space = spaces().find(p => p.active);
    const root = layout(), sidebar = findNode(root, SIDEBAR.id), w = window();
    rememberWidth(root, sidebar);
    this.syncSidebar(sidebar);
    const leftMargin = findNode(root, "sheet-left-margin");
    if (leftMargin && Boolean(leftMargin.hidden) === Boolean(sidebar?.hidden))
      run(sidebar?.hidden ? "layout.show" : "layout.hide", { id: "sheet-left-margin" });
    const enabled = shared("workspace.panels") ?? ["files", "changes"];
    const windows = w?.platform === "windows";
    const panel = findNode(root, "panel"), body = findNode(root, "panel-body");
    this.syncPanel(space, panel, body, enabled, cx);

    const stop = (_e, cx) => cx.stop_propagation();
    const button = (id, icon, text, action, round = false, size = round ? 22 : 28) => div().id(id).size(size).flex_none().flex().items_center().justify_center()
      .rounded(round ? size / 2 : 6).when(round, el => el.bg(t.raised)).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
      .accessibility_label(text).tooltip(text).on_mouse_down("left", stop).on_click(action).child(icon);
    const panelButton = (id, text, icon) => {
      const on = panel && !panel.hidden && body?.active === id;
      return h_flex().id(`panel-${id}`).h(28).px(9).gap(6).flex_none().items_center().rounded(7)
        .accessibility_label(text).text_size(12.5).when(on, el => el.bg(t.selected)).text_color(on ? t.foreground : t.muted)
        .hover(s => s.bg(t.hover)).on_mouse_down("left", stop)
        .on_click((_e, cx) => this.choosePanel(space, on ? null : id, cx)).child(svg(icon).size(14)).child(text);
    };
    const windowIcon = name => svg(`mods/tabs/win-${name}.svg`).size(windows ? 16 : 14);
    const captionSize = windows ? 28 : 22;
    return h_flex().id("triage-top").size_full().min_w(0).pl(11).pr(12).items_center().gap(4)
      .when(Boolean(sidebar?.hidden), el => el.child(Button.new("restore-sidebar").size(28).flex_none().flex().items_center().justify_center().rounded(6)
        .text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).focus(s => s.bg(t.selected))
        .accessibility_label("Show sidebar").tooltip("Show sidebar").on_mouse_down("left", stop)
        .on_click(toggleSidebar).child(svg("mods/workspace-chrome/sidebar.svg").size(15))))
      .child(div().text_size(12.5).text_color(t.muted).truncate().min_w(0).child(space?.name ?? ""))
      .child(button("tab-new", svg("mods/workspace-chrome/plus.svg").size(15), "New tab", () => openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 })))
      .child(div().flex_1())
      .when(enabled.includes("files"), el => el.child(panelButton("files", "Files", "mods/files/file.svg")))
      .when(enabled.includes("changes"), el => el.child(panelButton("changes", "Changes", "mods/changes/changes.svg")))
      .when(w?.buttons, el => el.child(h_flex().ml(16).gap(8).flex_none()
        .child(button("minimize", windowIcon("min"), "Minimize", () => run("window.minimize"), !windows, captionSize))
        .child(button("maximize", windowIcon(w.maximized ? "restore" : "max"), w.maximized ? "Restore" : "Maximize", () => run("window.maximize"), !windows, captionSize))
        .child(button("close-window", windowIcon("close"), "Close window", () => run("window.close"), !windows, captionSize))));
  }

  // ---- bottom row: every tab, most urgent first ----

  select(tab) {
    if (!tab.space.active) run("space.select", { id: tab.space.id });
    run("tab.select", { id: tab.id });
  }

  renderBottom(cx, t) {
    const { order: tabs, memo, changed } = arranged();
    // The bottom copy keeps the sticky places; the top copy only reads them.
    if (changed) setShared(MEMO_KEY, memo);
    const allPanes = panes();
    const spaceColors = shared("space.colors") ?? {};
    const stop = (_e, cx) => cx.stop_propagation();
    // The status mark: the order says "needs you" first, the mark says why.
    const mark = (status) => {
      if (status === "working") return svg("mods/workspace-chrome/spinner.svg").size(MARK_SIZE).flex_none().text_color(t.working).spin(900);
      if (status === "blocked" || status === "done") return div().size(12).rounded(6).flex_none().bg(t[status]);
      if (status === "idle") return div().size(11).rounded(6).flex_none().border_2().border_color(t.idle ?? t.dim);
      return div().size(11).flex_none();
    };
    const chip = (tab, i) => {
      const lead = allPanes.find(p => p.tab === tab.id && p.program?.agent) ?? allPanes.find(p => p.tab === tab.id);
      const name = label(tab, lead);
      // Inside: the status color, so tabs in one state read as one group.
      const status = tab.status ? t[tab.status] : null;
      const fill = status ? mix(t.chrome, status, tab.shown ? 0.38 : 0.2) : (tab.shown ? t.background : t.raised);
      const edge = tab.shown ? mix(t.chrome, t.foreground, 0.6) : (status ? mix(t.chrome, status, 0.36) : t.border);
      // Only the top outline carries the space's color (the sidebar's).
      const sc = spaceColor(t, spaceColors[tab.space.id]);
      const ink = tab.shown ? t.foreground : t.muted;
      return h_flex().id(`triage-tab-${tab.id}`).w(CHIP_WIDTH).h(CHIP_HEIGHT).flex_none().overflow_hidden()
        // Placed by hand so a reorder slides: left changes animate natively.
        .absolute().top(0).left(i * (CHIP_WIDTH + CHIP_GAP)).transition("left", { duration: SLIDE_MS, easing: "ease-in-out" })
        .rounded(7).bg(fill).border_1().border_color(edge).items_center()
        .text_size(12.5).text_color(ink).when(tab.shown, el => el.font_medium())
        .hover(s => s.text_color(t.foreground))
        .tooltip(`${tab.space.name} · ${name}${tab.status ? ` (${tab.status})` : ""}`)
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); if (e.click_count === 2) run("tab.rename", { id: tab.id }); })
        .on_click(() => this.select(tab))
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: tab.id, space: tab.space.id } } }); })
        // Space color as the top outline.
        .child(div().absolute().top(0).left(0).w_full().h(3).bg(sc))
        .child(h_flex().flex_1().min_w(0).h_full().pl(10).pr(9).gap(8).items_center()
          .child(div().w(MARK_SIZE).flex_none().flex().items_center().justify_center().child(mark(tab.status)))
          // Fixed width, at most two lines; one line sits in the vertical middle.
          .child(div().flex_1().min_w(0).max_h(TEXT_MAX_HEIGHT).overflow_hidden().whitespace_normal()
            .child(clampText(name, TEXT_BUDGET))));
    };
    return h_flex().id("triage-bottom").size_full().min_w(0).px(11).items_center()
      .child(h_flex().id("triage-scroll").flex_1().min_w(0).h_full().items_center().overflow_x_scroll()
        .child(div().relative().flex_none().h(CHIP_HEIGHT).w(Math.max(0, tabs.length * (CHIP_WIDTH + CHIP_GAP) - CHIP_GAP))
          .children(tabs.map(chip))))
      .on_mouse_down("left", stop);
  }

  render(cx) {
    const t = theme();
    return this.part === "bottom" ? this.renderBottom(cx, t) : this.renderTop(cx, t);
  }
}
