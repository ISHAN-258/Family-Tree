import { describe, it, expect } from "vitest";
import { layoutTree, CARD_W } from "../src/model/layout.js";
import { resolveJoin } from "../src/model/relations.js";
import { applyOp, emptyTree } from "../src/model/ops.js";

function bigFamily() {
  let t = emptyTree("t", "x");
  t = applyOp(t, { type: "batch", people: [{ id: "me", name: "Arjun", gender: "M" }], rels: [] });
  const add = (anchor, key, name, choices = {}) => {
    let r = resolveJoin(t, anchor, key, { person: { name }, choices });
    if (r.question?.final) r = resolveJoin(t, anchor, key, { person: { name }, choices: { ...choices, [r.question.step]: "new" } });
    if (!r.plan) throw new Error(JSON.stringify(r));
    t = applyOp(t, { type: "batch", ...r.plan });
    return r.newId;
  };
  const papa = add("me", "pita", "Papa");
  const mummy = add("me", "mata", "Mummy");
  add("me", "behen", "Riya");
  const dada = add("me", "dada", "Dada");
  add("me", "dadi", "Dadi");
  const ch1 = add(papa, "bhai", "Chacha 1");
  add(papa, "bhai", "Chacha 2");
  add(ch1, "beta", "Cousin A");
  add(ch1, "beti", "Cousin B");
  add("me", "nana", "Nana");
  add("me", "mama", "Mama");
  const wife = add("me", "patni", "Anu");
  add(wife, "pita", "Anu ke Papa");
  add(wife, "bhai", "Anu ka Bhai");
  add("me", "beta", "Aarav");
  return { t, ids: { papa, mummy, dada, wife } };
}

describe("layout", () => {
  it("never overlaps cards on a row and keeps generations in order", () => {
    const { t, ids } = bigFamily();
    const L = layoutTree(t);
    const rows = {};
    for (const n of L.nodes) (rows[n.y] ||= []).push(n.x);
    for (const xs of Object.values(rows)) {
      xs.sort((a, b) => a - b);
      for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(CARD_W);
    }
    const y = Object.fromEntries(L.nodes.map((n) => [n.id, n.y]));
    expect(y[ids.dada]).toBeLessThan(y[ids.papa]);
    expect(y[ids.papa]).toBeLessThan(y.me);
    expect(y[ids.wife]).toBe(y.me);
    // every person with parents has exactly one drawn link to them
    const linked = [...L.branches, ...L.cross].map((e) => e.child);
    const withParents = L.nodes.filter((n) => t.rels.some((r) => r.t === "parent" && r.b === n.id)).map((n) => n.id);
    expect(new Set(linked)).toEqual(new Set(withParents));
    // wife's parents are a cross link
    expect(L.cross.some((e) => e.child === ids.wife)).toBe(true);
  });
});
