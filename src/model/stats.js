// The family in numbers, from whatever has been filled in.
import { generations } from "./graph.js";
import { ageOf, isLate } from "./events.js";
const top = (list, n = 3) => { const m = new Map(); for (const x of list) { const k = x.trim(); if (!k) continue; const l = k.toLowerCase(); const e = m.get(l) || { name: k, n: 0 }; e.n++; m.set(l, e); } return [...m.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)).slice(0, n); };

export function familyStats(tree, today = new Date()) {
  const real = Object.values(tree.people).filter((p) => !p.placeholder), gen = generations(tree), alive = real.filter((p) => !isLate(p));
  const aged = alive.map((p) => ({ p, age: ageOf(p, today) })).filter((x) => x.age != null).sort((a, b) => b.age - a.age);
  return {
    people: real.length, missing: Object.keys(tree.people).length - real.length, generations: real.length ? Math.max(...Object.values(gen)) + 1 : 0,
    couples: tree.rels.filter((r) => r.t === "spouse").length, eldest: aged[0] || null, youngest: aged.length > 1 ? aged[aged.length - 1] : null,
    places: top(alive.map((p) => p.place || "")), villages: top(real.map((p) => p.native || "")), jobs: top(real.map((p) => p.occupation || "")),
    stories: real.reduce((n, p) => n + (p.stories?.length || 0), 0),
  };
}
