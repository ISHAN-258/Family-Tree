import { describe, it, expect } from "vitest";
import { resolveJoin, relationBetween } from "../src/model/relations.js";
import { applyOp, emptyTree, OpError } from "../src/model/ops.js";
import { parentsOf, childrenOf, generations } from "../src/model/graph.js";

const person = (id, name, gender = "M", extra = {}) => ({ id, name, gender, ...extra });

function base() {
  let t = emptyTree("t1", "Tripathi");
  t = applyOp(t, {
    type: "batch",
    people: [person("s1", "Shivanand"), person("s2", "Shrawan"), person("s3", "Rangeshwar"), person("s4", "Ishan")],
    rels: [{ a: "s1", b: "s2", t: "parent" }, { a: "s2", b: "s3", t: "parent" }, { a: "s3", b: "s4", t: "parent" }],
  });
  return t;
}
// answers the "already in the tree?" question with "no, new person"
const join = (t, anchor, key, opts = {}) => {
  let r = resolveJoin(t, anchor, key, opts);
  if (r.question?.final) r = resolveJoin(t, anchor, key, { ...opts, choices: { ...(opts.choices || {}), [r.question.step]: "new" } });
  if (r.plan) return { t: applyOp(t, { type: "batch", ...r.plan }), r };
  return { t, r };
};

describe("join from anywhere", () => {
  it("adds a plain child", () => {
    const { t, r } = join(base(), "s4", "beta", { person: { name: "Aarav" } });
    expect(parentsOf(t, r.newId)).toEqual(["s4"]);
    expect(t.people[r.newId].gender).toBe("M");
  });

  it("creates the missing people in between as placeholders (Mama's son joins with no mother in tree)", () => {
    const { t, r } = join(base(), "s4", "mamera_bhai", { person: { name: "Rohit" } });
    expect(r.placeholders.length).toBe(3); // mother, her father (shared parent for sibling), mama
    const [mother, mama] = [r.path[1], r.path[2]];
    expect(t.people[mother].gender).toBe("F");
    expect(t.people[mother].placeholder).toBe(true);
    expect(t.people[mother].hint).toMatch(/Ishan ke Mata/);
    expect(parentsOf(t, r.newId)).toContain(mama);
    expect(relationBetween(t, "s4", r.newId).word).toBe("Mamera Bhai");
    expect(relationBetween(t, r.newId, "s4").word).toBe("Phuphera Bhai");
    // the mother also became father's wife
    expect(relationBetween(t, "s3", mother).word).toBe("Patni");
  });

  it("asks which one when there are several, and uses the answer", () => {
    let t = base();
    t = join(t, "s3", "bhai", { person: { name: "Rajesh" } }).t;
    t = join(t, "s3", "bhai", { person: { name: "Suresh" } }).t;
    const q = resolveJoin(t, "s4", "chachera_bhai", { person: { name: "X" } });
    expect(q.question.options.map((o) => o.name).sort()).toEqual(["Rajesh", "Suresh"]);
    const suresh = q.question.options.find((o) => o.name === "Suresh").id;
    const { t: t2, r } = join(t, "s4", "chachera_bhai", { person: { name: "Kunal" }, choices: { [q.question.step]: suresh } });
    expect(parentsOf(t2, r.newId)).toEqual([suresh]);
    expect(relationBetween(t2, "s4", suresh).word).toMatch(/Chacha/);
  });

  it("siblings share both parents", () => {
    let t = base();
    t = join(t, "s4", "mata", { person: { name: "Sunita" } }).t;
    const { t: t2, r } = join(t, "s4", "behen", { person: { name: "Riya" } });
    expect(parentsOf(t2, r.newId).length).toBe(2);
    expect(relationBetween(t2, "s4", r.newId).word).toBe("Behen");
  });

  it("refuses a third parent", () => {
    let t = base();
    t = join(t, "s4", "mata", { person: { name: "Sunita" } }).t;
    const r = resolveJoin(t, "s4", "pita", { choices: {}, person: { name: "X" } });
    // father exists: asks "is it him?" and offers no "new father" option
    expect(r.question.final).toBe(true);
    expect(r.question.allowNew).toBe(false);
    expect(r.question.options[0].id).toBe("s3");
    const r2 = resolveJoin(t, "s4", "pita", { choices: { 0: "s3" }, person: { name: "X" } });
    expect(r2.sameAs).toBe("s3");
  });
});

describe("no duplicates, auto links", () => {
  it("fills the empty card instead of adding a second father", () => {
    let t = emptyTree("t", "x");
    t = applyOp(t, { type: "batch", people: [person("me", "Ishan")], rels: [] });
    // Dada added first: Papa becomes a placeholder
    let { t: t1, r } = join(t, "me", "dada", { person: { name: "Shrawan" } });
    const ph = r.path[1];
    expect(t1.people[ph].placeholder).toBe(true);
    // now Papa joins: asked about the empty card, picks it -> filled, no new person
    const q = resolveJoin(t1, "me", "pita", { person: { name: "Rangeshwar" } });
    expect(q.question.options[0].id).toBe(ph);
    const res = resolveJoin(t1, "me", "pita", { person: { name: "Rangeshwar" }, choices: { 0: ph } });
    const t2 = applyOp(t1, { type: "batch", ...res.plan });
    expect(Object.keys(t2.people).length).toBe(Object.keys(t1.people).length);
    expect(t2.people[ph].name).toBe("Rangeshwar");
    expect(t2.people[ph].placeholder).toBe(false);
    expect(relationBetween(t2, "me", res.newId).word).toBe("Pita");
  });

  it("mother added after father becomes his wife and the mother of all his children", () => {
    let t = base();
    t = join(t, "s4", "behen", { person: { name: "Riya" } }).t;
    const riya = Object.values(t.people).find((p) => p.name === "Riya").id;
    const { t: t2, r } = join(t, "s4", "mata", { person: { name: "Sunita" } });
    expect(relationBetween(t2, "s3", r.newId).word).toBe("Patni");
    expect(relationBetween(t2, riya, r.newId).word).toBe("Mata");
  });

  it("Dada ke bhai sits above Papa as his Chacha, and as Dada for me", () => {
    let t = base();
    const { t: t2, r } = join(t, "s4", "dada_bhai", { person: { name: "Ramdev", born: "1950" } });
    t2.people.s2 = { ...t2.people.s2, born: "1945" };
    expect(relationBetween(t2, "s3", r.newId).word).toMatch(/Chacha/);
    expect(relationBetween(t2, "s4", r.newId).word).toBe("Chhote Dada");
    expect(relationBetween(t2, r.newId, "s2").word).toBe("Bhai");
    expect(parentsOf(t2, r.newId)).toEqual(["s1"]); // under the same great-grandfather
  });
});

describe("Hindi names", () => {
  it("names common relations", () => {
    let t = base();
    t = join(t, "s4", "patni", { person: { name: "Anu", gender: "F" } }).t;
    const anu = Object.values(t.people).find((p) => p.name === "Anu").id;
    t = join(t, "s3", "behen", { person: { name: "Kamla" } }).t;
    const kamla = Object.values(t.people).find((p) => p.name === "Kamla").id;
    expect(relationBetween(t, "s4", "s2").word).toBe("Dada");
    expect(relationBetween(t, "s4", "s1").word).toBe("Pardada");
    expect(relationBetween(t, "s4", kamla).word).toBe("Bua");
    expect(relationBetween(t, kamla, "s4").word).toBe("Bhatija");
    expect(relationBetween(t, anu, "s3").word).toBe("Sasur");
    expect(relationBetween(t, "s3", anu).word).toBe("Bahu");
    expect(relationBetween(t, anu, kamla).word).toMatch(/Bua/);
  });

  it("uses birth years for Tau vs Chacha", () => {
    let t = base();
    t = applyOp(t, { type: "update", id: "s3", patch: { born: "1975" } });
    t = join(t, "s3", "bhai", { person: { name: "Bade", born: "1970" } }).t;
    t = join(t, "s3", "bhai", { person: { name: "Chhote", born: "1980" } }).t;
    const id = (n) => Object.values(t.people).find((p) => p.name === n).id;
    expect(relationBetween(t, "s4", id("Bade")).word).toBe("Tau");
    expect(relationBetween(t, "s4", id("Chhote")).word).toBe("Chacha");
  });
});

describe("ops rules", () => {
  it("blocks cycles and bad data", () => {
    const t = base();
    expect(() => applyOp(t, { type: "addRel", a: "s4", b: "s1", t: "parent" })).toThrow(OpError);
    expect(() => applyOp(t, { type: "delete", id: "s4" })).toThrow(/admin/);
    expect(() => applyOp(t, { type: "batch", people: [person("x1", "A", "M", { photo: "javascript:alert(1)" })] })).toThrow(OpError);
  });

  it("filling a placeholder and merging a placeholder into a real person", () => {
    const { t, r } = join(base(), "s4", "mama", { person: { name: "Ramesh" } });
    const mother = r.path[1];
    const t2 = applyOp(t, { type: "update", id: mother, patch: { name: "Sunita" } });
    expect(t2.people[mother].placeholder).toBe(false);
    // someone added "Sunita" separately as a real person, then says they are the same
    const t3 = applyOp(t, { type: "batch", people: [person("real", "Sunita Devi", "F")], rels: [] });
    const t4 = applyOp(t3, { type: "merge", keep: "real", drop: mother });
    expect(parentsOf(t4, "s4")).toContain("real");
    expect(childrenOf(t4, "real")).toContain("s4");
    expect(t4.people[mother]).toBeUndefined();
  });

  it("generations put parents above children and spouses side by side", () => {
    let t = base();
    t = join(t, "s4", "patni", { person: { name: "Anu", gender: "F" } }).t;
    const g = generations(t);
    expect(g.s1).toBe(0); expect(g.s4).toBe(3);
    const anu = Object.values(t.people).find((p) => p.name === "Anu").id;
    expect(g[anu]).toBe(3);
  });
});

import { importRows } from "../src/model/importOld.js";
describe("import from the old Google Sheet", () => {
  it("rebuilds people and relations, skipping what it can't place", () => {
    const rows = [
      { Name: "Sunita Tripathi", RelationshipType: "Spouse of", RelatedTo: "Rangeshwar Nath Tripathi", Gender: "F" },
      { Name: "Ramesh", RelationshipType: "Uncle of", RelatedTo: "Ishan Tripathi" },
      { Name: "Kunal", RelationshipType: "Child of", RelatedTo: "Ramesh", Gender: "M" },
      { Name: "Ghost", RelationshipType: "Child of", RelatedTo: "Nobody" },
    ];
    const { tree, added, skipped } = importRows(emptyTree("t", "x"), rows);
    expect(added).toBe(7);
    expect(skipped.map((s) => s.name)).toEqual(["Ghost"]);
    const id = (n) => Object.values(tree.people).find((p) => p.name.toLowerCase() === n.toLowerCase()).id;
    expect(relationBetween(tree, id("Ishan Tripathi"), id("Kunal")).word).toBe("Chachera Bhai");
    expect(relationBetween(tree, id("Ishan Tripathi"), id("Sunita Tripathi")).word).toBe("Mata");
  });
});
