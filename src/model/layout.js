// Turns the family graph into positions for a top-down branching tree.
//
// 1. Everyone gets a generation (row).
// 2. Married people become one "unit" (husband left, wife right).
// 3. Each unit hangs under the unit of its blood parents. When both partners
//    have parents in the tree, the husband's family is the "home" branch and
//    the wife's parents are drawn as their own branch nearby, with a dashed
//    link down to her (a cross link).
// 4. Units are laid out like a tidy tree: a parent sits centred over its
//    children; sub-trees never overlap.

import { generations, parentsOf, childrenOf, spousesOf, components } from "./graph.js";

export const CARD_W = 136;
export const CARD_H = 180;
export const COUPLE_GAP = 34;
export const SIB_GAP = 30;
export const ROW_H = 250;
export const TREE_GAP = 90;
export const GROUP_GAP = 220;

const year = (p) => { const m = /(\d{4})/.exec(p?.born || ""); return m ? +m[1] : 9999; };

export function layoutTree(t) {
  const ids = Object.keys(t.people);
  if (!ids.length) return { nodes: [], spouseLinks: [], branches: [], cross: [], width: 0, height: 0, groups: [] };
  const gen = generations(t);
  const byAge = (a, b) => year(t.people[a]) - year(t.people[b]) || (t.people[a].createdAt || 0) - (t.people[b].createdAt || 0) || a.localeCompare(b);

  // ---- units
  const unitOf = new Map();
  const units = [];
  for (const id of [...ids].sort(byAge)) {
    if (unitOf.has(id)) continue;
    const sp = spousesOf(t, id).filter((s) => !unitOf.has(s)).sort(byAge);
    let members;
    if (sp.length === 0) members = [id];
    else if (sp.length === 1) {
      const pair = [id, sp[0]];
      // husband on the left
      pair.sort((a, b) => (t.people[a].gender === "F") - (t.people[b].gender === "F"));
      members = pair;
    } else {
      const half = Math.ceil(sp.length / 2);
      members = [...sp.slice(0, half), id, ...sp.slice(half)];
    }
    const u = { idx: units.length, members, kids: [], home: null };
    units.push(u);
    for (const m of members) unitOf.set(m, u);
  }

  // ---- home parent unit for every unit
  const crossLinks = []; // { parentUnit, child }
  for (const u of units) {
    const withParents = u.members.filter((m) => parentsOf(t, m).length);
    if (!withParents.length) continue;
    // prefer a man's family (patrilineal habit), else first
    const blood = withParents.find((m) => t.people[m].gender === "M") || withParents[0];
    const pu = unitOf.get(parentsOf(t, blood)[0]);
    if (pu && pu !== u) { u.home = pu; u.bloodChild = blood; pu.kids.push(u); }
    for (const m of withParents) if (m !== blood) {
      const other = unitOf.get(parentsOf(t, m)[0]);
      if (other && other !== u) crossLinks.push({ parentUnit: other, child: m });
    }
  }
  // break accidental cycles defensively
  for (const u of units) {
    const seen = new Set([u]); let p = u.home;
    while (p) { if (seen.has(p)) { u.home.kids = u.home.kids.filter((k) => k !== u); u.home = null; break; } seen.add(p); p = p.home; }
  }
  for (const u of units) u.kids.sort((a, b) => byAge(a.bloodChild, b.bloodChild));

  // ---- widths
  const unitW = (u) => u.members.length * CARD_W + (u.members.length - 1) * COUPLE_GAP;
  const widthMemo = new Map();
  const subW = (u) => {
    if (widthMemo.has(u)) return widthMemo.get(u);
    const kidsW = u.kids.reduce((s, k) => s + subW(k), 0) + Math.max(0, u.kids.length - 1) * SIB_GAP;
    const w = Math.max(unitW(u), kidsW);
    widthMemo.set(u, w); return w;
  };

  // ---- place
  const pos = {};
  const place = (u, left) => {
    const w = subW(u);
    const center = left + w / 2;
    const uw = unitW(u);
    u.members.forEach((m, i) => {
      pos[m] = { x: center - uw / 2 + CARD_W / 2 + i * (CARD_W + COUPLE_GAP), y: gen[m] * ROW_H };
    });
    const kidsW = u.kids.reduce((s, k) => s + subW(k), 0) + Math.max(0, u.kids.length - 1) * SIB_GAP;
    let x = center - kidsW / 2;
    for (const k of u.kids) { place(k, x); x += subW(k) + SIB_GAP; }
  };

  // order roots: per connected group, start with the biggest tree, then the
  // trees it is linked to by marriage, so in-laws sit next to each other
  const rootOf = (u) => { while (u.home) u = u.home; return u; };
  const groupsOut = [];
  let cursor = 0;
  const comps = components(t).sort((a, b) => b.length - a.length);
  for (const comp of comps) {
    const roots = [...new Set(comp.map((id) => rootOf(unitOf.get(id))))];
    roots.sort((a, b) => subW(b) - subW(a));
    const order = []; const done = new Set();
    const queue = [roots[0]];
    const linksFrom = (root) => {
      const out = [];
      const walk = (u) => { for (const c of crossLinks) if (c.parentUnit === u || unitOf.get(c.child) === u) out.push(rootOf(c.parentUnit), rootOf(unitOf.get(c.child))); u.kids.forEach(walk); };
      walk(root); return out;
    };
    while (order.length < roots.length) {
      const r = queue.length ? queue.shift() : roots.find((x) => !done.has(x));
      if (done.has(r)) continue;
      done.add(r); order.push(r);
      for (const n of linksFrom(r)) if (!done.has(n)) queue.push(n);
    }
    const startX = cursor;
    for (const r of order) { place(r, cursor); cursor += subW(r) + TREE_GAP; }
    groupsOut.push({ ids: comp, x1: startX, x2: cursor - TREE_GAP });
    cursor += GROUP_GAP - TREE_GAP;
  }

  // ---- edges
  const nodes = ids.map((id) => ({ id, x: pos[id].x, y: pos[id].y, gen: gen[id] }));
  const spouseLinks = [];
  for (const u of units) for (let i = 0; i + 1 < u.members.length; i++) {
    const a = u.members[i], b = u.members[i + 1];
    if (spousesOf(t, a).includes(b)) spouseLinks.push({ a, b, x1: pos[a].x, x2: pos[b].x, y: pos[a].y });
  }
  const branches = []; // one per child: from parents' midpoint to the child
  const cross = [];
  for (const id of ids) {
    const ps = parentsOf(t, id);
    if (!ps.length) continue;
    const sx = ps.reduce((s, p) => s + pos[p].x, 0) / ps.length;
    const sy = Math.max(...ps.map((p) => pos[p].y)) + CARD_H;
    const edge = { from: { x: sx, y: sy }, to: { x: pos[id].x, y: pos[id].y }, child: id, parents: ps, gen: gen[id] };
    const u = unitOf.get(id);
    const isCross = u.home !== unitOf.get(ps[0]) || u.bloodChild !== id;
    (isCross ? cross : branches).push(edge);
  }

  const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
  const minX = Math.min(...xs) - CARD_W / 2, maxX = Math.max(...xs) + CARD_W / 2;
  return {
    nodes, spouseLinks, branches, cross, groups: groupsOut,
    bounds: { minX, maxX, minY: Math.min(...ys), maxY: Math.max(...ys) + CARD_H },
  };
}

export { childrenOf };
