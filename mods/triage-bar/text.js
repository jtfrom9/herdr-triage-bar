// Text fitting for the fixed-width tab chips. gpui has no line clamp, so the
// label is cut to a width budget in "units": a narrow character is 1, a wide
// (CJK, full-width, emoji) one is 2. Pure: node can test it.

const WIDE = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦\u{1f300}-\u{1faff}\u{20000}-\u{3fffd}]/u;

export const width = ch => (WIDE.test(ch) ? 2 : 1);
export const units = s => [...(s ?? "")].reduce((n, ch) => n + width(ch), 0);

// `text` cut to at most `budget` units, ending in "…" when it was cut.
export function clampText(text, budget) {
  const s = text ?? "";
  if (units(s) <= budget) return s;
  let out = "", used = 0;
  for (const ch of s) {
    if (used + width(ch) > budget - 1) break;
    out += ch;
    used += width(ch);
  }
  return out + "…";
}
