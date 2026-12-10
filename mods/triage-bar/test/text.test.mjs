import { test } from "node:test";
import assert from "node:assert/strict";
import { clampText, units } from "../text.js";

test("units counts wide (CJK) characters as two", () => {
  assert.equal(units("ab"), 2);
  assert.equal(units("日本"), 4);
  assert.equal(units("a日"), 3);
});

test("clampText keeps text that fits", () => {
  assert.equal(clampText("short", 10), "short");
  assert.equal(clampText("日本語", 6), "日本語");
});

test("clampText cuts to the budget and ends with an ellipsis", () => {
  const out = clampText("abcdefghij", 6);
  assert.equal(out, "abcde…");
  assert.ok(units(out) <= 6);
});

test("clampText never splits a wide character over the budget", () => {
  const out = clampText("日本語テキスト", 7);
  assert.equal(out, "日本語…");
  assert.ok(units(out) <= 7);
});

test("clampText handles empty and missing text", () => {
  assert.equal(clampText("", 5), "");
  assert.equal(clampText(null, 5), "");
});
