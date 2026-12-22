// Family graph helpers. Shared by the browser and the server (no DOM, no deps).
//
// tree = {
//   id, name,
//   people: { [id]: { id, name, gender: "M"|"F"|"", born, died, place, bio, photo,
//                      placeholder: bool, createdAt } },
//   rels:   [ { a, b, t: "parent" | "spouse" } ]   // parent: a is a parent of b
// }

export const MAX_PARENTS = 2;

export function newId(prefix = "p") {
  const rnd = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${rnd}`;
}

export const parentsOf = (t, id) => t.rels.filter((r) => r.t === "parent" && r.b === id).map((r) => r.a);
export const childrenOf = (t, id) => t.rels.filter((r) => r.t === "parent" && r.a === id).map((r) => r.b);
export const spousesOf = (t, id) =>
  t.rels.filter((r) => r.t === "spouse" && (r.a === id || r.b === id)).map((r) => (r.a === id ? r.b : r.a));

export function siblingsOf(t, id) {
  const set = new Set();
  for (const p of parentsOf(t, id)) for (const c of childrenOf(t, p)) if (c !== id) set.add(c);
  return [...set];
}

export const hasRel = (t, a, b, type) =>
  t.rels.some((r) => r.t === type && ((r.a === a && r.b === b) || (type === "spouse" && r.a === b && r.b === a)));

/** Is `anc` an ancestor of `id`? (used to stop parent cycles) */
export function isAncestor(t, anc, id, seen = new Set()) {
  for (const p of parentsOf(t, id)) {
    if (p === anc) return true;
    if (!seen.has(p)) { seen.add(p); if (isAncestor(t, anc, p, seen)) return true; }
  }
  return false;
}

export function genderOf(t, id) { return t.people[id]?.gender || ""; }

export function displayName(p) {
  if (!p) return "";
  return p.name?.trim() || (p.placeholder ? "Naam pata nahi" : "Bina naam");
}

export function firstName(p) { return displayName(p).split(/\s+/)[0]; }

/** Connected groups of people (a tree can have several until they are linked). */
export function components(t) {
  const ids = Object.keys(t.people);
  const adj = new Map(ids.map((i) => [i, []]));
  for (const r of t.rels) { adj.get(r.a)?.push(r.b); adj.get(r.b)?.push(r.a); }
  const seen = new Set(); const out = [];
  for (const s of ids) {
    if (seen.has(s)) continue;
    const comp = []; const stack = [s]; seen.add(s);
    while (stack.length) {
      const x = stack.pop(); comp.push(x);
      for (const y of adj.get(x) || []) if (!seen.has(y)) { seen.add(y); stack.push(y); }
    }
    out.push(comp);
  }
  return out;
}

/**
 * Generation number for everyone: parents one row above children, spouses on the
 * same row. Each connected group starts at 0 at its oldest row.
 */
export function generations(t) {
  const gen = {};
  const nb = (id) => [
    ...parentsOf(t, id).map((x) => [x, -1]),
    ...childrenOf(t, id).map((x) => [x, 1]),
    ...spousesOf(t, id).map((x) => [x, 0]),
  ];
  for (const comp of components(t)) {
    // start from the person with the most known ancestors' depth to keep things stable
    const start = comp[0];
    gen[start] = 0;
    const queue = [start];
    while (queue.length) {
      const x = queue.shift();
      for (const [y, d] of nb(x)) if (gen[y] === undefined) { gen[y] = gen[x] + d; queue.push(y); }
    }
    // relax a few times so spouses whose families were reached by different paths agree
    for (let k = 0; k < 4; k++) {
      let changed = false;
      for (const r of t.rels) {
        if (!comp.includes(r.a)) continue;
        if (r.t === "parent" && gen[r.b] < gen[r.a] + 1) { gen[r.b] = gen[r.a] + 1; changed = true; }
        if (r.t === "spouse" && gen[r.a] !== gen[r.b]) {
          const m = Math.max(gen[r.a], gen[r.b]); gen[r.a] = gen[r.b] = m; changed = true;
        }
      }
      if (!changed) break;
    }
    const min = Math.min(...comp.map((i) => gen[i]));
    for (const i of comp) gen[i] -= min;
  }
  return gen;
}
