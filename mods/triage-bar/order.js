// Every space's tabs in one flat list, ordered by what needs the person most:
// blocked (needs you) > done > working > idle > no agent. Within a status, space
// order then tab order. Pure: no host imports, so node can test it.

export const RANK = { blocked: 0, done: 1, working: 2, idle: 3 };
const NO_AGENT = 4;

export const rank = status => RANK[status] ?? NO_AGENT;

export function flatTabs(spaces) {
  const all = [];
  for (const space of spaces ?? []) {
    for (const tab of space.tabs ?? []) {
      // A settled tab stays put away unless an agent in it needs the person.
      if (tab.settled && tab.status !== "blocked" && tab.status !== "done") continue;
      all.push({ ...tab, space, shown: Boolean(space.active && tab.active) });
    }
  }
  return all.sort((a, b) =>
    rank(a.status) - rank(b.status) || a.space.index - b.space.index || a.index - b.index);
}

// Statuses that move a tab: a new instruction (working) or a result from the
// agent (blocked, done). Going idle, or no agent, leaves it where it is.
const MOVES = new Set(["working", "blocked", "done"]);

// The row's order, remembered. `memo` is { list, tabs }: `list` the tab ids left
// to right, `tabs` id -> { status, rank } (status last seen, rank it is placed by).
// A tab moves only when it first appears or its status changes to one in MOVES:
// it then goes to the end of its rank's group, so within a group the tab whose
// state changed first is leftmost. Otherwise it keeps its place (going idle too).
// `tabs` comes from flatTabs (triage order), which places a first arrangement.
// Returns { order, memo, changed } (changed: the memo differs from the given one).
export function arrange(tabs, memo) {
  const valid = memo && Array.isArray(memo.list) && memo.tabs && typeof memo.tabs === "object";
  const prevList = valid ? memo.list : [];
  const prevTabs = valid ? memo.tabs : {};
  const byId = new Map(tabs.map(t => [t.id, t]));
  const info = {};
  const list = prevList.filter(id => byId.has(id) && prevTabs[id]);
  for (const id of list) info[id] = prevTabs[id];

  const insert = (id, place) => {
    const at = list.findIndex(other => info[other].rank > place);
    list.splice(at < 0 ? list.length : at, 0, id);
  };
  for (const tab of tabs) {
    const status = tab.status ?? null;
    const was = info[tab.id];
    if (!was) {
      info[tab.id] = { status, rank: rank(status) };
      insert(tab.id, rank(status));
    } else if (was.status !== status && MOVES.has(status)) {
      list.splice(list.indexOf(tab.id), 1);
      info[tab.id] = { status, rank: rank(status) };
      insert(tab.id, rank(status));
    } else if (was.status !== status) {
      info[tab.id] = { status, rank: was.rank };
    }
  }

  const changed = list.length !== prevList.length || list.some((id, i) => id !== prevList[i])
    || list.some(id => prevTabs[id]?.status !== info[id].status || prevTabs[id]?.rank !== info[id].rank);
  return { order: list.map(id => byId.get(id)), memo: { list, tabs: info }, changed };
}

// The tab `dir` places (+1 next, -1 previous) from `currentId` in `tabs`,
// wrapping. Not listed: forward starts at the first tab, backward at the last.
export function step(tabs, currentId, dir) {
  if (!tabs?.length) return null;
  const at = tabs.findIndex(t => t.id === currentId);
  if (at < 0) return dir < 0 ? tabs[tabs.length - 1] : tabs[0];
  const n = tabs.length;
  return tabs[(((at + dir) % n) + n) % n];
}
