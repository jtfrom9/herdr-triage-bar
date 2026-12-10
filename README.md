# Triage Bar

A [Herdr](https://herdr.dev) layout with every tab in one bottom bar, sorted by
who needs you: blocked, done, working, idle. Tabs move only on a new prompt or a
result, and slide into place.


For the Herdr desktop app (not the Herdr TUI). Built and used on Windows; it
uses only Herdr's own API, so macOS and Linux should work but are untested.

## What it does

- **One bar for every space.** The tabs of all your spaces sit in one row at the
  bottom of the window. Click a tab in another space and Herdr switches to it.
- **Who needs you, first.** Left to right: blocked (an agent asks you something),
  done (a result you haven't seen), working, idle, then tabs without an agent.
- **Calm order.** A tab moves only when its agent starts working on a new prompt
  or comes back with a result (blocked or done). Going idle, or looking at a done
  tab, leaves it where it is. Within a group, the tab whose state changed first
  is on the left.
- **Slides.** When a tab moves, it slides to its new place.
- **Status inside, space on top.** Each tab is filled with its status color and
  carries its space's color (the sidebar's) as a line along its top edge. A
  spinning ring marks working; a dot marks blocked and done; a ring marks idle.
- **Same size, two lines.** Every tab is the same width; a long title wraps to
  two lines and ends with "…". A one-line title sits in the middle.
- **Keys follow the bar.** `ctrl-tab` / `ctrl-shift-tab`, `ctrl-pagedown` /
  `ctrl-pageup` and `alt-]` / `alt-[` step through the tabs in the bar's order,
  across spaces (with this layout's `keys.json`).
- **Spaces-only sidebar.** The sidebar keeps the spaces list; the top strip keeps
  the new-tab button, Files and Changes, and the window buttons.

The look (theme, fonts) is your own: like Herdr's main layout, it sets none.

## Install

Tell the agent in your Herdr window:
**`add the layout at github.com/jtfrom9/herdr-triage-bar`** (it follows
[RECIPE.md](RECIPE.md)).

Or by hand, from a clone:

1. Copy `layouts/triage-bar.json` into `~/.config/herdr-app/layouts/`.
2. Copy `mods/triage-bar/` into `~/.config/herdr-app/mods/`.
3. Merge `keys.json` into `~/.config/herdr-app/keys.json` (it adds the
   `layout:triage-bar` section only).
4. `herdr-app check ~/.config/herdr-app/mods/triage-bar`, then
   `herdr-app do layout.switch '{"name":"triage-bar"}'`.

`ctrl-shift-l` switches back to your other layouts. Deleting the two copied
items and the `layout:triage-bar` keys removes it.

It runs no programs, reads no files and makes no network requests. It keeps
the bar's order in Herdr's shared state under `triage-bar.order`.

## Development

```sh
cd mods/triage-bar
node --test test/order.test.mjs test/text.test.mjs
```

`order.js` (the order and the key steps) and `text.js` (fitting a title into
two lines) are plain modules with tests. `main.js` draws the two strips.

## License

MIT ([LICENSE](LICENSE)). Parts are adapted from Herdr's shipped `sheet-tabs`
mod and `main` layout under the Apache License 2.0; see [NOTICE](NOTICE) and
[LICENSE-APACHE](LICENSE-APACHE).
