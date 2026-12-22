// One-time import from the old Google Sheet version (Apps Script /exec URL).
// Rows: Name | RelationshipType | RelatedTo | DOB | Marriage | ImageLink | Bio | Gender

import { resolveSteps, st } from "./relations.js";
import { applyOp } from "./ops.js";
import { newId } from "./graph.js";

const SEED = [
  { name: "SHIVANAND TRIPATHI", gender: "M" },
  { name: "SHRAWAN KUMAR TRIPATHI", gender: "M" },
  { name: "RANGESHWAR NATH TRIPATHI", gender: "M" },
  { name: "ISHAN TRIPATHI", gender: "M" },
];

function oldType(v) {
  v = String(v || "").toLowerCase();
  for (const k of ["grandchild", "grandparent", "nephew", "niece", "uncle", "aunt", "cousin"]) if (v.includes(k)) return k;
  if (v.includes("in-law") || v.includes("inlaw")) return "inlaw";
  for (const k of ["spouse", "sibling", "parent", "child"]) if (v.includes(k)) return k;
  return "child";
}

function oldGender(v, type) {
  v = String(v || "").trim().toUpperCase();
  if (v === "M" || v === "MALE") return "M";
  if (v === "F" || v === "FEMALE") return "F";
  if (/uncle|nephew/i.test(type)) return "M";
  if (/aunt|niece/i.test(type)) return "F";
  return "";
}

const STEPS = {
  parent: (g) => [st("P", g)], child: (g) => [st("C", g)], spouse: (g) => [st("S", g)], sibling: (g) => [st("B", g)],
  grandparent: (g) => [st("P"), st("P", g)], grandchild: (g) => [st("C"), st("C", g)],
  uncle: (g) => [st("P"), st("B", g)], aunt: (g) => [st("P"), st("B", g)],
  nephew: (g) => [st("B"), st("C", g)], niece: (g) => [st("B"), st("C", g)],
  cousin: (g) => [st("P"), st("B"), st("C", g)],
};

/** Returns { tree, added, skipped: [{name, reason}] }. Applies batches through applyOp. */
export function importRows(tree, rows, { includeSeed = true } = {}) {
  let t = tree;
  const skipped = [];
  let added = 0;
  const findByName = (name) => {
    const q = String(name || "").trim().toLowerCase();
    return Object.values(t.people).find((p) => p.name.trim().toLowerCase() === q)?.id;
  };
  if (includeSeed) {
    let prev = null;
    for (const s of SEED) {
      let id = findByName(s.name);
      if (!id) {
        id = newId();
        t = applyOp(t, { type: "batch", people: [{ id, name: s.name, gender: s.gender }], rels: prev ? [{ a: prev, b: id, t: "parent" }] : [] });
        added++;
      }
      prev = id;
    }
  }
  // rows may refer to people added later in the sheet: loop until nothing changes
  let pending = rows.filter((r) => r && r.Name);
  for (let pass = 0; pass < 5 && pending.length; pass++) {
    const next = [];
    for (const r of pending) {
      const name = String(r.Name).trim();
      if (findByName(name)) { skipped.push({ name, reason: "pehle se tree mein" }); continue; }
      const type = oldType(r.RelationshipType);
      const anchor = findByName(r.RelatedTo);
      if (!anchor) { next.push(r); continue; }
      if (type === "inlaw") { skipped.push({ name, reason: "in-law: tree mein khud jodein (Sasural wale rishte se)" }); continue; }
      const g = oldGender(r.Gender, r.RelationshipType);
      const res = resolveSteps(t, anchor, STEPS[type](g), {
        autoPick: true,
        person: { name, gender: g, born: String(r.DOB || "").slice(0, 10), bio: String(r.Bio || ""), photo: /^https:\/\//.test(r.ImageLink || "") ? String(r.ImageLink) : "" },
      });
      if (!res.plan) { skipped.push({ name, reason: res.error || "rishta samajh nahi aaya" }); continue; }
      try { t = applyOp(t, { type: "batch", ...res.plan }); added++; }
      catch (e) { skipped.push({ name, reason: e.message }); }
    }
    if (next.length === pending.length) { for (const r of next) skipped.push({ name: r.Name, reason: `"${r.RelatedTo}" naam tree mein nahi mila` }); break; }
    pending = next;
  }
  return { tree: t, added, skipped };
}
