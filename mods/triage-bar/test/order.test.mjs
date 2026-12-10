import { test } from "node:test";
import assert from "node:assert/strict";
import { flatTabs, RANK } from "../order.js";

const tab = (id, status, extra = {}) => ({ id, status, index: 1, settled: false, active: false, ...extra });
const space = (id, index, tabs, active = false) => ({ id, index, name: id, active, tabs });

test("flattens tabs of every space and tags each with its space", () => {
  const out = flatTabs([space("a", 1, [tab("a1", null)]), space("b", 2, [tab("b1", null)])]);
  assert.deepEqual(out.map(t => [t.id, t.space.id]), [["a1", "a"], ["b1", "b"]]);
});

test("orders blocked > done > working > idle > no agent, left to right", () => {
  const out = flatTabs([space("a", 1, [
    tab("idle", "idle"), tab("none", null), tab("working", "working"), tab("done", "done"), tab("blocked", "blocked"),
  ])]);
  assert.deepEqual(out.map(t => t.id), ["blocked", "done", "working", "idle", "none"]);
});

test("keeps space order, then tab order, within the same status", () => {
  const out = flatTabs([
    space("b", 2, [tab("b2", "working", { index: 2 }), tab("b1", "working", { index: 1 })]),
    space("a", 1, [tab("a1", "working")]),
  ]);
  assert.deepEqual(out.map(t => t.id), ["a1", "b1", "b2"]);
});

test("hides settled tabs unless they need the person", () => {
  const out = flatTabs([space("a", 1, [
    tab("quiet", "idle", { settled: true }), tab("ask", "blocked", { settled: true }), tab("fin", "done", { settled: true }),
  ])]);
  assert.deepEqual(out.map(t => t.id), ["ask", "fin"]);
});

test("marks the shown tab: the active tab of the active space", () => {
  const out = flatTabs([
    space("a", 1, [tab("a1", null, { active: true })]),
    space("b", 2, [tab("b1", null, { active: true })], true),
  ]);
  assert.deepEqual(out.map(t => [t.id, t.shown]), [["a1", false], ["b1", true]]);
});

test("ranks needing-the-person first", () => {
  assert.ok(RANK.blocked < RANK.done && RANK.done < RANK.working && RANK.working < RANK.idle);
});

import { step } from "../order.js";

const list = ["a", "b", "c"].map(id => ({ id }));

test("step moves to the next tab in triage order and wraps", () => {
  assert.equal(step(list, "a", 1).id, "b");
  assert.equal(step(list, "c", 1).id, "a");
});

test("step moves to the previous tab and wraps", () => {
  assert.equal(step(list, "b", -1).id, "a");
  assert.equal(step(list, "a", -1).id, "c");
});

test("step starts at the first tab when the shown one is not listed", () => {
  assert.equal(step(list, "zz", 1).id, "a");
  assert.equal(step(list, null, -1).id, "c");
});

test("step on an empty list gives nothing", () => {
  assert.equal(step([], "a", 1), null);
});

import { arrange } from "../order.js";

// One space, tabs given in tab order with their statuses.
const flat = statuses => flatTabs([space("s", 1, Object.entries(statuses).map(([id, status], i) => tab(id, status, { index: i + 1 })))]);
const ids = r => r.order.map(t => t.id);

test("arrange starts in triage order", () => {
  const r = arrange(flat({ a: "idle", b: "working", c: "blocked" }), {});
  assert.deepEqual(ids(r), ["c", "b", "a"]);
});

test("going idle does not move a tab", () => {
  const first = arrange(flat({ a: "working", b: "working", c: "idle" }), {});
  assert.deepEqual(ids(first), ["a", "b", "c"]);
  const next = arrange(flat({ a: "idle", b: "working", c: "idle" }), first.memo);
  assert.deepEqual(ids(next), ["a", "b", "c"]);
});

test("a new instruction (working) moves a tab", () => {
  const first = arrange(flat({ a: "working", b: "idle", c: "idle" }), {});
  const next = arrange(flat({ a: "working", b: "idle", c: "working" }), first.memo);
  assert.deepEqual(ids(next), ["a", "c", "b"]);
});

test("a result from the agent (done or blocked) moves a tab", () => {
  const first = arrange(flat({ a: "working", b: "working" }), {});
  const done = arrange(flat({ a: "working", b: "done" }), first.memo);
  assert.deepEqual(ids(done), ["b", "a"]);
  const blocked = arrange(flat({ a: "blocked", b: "done" }), done.memo);
  assert.deepEqual(ids(blocked), ["a", "b"]);
});

test("seeing a done tab (done -> idle) keeps it in place", () => {
  const first = arrange(flat({ a: "working", b: "done" }), {});
  const seen = arrange(flat({ a: "working", b: "idle" }), first.memo);
  assert.deepEqual(ids(seen), ["b", "a"]);
});

test("arrange forgets closed tabs and reports whether the memo changed", () => {
  const first = arrange(flat({ a: "idle", b: "idle" }), {});
  assert.equal(first.changed, true);
  const same = arrange(flat({ a: "idle", b: "idle" }), first.memo);
  assert.equal(same.changed, false);
  const closed = arrange(flat({ a: "idle" }), first.memo);
  assert.deepEqual(closed.memo.list, ["a"]);
  assert.deepEqual(Object.keys(closed.memo.tabs), ["a"]);
  assert.equal(closed.changed, true);
});

// Two spaces: x in space 1, y in space 2.
const two = (x, y) => flatTabs([space("s1", 1, [tab("x", x)]), space("s2", 2, [tab("y", y)])]);

test("a tab that moves goes to the end of its group, not by space order", () => {
  const first = arrange(two("idle", "idle"), {});
  const y = arrange(two("idle", "working"), first.memo);
  const x = arrange(two("working", "working"), y.memo);
  assert.deepEqual(ids(x), ["y", "x"]);
});

test("going idle keeps the remembered order even against space order", () => {
  const first = arrange(two("idle", "idle"), {});
  const y = arrange(two("idle", "working"), first.memo);
  const x = arrange(two("working", "working"), y.memo);
  const quiet = arrange(two("idle", "idle"), x.memo);
  assert.deepEqual(ids(quiet), ["y", "x"]);
});

test("a result moves a tab to the end of the done group", () => {
  const first = arrange(flat({ a: "working", b: "working", c: "working" }), {});
  const c = arrange(flat({ a: "working", b: "working", c: "done" }), first.memo);
  const a = arrange(flat({ a: "done", b: "working", c: "done" }), c.memo);
  assert.deepEqual(ids(a), ["c", "a", "b"]);
});

test("a memo in an older shape is ignored", () => {
  const r = arrange(flat({ a: "idle", b: "working" }), { a: { status: "idle", rank: 3 } });
  assert.deepEqual(ids(r), ["b", "a"]);
});
