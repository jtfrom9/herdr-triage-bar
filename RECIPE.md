# Triage Bar

Herdr's main window with the tab row moved to a bar along the bottom. The bar
holds the tabs of every space in one row, ordered by who needs the person:
blocked, done, working, idle. Each tab is a same-size card filled with its
status color and topped with its space's color. Tabs move only when an agent
starts on a new prompt or returns a result, and they slide to their new place.
The sidebar keeps only the spaces list.


## What you see

Left to right: the sidebar, then the work column.

- **Sidebar** (268px, folds to a rail): Herdr's `sheet-side` top (46px, search
  and the sidebar button), the **Spaces** list (no agents list), and its footer
  (32px).
- **Top strip** (46px, the window's drag area): the shown space's name in muted
  12.5px text, a `+` new-tab button, a flexible gap, **Files** and **Changes**
  panel buttons (when enabled), and on Windows/Linux the minimize, maximize and
  close buttons. When the sidebar is hidden, a show-sidebar button comes first.
- **Sheet**: Herdr's main sheet unchanged (the active tab's panes, the Files /
  Changes side panel, 8px margins).
- **Bottom bar** (64px): one row of tab cards, 11px side padding, scrolling
  sideways when it overflows. Each card:
  - 200 x 50px, 6px apart, 7px corners, 1px border.
  - Fill: the theme's status color (`working`, `blocked`, `done`, `idle`) mixed
    20% into the theme's `chrome` (38% for the shown tab). No agent: `raised`
    (`background` when shown).
  - Border: the status color mixed 36% into `chrome`; the shown tab's border is
    `foreground` mixed 60% into `chrome`.
  - A 3px line across the top edge in the space's color: the sidebar's
    `space.colors` entry for that space (a theme token such as `ansi6`, or
    `#rrggbb`), cyan (`ansi6`) when unset.
  - An 18px mark column: working is Herdr's spinner ring (18px, `working`
    color, one turn per 900ms); blocked and done a 12px dot in their color; idle
    an 11px ring with a 2px `idle` border; nothing for no agent.
  - The title in 12.5px (medium weight when shown): the tab's name, or for an
    unnamed tab the agent's live title (same rule as Herdr's tab row). It wraps
    to at most two lines and is cut with "…" to fit; a one-line title is
    vertically centered.

## How it behaves

- **Order.** Ranks: blocked 0, done 1, working 2, idle 3, no agent 4. The bar
  remembers its order as a list of tab ids with the rank each tab was placed by.
  - A tab first seen goes to the end of its rank's group.
  - A tab whose status changes **to** working (a new prompt), blocked or done (a
    result) is taken out and put at the end of the new rank's group.
  - Any other change (going idle, done -> idle when seen) leaves it in place,
    keeping its old rank. So within a group the earliest change is leftmost.
  - The first arrangement (empty memory) is status rank, then space order, then
    tab order.
- **Settled tabs** are left out unless blocked or done.
- **Statuses.** blocked = the agent asks you; done = finished while you were not
  looking (Herdr turns it idle once you look); working; idle.
- **Click** a card: switches to its space if needed (`space.select`), then
  `tab.select`. **Double-click**: `tab.rename`. **Right-click**: Herdr's tab
  menu (`menu` mod, `tab: "tab"`). Hover brightens the text and shows a tooltip
  `space · title (status)`.
- **Slide.** Cards are placed absolutely at `index * 206px` with a 260ms
  ease-in-out transition on `left`, so a reorder slides.
- **Keys.** In this layout, `ctrl-tab`, `ctrl-pagedown` and `alt-]` go to the
  next card in the bar's order; `ctrl-shift-tab`, `ctrl-pageup` and `alt-[` to
  the previous one. They wrap around and cross spaces.

## Built from

- `layouts/triage-bar.json`: a clone of Herdr's `main` layout (no `theme`, so
  the person's settings decide the look), with title `Triage Bar`.
  - `sidebar` column: `sidebar-top` (`sheet-side`, `part: "top"`),
    `sidebar-lists` with only `spaces` (`sheet-side`, `part: "spaces"`),
    `sidebar-footer` (`sheet-side`, `part: "foot"`).
  - `work` column: `triage-top` (46px, `window_drag`, mod `triage-bar`,
    `part: "top"`), `work-body` (unchanged from `main`), `triage-bottom` (64px,
    mod `triage-bar`, `part: "bottom"`). The `tabs` and `work-bottom` blocks of
    `main` are gone.
- `mods/triage-bar/` (`mod.json`: `place: "none"`):
  - `main.js`: one view, two parts by `props.part`. The top part is Herdr's
    `sheet-tabs` minus its tabs: sidebar sync, the left margin when the sidebar
    hides, per-space Files/Changes panel memory (`localStorage` "panels"),
    `new-menu` popup, `window.minimize|maximize|close`. The bottom part draws
    the cards. Both parts listen with `nextCommand()` for `next` / `prev`.
  - `order.js`: `flatTabs(spaces)` (all tabs, tagged with their space and
    whether shown), `arrange(tabs, memo)` (the remembered order, returns
    `{ order, memo, changed }`), `step(tabs, id, dir)` (next/previous, wrapping).
  - `text.js`: `clampText(text, budget)` cuts to a width budget where a wide
    (CJK, emoji) character counts 2; the cards use a budget of 40.
  - `sidebar.js`: Herdr's `sheet-tabs/sidebar.js`, unchanged.
- Shipped mods used: `sheet-side`, `sheet-pane`, `files`, `changes`, `menu`,
  `new-menu`, and icons from `workspace-chrome`, `files`, `changes`, `tabs`.
- `herdr` functions: `spaces`, `panes`, `theme`, `layout`, `window`, `props`,
  `shared` / `setShared` (`triage-bar.order`, `space.colors`,
  `workspace.panels`), `run`, `openOverlay`, `nextCommand`, `checking`.
- `keys.json`: a `layout:triage-bar` section mapping the six keys to
  `triage-bar.next` / `triage-bar.prev`.
- No programs run, no files read, no network.

## Watch out

- Create `mods/triage-bar/mod.json` (with `place: "none"`) **before** the rest
  of the folder: Herdr docks a new mod folder without one into the shown layout.
- Only the bottom part writes `triage-bar.order` (and only when it changed);
  writing on every render would loop, since `setShared` re-renders every mod.
- Either part may receive a key command; both compute the same target from the
  same state, so the step happens once.
- gpui has no line clamp: the title is cut in JS by an estimated width, so a
  title of mostly narrow letters may leave room at the end of line two.
- `whitespace_normal()` is needed on the title or it will not wrap.
- An older saved order in another shape is ignored and rebuilt.
- More tabs than fit scroll sideways; there is no overflow menu.

## Done when

- The sidebar shows Spaces only; the bottom bar shows the tabs of every space.
- With tabs in several states, the bar reads blocked, done, working, idle, no
  agent from the left.
- Sending a prompt to an idle tab moves it to the end of the working group with
  a slide; when it finishes unseen it moves to the end of the done group.
- Looking at a done tab (it turns idle) does not move it.
- Each card is 200px wide; a long title shows two lines ending in "…"; a short
  one is centered vertically.
- `ctrl-tab` steps through the cards left to right across spaces and wraps.
- `node --test test/order.test.mjs test/text.test.mjs` in `mods/triage-bar`
  passes.
