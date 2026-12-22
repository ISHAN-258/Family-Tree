// Indian kinship: the relation list people pick from, the "join from anywhere"
// resolver (creates the missing people in between as placeholders), and Hindi
// names for the relation between any two people.

import {
  parentsOf, childrenOf, spousesOf, siblingsOf, newId, firstName, displayName, genderOf,
} from "./graph.js";

// Steps: P = parent, C = child, S = spouse, B = sibling. g = required gender.
export const st = (s, g = null) => ({ s, g });

export const RELATIONS = [
  // ghar
  { key: "pita", hi: "Pita", en: "Father", group: "Ghar", steps: [st("P", "M")] },
  { key: "mata", hi: "Mata", en: "Mother", group: "Ghar", steps: [st("P", "F")] },
  { key: "pati", hi: "Pati", en: "Husband", group: "Ghar", steps: [st("S", "M")] },
  { key: "patni", hi: "Patni", en: "Wife", group: "Ghar", steps: [st("S", "F")] },
  { key: "beta", hi: "Beta", en: "Son", group: "Ghar", steps: [st("C", "M")] },
  { key: "beti", hi: "Beti", en: "Daughter", group: "Ghar", steps: [st("C", "F")] },
  { key: "bhai", hi: "Bhai", en: "Brother", group: "Ghar", steps: [st("B", "M")] },
  { key: "behen", hi: "Behen", en: "Sister", group: "Ghar", steps: [st("B", "F")] },
  // dada-dadi, nana-nani
  { key: "dada", hi: "Dada", en: "Father's father", group: "Dada-Nana", steps: [st("P", "M"), st("P", "M")] },
  { key: "dadi", hi: "Dadi", en: "Father's mother", group: "Dada-Nana", steps: [st("P", "M"), st("P", "F")] },
  { key: "nana", hi: "Nana", en: "Mother's father", group: "Dada-Nana", steps: [st("P", "F"), st("P", "M")] },
  { key: "nani", hi: "Nani", en: "Mother's mother", group: "Dada-Nana", steps: [st("P", "F"), st("P", "F")] },
  { key: "pardada", hi: "Pardada", en: "Great-grandfather", group: "Dada-Nana", steps: [st("P", "M"), st("P", "M"), st("P", "M")] },
  { key: "pardadi", hi: "Pardadi", en: "Great-grandmother", group: "Dada-Nana", steps: [st("P", "M"), st("P", "M"), st("P", "F")] },
  // pote-naati
  { key: "pota", hi: "Pota", en: "Son's son", group: "Pote-Naati", steps: [st("C", "M"), st("C", "M")] },
  { key: "poti", hi: "Poti", en: "Son's daughter", group: "Pote-Naati", steps: [st("C", "M"), st("C", "F")] },
  { key: "nati", hi: "Naati", en: "Daughter's son", group: "Pote-Naati", steps: [st("C", "F"), st("C", "M")] },
  { key: "natin", hi: "Naatin", en: "Daughter's daughter", group: "Pote-Naati", steps: [st("C", "F"), st("C", "F")] },
  { key: "bahu", hi: "Bahu", en: "Son's wife", group: "Pote-Naati", steps: [st("C", "M"), st("S", "F")] },
  { key: "damad", hi: "Damad", en: "Daughter's husband", group: "Pote-Naati", steps: [st("C", "F"), st("S", "M")] },
  // chacha, bua, mama, mausi
  { key: "chacha", hi: "Chacha / Tau", en: "Father's brother", group: "Chacha-Mama", steps: [st("P", "M"), st("B", "M")] },
  { key: "chachi", hi: "Chachi / Taai", en: "Father's brother's wife", group: "Chacha-Mama", steps: [st("P", "M"), st("B", "M"), st("S", "F")] },
  { key: "bua", hi: "Bua", en: "Father's sister", group: "Chacha-Mama", steps: [st("P", "M"), st("B", "F")] },
  { key: "phupha", hi: "Phupha", en: "Father's sister's husband", group: "Chacha-Mama", steps: [st("P", "M"), st("B", "F"), st("S", "M")] },
  { key: "mama", hi: "Mama", en: "Mother's brother", group: "Chacha-Mama", steps: [st("P", "F"), st("B", "M")] },
  { key: "mami", hi: "Mami", en: "Mother's brother's wife", group: "Chacha-Mama", steps: [st("P", "F"), st("B", "M"), st("S", "F")] },
  { key: "mausi", hi: "Mausi", en: "Mother's sister", group: "Chacha-Mama", steps: [st("P", "F"), st("B", "F")] },
  { key: "mausa", hi: "Mausa", en: "Mother's sister's husband", group: "Chacha-Mama", steps: [st("P", "F"), st("B", "F"), st("S", "M")] },
  // cousins
  { key: "chachera_bhai", hi: "Chachera Bhai", en: "Cousin (chacha's son)", group: "Cousin", steps: [st("P", "M"), st("B", "M"), st("C", "M")] },
  { key: "chacheri_behen", hi: "Chacheri Behen", en: "Cousin (chacha's daughter)", group: "Cousin", steps: [st("P", "M"), st("B", "M"), st("C", "F")] },
  { key: "phuphera_bhai", hi: "Phuphera Bhai", en: "Cousin (bua's son)", group: "Cousin", steps: [st("P", "M"), st("B", "F"), st("C", "M")] },
  { key: "phupheri_behen", hi: "Phupheri Behen", en: "Cousin (bua's daughter)", group: "Cousin", steps: [st("P", "M"), st("B", "F"), st("C", "F")] },
  { key: "mamera_bhai", hi: "Mamera Bhai", en: "Cousin (mama's son)", group: "Cousin", steps: [st("P", "F"), st("B", "M"), st("C", "M")] },
  { key: "mameri_behen", hi: "Mameri Behen", en: "Cousin (mama's daughter)", group: "Cousin", steps: [st("P", "F"), st("B", "M"), st("C", "F")] },
  { key: "mausera_bhai", hi: "Mausera Bhai", en: "Cousin (mausi's son)", group: "Cousin", steps: [st("P", "F"), st("B", "F"), st("C", "M")] },
  { key: "mauseri_behen", hi: "Mauseri Behen", en: "Cousin (mausi's daughter)", group: "Cousin", steps: [st("P", "F"), st("B", "F"), st("C", "F")] },
  // bhatija, bhanja, bhabhi, jija
  { key: "bhatija", hi: "Bhatija", en: "Brother's son", group: "Bhatija-Bhanja", steps: [st("B", "M"), st("C", "M")] },
  { key: "bhatiji", hi: "Bhatiji", en: "Brother's daughter", group: "Bhatija-Bhanja", steps: [st("B", "M"), st("C", "F")] },
  { key: "bhanja", hi: "Bhanja", en: "Sister's son", group: "Bhatija-Bhanja", steps: [st("B", "F"), st("C", "M")] },
  { key: "bhanji", hi: "Bhanji", en: "Sister's daughter", group: "Bhatija-Bhanja", steps: [st("B", "F"), st("C", "F")] },
  { key: "bhabhi", hi: "Bhabhi", en: "Brother's wife", group: "Bhatija-Bhanja", steps: [st("B", "M"), st("S", "F")] },
  { key: "jija", hi: "Jija", en: "Sister's husband", group: "Bhatija-Bhanja", steps: [st("B", "F"), st("S", "M")] },
  // badi pidhi: Dada-Nana ke bhai-behen, Papa ke cousin
  { key: "dada_bhai", hi: "Dada ke Bhai", en: "Grandfather's brother", group: "Badi pidhi", steps: [st("P", "M"), st("P", "M"), st("B", "M")] },
  { key: "dada_bhai_patni", hi: "Dada ke Bhai ki Patni", en: "Grandfather's brother's wife", group: "Badi pidhi", steps: [st("P", "M"), st("P", "M"), st("B", "M"), st("S", "F")] },
  { key: "dada_behen", hi: "Bua Dadi", en: "Grandfather's sister", group: "Badi pidhi", steps: [st("P", "M"), st("P", "M"), st("B", "F")] },
  { key: "nana_bhai", hi: "Nana ke Bhai", en: "Mother's uncle", group: "Badi pidhi", steps: [st("P", "F"), st("P", "M"), st("B", "M")] },
  { key: "nana_behen", hi: "Nana ki Behen", en: "Mother's aunt", group: "Badi pidhi", steps: [st("P", "F"), st("P", "M"), st("B", "F")] },
  { key: "papa_cousin_bhai", hi: "Papa ke Chachere Bhai", en: "Father's cousin (male)", group: "Badi pidhi", steps: [st("P", "M"), st("P", "M"), st("B", "M"), st("C", "M")] },
  { key: "papa_cousin_behen", hi: "Papa ki Chacheri Behen", en: "Father's cousin (female)", group: "Badi pidhi", steps: [st("P", "M"), st("P", "M"), st("B", "M"), st("C", "F")] },
  // sasural
  { key: "sasur", hi: "Sasur", en: "Father-in-law", group: "Sasural", steps: [st("S"), st("P", "M")] },
  { key: "saas", hi: "Saas", en: "Mother-in-law", group: "Sasural", steps: [st("S"), st("P", "F")] },
  { key: "saala", hi: "Saala", en: "Wife's brother", group: "Sasural", steps: [st("S", "F"), st("B", "M")] },
  { key: "saali", hi: "Saali", en: "Wife's sister", group: "Sasural", steps: [st("S", "F"), st("B", "F")] },
  { key: "devar", hi: "Devar / Jeth", en: "Husband's brother", group: "Sasural", steps: [st("S", "M"), st("B", "M")] },
  { key: "nanad", hi: "Nanad", en: "Husband's sister", group: "Sasural", steps: [st("S", "M"), st("B", "F")] },
];

export const RELATION_BY_KEY = Object.fromEntries(RELATIONS.map((r) => [r.key, r]));
export const RELATION_GROUPS = [...new Set(RELATIONS.map((r) => r.group))];

const sameSteps = (a, b) => a.length === b.length && a.every((x, i) => x.s === b[i].s && (x.g || null) === (b[i].g || null));

/** Label for a partial path, e.g. [P(M), B(M)] -> "Chacha / Tau". */
export function labelForSteps(steps) {
  const r = RELATIONS.find((x) => sameSteps(x.steps, steps));
  if (r) return r.hi;
  const last = steps[steps.length - 1];
  const base = { P: ["Pita", "Mata", "Mata-Pita"], C: ["Beta", "Beti", "Santaan"], S: ["Pati", "Patni", "Jeevan-saathi"], B: ["Bhai", "Behen", "Bhai-Behen"] }[last.s];
  return last.g === "M" ? base[0] : last.g === "F" ? base[1] : base[2];
}

const genderOk = (t, id, g) => !g || !genderOf(t, id) || genderOf(t, id) === g;

function neighbours(t, id, step) {
  const list = { P: parentsOf, C: childrenOf, S: spousesOf, B: siblingsOf }[step.s](t, id);
  return list.filter((x) => genderOk(t, x, step.g));
}

// Parent / spouse of a given gender is normally one person, so it is chosen
// automatically. Child / sibling can be one of several (or someone not added
// yet), so the person is asked.
const AUTO_PICK = new Set(["P", "S"]);

function cloneTree(t) {
  return { ...t, people: { ...t.people }, rels: [...t.rels] };
}

/**
 * Work out what to add so that a new person becomes `relKey` of `anchorId`.
 *
 * Returns one of:
 *   { question: { step, prompt, options: [{id, name}], allowNew } }  -> ask, then call again with choices
 *   { error }                                                           -> cannot be done
 *   { plan: { people: [...], rels: [...] }, newId, path: [ids], placeholders: [ids] }
 *
 * choices: { [stepIndex]: personId | "new" }
 * person:  details of the person joining (name, gender, born, ...). Gender
 *          defaults to what the relation implies.
 * existingId: link an existing person instead of creating a new one.
 */
export function resolveJoin(tree, anchorId, relKey, opts = {}) {
  const rel = RELATION_BY_KEY[relKey];
  if (!rel) return { error: "Yeh rishta list mein nahi hai." };
  return resolveSteps(tree, anchorId, rel.steps, opts);
}

/** Same as resolveJoin but with raw steps. autoPick: never ask, take the first match. */
export function resolveSteps(tree, anchorId, steps, { choices = {}, person = {}, existingId = null, now = Date.now(), autoPick = false, shareChildren = true, self = false } = {}) {
  if (!tree.people[anchorId]) return { error: "Jis vyakti se judna hai, woh tree mein nahi mila." };

  const t = cloneTree(tree);
  const plan = { people: [], rels: [], updates: [] };
  const placeholders = [];
  const path = [anchorId];
  const anchorName = firstName(t.people[anchorId]);

  const addPerson = (p) => { t.people[p.id] = p; plan.people.push(p); };
  const addRel = (r) => {
    if (r.a === r.b) return;
    const dup = t.rels.some((x) => x.t === r.t && ((x.a === r.a && x.b === r.b) || (r.t === "spouse" && x.a === r.b && x.b === r.a)));
    if (!dup) { t.rels.push(r); plan.rels.push(r); }
  };
  const makePlaceholder = (g, hint) => {
    const p = { id: newId(), name: "", gender: g || "", placeholder: true, hint, createdAt: now };
    addPerson(p); placeholders.push(p.id); return p.id;
  };

  // Connect `to` (new or chosen) to `from` by one step
  const link = (from, to, step, hintPrefix) => {
    if (step.s === "P") {
      const ps = parentsOf(t, from);
      if (!ps.includes(to) && ps.length >= 2) return `${firstName(t.people[from])} ke pehle se do mata-pita hain.`;
      addRel({ a: to, b: from, t: "parent" });
      // the other parent becomes this parent's spouse, and the parent of
      // brothers/sisters who so far had only that one parent
      const other = ps.find((x) => x !== to);
      if (other) {
        if (!spousesOf(t, to).length && !spousesOf(t, other).length) addRel({ a: to, b: other, t: "spouse" });
        if (shareChildren) for (const c of childrenOf(t, other)) if (c !== from && parentsOf(t, c).length === 1) addRel({ a: to, b: c, t: "parent" });
      } else {
        // if the new parent's spouse is already there, they are the other parent
        const sp = spousesOf(t, to);
        if (sp.length === 1 && !ps.includes(sp[0]) && parentsOf(t, from).length < 2) addRel({ a: sp[0], b: from, t: "parent" });
      }
    } else if (step.s === "C") {
      addRel({ a: from, b: to, t: "parent" });
      const sp = spousesOf(t, from);
      if (sp.length === 1 && parentsOf(t, to).length < 2) addRel({ a: sp[0], b: to, t: "parent" });
    } else if (step.s === "S") {
      addRel({ a: from, b: to, t: "spouse" });
      // a new wife/husband is usually the other parent of children who have only one
      if (shareChildren) for (const c of childrenOf(t, from)) if (parentsOf(t, c).length === 1) addRel({ a: to, b: c, t: "parent" });
    } else if (step.s === "B") {
      let ps = parentsOf(t, from);
      if (!ps.length) {
        // siblings need a shared parent: add "<name> ke Pita" as a placeholder
        const pid = makePlaceholder("M", `${hintPrefix} ke Pita`);
        addRel({ a: pid, b: from, t: "parent" });
        ps = [pid];
      }
      for (const p of ps) addRel({ a: p, b: to, t: "parent" });
    }
    return null;
  };

  let cur = anchorId;
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const isLast = i === steps.length - 1;
    const curName = i === 0 ? anchorName : `${anchorName} ke ${labelForSteps(steps.slice(0, i))}`;

    if (isLast) {
      const personData = {
        name: (person.name || "").trim(), gender: person.gender || step.g || "",
        born: person.born || "", died: person.died || "", place: person.place || "",
        bio: person.bio || "", photo: person.photo || "", nickname: person.nickname || "",
        occupation: person.occupation || "", education: person.education || "",
        married: person.married || "", native: person.native || "", title: person.title || "",
      };
      let id = existingId;
      if (id) {
        if (!t.people[id]) return { error: "Chuna hua vyakti nahi mila." };
        if (id === anchorId || path.includes(id)) return { error: "Koi khud se yeh rishta nahi rakh sakta." };
      } else {
        // Someone may already be in that place: a placeholder to fill in, or the
        // same real person added before. Ask instead of making a duplicate.
        const cands = neighbours(t, cur, step);
        const choice = choices[i];
        const label = labelForSteps(steps);
        const full = step.s === "P" && parentsOf(t, cur).length >= 2;
        if (cands.length && choice === undefined && !autoPick) {
          return {
            question: {
              step: i, final: true,
              prompt: `${curName} ke ${label} pehle se tree mein hain. Kya ${self ? "aap" : "yeh"} inmein se ${self ? "hain" : "hain"}?`,
              options: cands.map((x) => ({ id: x, name: displayName(t.people[x]), placeholder: !!t.people[x].placeholder })),
              allowNew: !full,
              newLabel: `Nahi, ${self ? "main" : "yeh"} alag ${label} ${self ? "hoon" : "hain"}`,
            },
          };
        }
        const pick = choice && choice !== "new" ? choice : autoPick ? cands.find((x) => t.people[x].placeholder) : null;
        if (pick) {
          if (!cands.includes(pick)) return { error: "Chuna hua vyakti is rishte mein fit nahi hota." };
          if (!t.people[pick].placeholder) return { sameAs: pick, path: [...path, pick] };
          // fill the empty card
          const patch = Object.fromEntries(Object.entries(personData).filter(([, v]) => v));
          t.people[pick] = { ...t.people[pick], ...patch, placeholder: !patch.name };
          plan.updates.push({ id: pick, patch });
          path.push(pick);
          return { plan, newId: pick, path, placeholders: placeholders.filter((x) => x !== pick), filled: pick };
        }
        if (full) return { error: `${curName} ke pehle se do mata-pita tree mein hain.` };
        id = newId();
        addPerson({ id, ...personData, placeholder: false, createdAt: now });
      }
      const err = link(cur, id, step, curName);
      if (err) return { error: err };
      path.push(id);
      return { plan, newId: id, path, placeholders };
    }

    const cands = neighbours(t, cur, step);
    const choice = choices[i];
    let next = null;
    if (choice && choice !== "new") {
      if (!cands.includes(choice)) return { error: "Chuna hua vyakti is rishte mein fit nahi hota." };
      next = choice;
    } else if (choice === "new" || !cands.length) {
      next = null;
    } else if ((cands.length === 1 && AUTO_PICK.has(step.s)) || autoPick) {
      next = cands[0];
    } else {
      const label = labelForSteps(steps.slice(0, i + 1));
      return {
        question: {
          step: i,
          prompt: `${anchorName} ke kaun se ${label}?`,
          options: cands.map((id) => ({ id, name: displayName(t.people[id]), placeholder: !!t.people[id].placeholder })),
          allowNew: true,
          newLabel: `Koi aur ${label} (abhi tree mein nahi)`,
        },
      };
    }
    if (!next) {
      const label = labelForSteps(steps.slice(0, i + 1));
      next = makePlaceholder(step.g, `${anchorName} ke ${label}`);
      const err = link(cur, next, step, curName);
      if (err) return { error: err };
    }
    path.push(next);
    cur = next;
  }
  return { error: "Kuch gadbad hui." };
}

// ---------------------------------------------------------------- naming

function shortestPath(t, from, to) {
  if (from === to) return [];
  const prev = new Map([[from, null]]);
  const queue = [from];
  while (queue.length) {
    const x = queue.shift();
    const nbs = [
      ...parentsOf(t, x).map((y) => [y, "P"]),
      ...childrenOf(t, x).map((y) => [y, "C"]),
      ...spousesOf(t, x).map((y) => [y, "S"]),
    ];
    for (const [y, s] of nbs) {
      if (prev.has(y)) continue;
      prev.set(y, [x, s]);
      if (y === to) {
        const out = []; let cur = to;
        while (prev.get(cur)) { const [p, step] = prev.get(cur); out.unshift({ s: step, id: cur }); cur = p; }
        return out;
      }
      queue.push(y);
    }
  }
  return null;
}

/** P then C (to a different child) is a sibling step. */
function compress(t, from, path) {
  const out = [];
  let prevId = from;
  for (let i = 0; i < path.length; i++) {
    const a = path[i], b = path[i + 1];
    if (a.s === "P" && b && b.s === "C" && b.id !== prevId) {
      out.push({ s: "B", id: b.id }); prevId = b.id; i++;
    } else { out.push(a); prevId = a.id; }
  }
  return out;
}

function yearOf(p) { const m = /(\d{4})/.exec(p?.born || ""); return m ? +m[1] : null; }
function olderThan(t, a, b) {
  const ya = yearOf(t.people[a]), yb = yearOf(t.people[b]);
  if (ya == null || yb == null || ya === yb) return null;
  return ya < yb;
}

const W = (g, m, f, n) => (g === "M" ? m : g === "F" ? f : n || `${m}/${f}`);
const HOP = {
  P: (g) => W(g, "Pita", "Mata", "Mata-Pita"),
  C: (g) => W(g, "Beta", "Beti", "Santaan"),
  S: (g) => W(g, "Pati", "Patni", "Jeevan-saathi"),
  B: (g) => W(g, "Bhai", "Behen", "Bhai-Behen"),
};
const KE = (g) => (g === "F" ? "ki" : "ke");

/**
 * Hindi word for "who is `to` to `from`", e.g. { word: "Chacha", path: [...] }.
 * Falls back to a chain like "Mama ki Beti ke Pati".
 */
export function relationBetween(t, from, to) {
  if (!t.people[from] || !t.people[to]) return null;
  if (from === to) return { word: "Aap khud", path: [] };
  const raw = shortestPath(t, from, to);
  if (!raw) return null;
  const p = compress(t, from, raw);
  const sig = p.map((x) => x.s).join("");
  const g = p.map((x) => genderOf(t, x.id));
  const gt = g[g.length - 1];
  const ids = p.map((x) => x.id);
  const fromG = genderOf(t, from);
  let word = null;

  switch (sig) {
    case "P": case "C": case "S": case "B": word = HOP[sig](gt); break;
    case "PP": word = g[0] === "F" ? W(gt, "Nana", "Nani") : W(gt, "Dada", "Dadi"); break;
    case "PPP": word = g[0] === "F" ? W(gt, "Parnana", "Parnani") : W(gt, "Pardada", "Pardadi"); break;
    case "CC": word = g[0] === "F" ? W(gt, "Naati", "Naatin") : W(gt, "Pota", "Poti"); break;
    case "CCC": word = W(gt, "Parpota", "Parpoti"); break;
    case "PB": {
      if (g[0] === "F") word = W(gt, "Mama", "Mausi");
      else if (gt === "M") { const o = olderThan(t, ids[1], ids[0]); word = o === true ? "Tau" : o === false ? "Chacha" : "Chacha / Tau"; }
      else word = W(gt, "Chacha", "Bua");
      break;
    }
    case "PBS": {
      const sideF = g[0] === "F", sibG = g[1];
      if (sideF) word = sibG === "F" ? "Mausa" : "Mami";
      else if (sibG === "F") word = "Phupha";
      else { const o = olderThan(t, ids[1], ids[0]); word = o === true ? "Taai" : o === false ? "Chachi" : "Chachi / Taai"; }
      break;
    }
    case "PBC": {
      const pre = g[0] === "F" ? (g[1] === "F" ? "Mauser" : "Mamer") : (g[1] === "F" ? "Phupher" : "Chacher");
      word = gt === "F" ? `${pre}i Behen` : `${pre}a Bhai`;
      break;
    }
    case "BC": word = g[0] === "F" ? W(gt, "Bhanja", "Bhanji") : W(gt, "Bhatija", "Bhatiji"); break;
    case "BS": word = g[0] === "F" ? "Jija" : "Bhabhi"; break;
    case "CS": word = g[0] === "F" ? "Damad" : "Bahu"; break;
    case "SP": word = W(gt, "Sasur", "Saas"); break;
    case "SB": {
      if (g[0] === "F" || fromG === "M") word = W(gt, "Saala", "Saali");
      else if (gt === "M") { const o = olderThan(t, ids[1], ids[0]); word = o === true ? "Jeth" : o === false ? "Devar" : "Devar / Jeth"; }
      else word = "Nanad";
      break;
    }
    case "SBS": {
      if (g[0] === "F" || fromG === "M") word = g[1] === "F" ? "Saadhu" : "Salhaj";
      else if (g[1] === "F") word = "Nandoi";
      else { const o = olderThan(t, ids[1], ids[0]); word = o === true ? "Jethani" : o === false ? "Devrani" : "Devrani / Jethani"; }
      break;
    }
    case "PS": word = W(gt, "Sautele Pita", "Sauteli Mata"); break;
    case "SC": word = W(gt, "Sautela Beta", "Sauteli Beti"); break;
    case "PPB": {
      if (g[0] === "F") word = W(gt, "Nana (Nana ke bhai)", "Nani (Nana ki behen)");
      else if (gt === "F") word = "Bua Dadi";
      else { const o = olderThan(t, ids[2], ids[1]); word = o === true ? "Bade Dada" : o === false ? "Chhote Dada" : "Dada (Dada ke bhai)"; }
      break;
    }
    case "PPBS": word = g[0] === "F" ? W(gt, "Nana", "Nani") : g[2] === "F" ? "Phupha Dada" : "Dadi (Dada ke bhai ki patni)"; break;
    case "PPBC": word = g[0] === "F" ? W(gt, "Mama (Mummy ke cousin)", "Mausi (Mummy ki cousin)") : W(gt, "Chacha (Papa ke cousin)", "Bua (Papa ki cousin)"); break;
    case "PPBCC": word = W(gt, "Bhai (Papa ke cousin ka beta)", "Behen (Papa ke cousin ki beti)"); break;
    case "SPB": word = g[1] === "F" ? W(gt, "Mama Sasur", "Mausi Saas") : W(gt, "Chacha Sasur", "Bua Saas"); break;
    case "CSP": word = W(gt, "Samdhi", "Samdhan"); break;
    case "BCC": word = W(gt, "Bhai/Behen ka Pota", "Bhai/Behen ki Poti"); break;
    default: break;
  }

  if (!word) {
    // chain: "Mama ki Beti ke Pati"
    // Hindi "ka/ke/ki" agrees with the thing possessed: "Mama ki Beti ke Pati"
    const parts = p.map((x, i) => {
      const hop = HOP[x.s](g[i]);
      return i === 0 ? hop : `${KE(g[i])} ${hop}`;
    });
    word = parts.join(" ").replace(/^(\S)/, (c) => c.toUpperCase());
  }
  // path: every person on the way (for highlighting); short: siblings joined (for display)
  return { word, path: [from, ...raw.map((x) => x.id)], short: [from, ...ids], sig };
}
