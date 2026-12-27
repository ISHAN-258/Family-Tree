// "Rishte ka khel": questions made from the family's own tree.
import { relationBetween } from "./relations.js";

// what each word can be confused with; wrong answers come from here, in the right gender
const M = ["Chacha", "Tau", "Mama", "Mausa", "Phupha", "Dada", "Nana", "Jija", "Saala", "Devar", "Jeth", "Sasur", "Damad", "Bhatija", "Bhanja", "Pota", "Naati", "Samdhi", "Nandoi", "Chachera Bhai", "Mamera Bhai", "Mausera Bhai", "Phuphera Bhai"];
const F = ["Chachi", "Taai", "Mami", "Mausi", "Bua", "Dadi", "Nani", "Bhabhi", "Saali", "Nanad", "Saas", "Bahu", "Bhatiji", "Bhanji", "Poti", "Naatin", "Samdhan", "Devrani", "Jethani", "Chacheri Behen", "Mameri Behen", "Mauseri Behen", "Phupheri Behen"];
const EASY = new Set(["P", "C", "S", "B"]);
const shuffle = (a, rnd) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** [{ from, to, word, options, path, short }]; each question asks a different word where the family allows it. */
export function makeQuiz(tree, { count = 8, rnd = Math.random, max = 6000 } = {}) {
  const ids = Object.values(tree.people).filter((p) => !p.placeholder && p.name && p.gender).map((p) => p.id);
  const pairs = [];
  for (const a of shuffle(ids, rnd)) for (const b of shuffle(ids, rnd)) if (a !== b && pairs.length < max) pairs.push([a, b]);
  const byWord = new Map(); let looked = 0;
  for (const [from, to] of shuffle(pairs, rnd)) {
    if (++looked > 1500) break;
    const r = relationBetween(tree, from, to);
    if (!r || EASY.has(r.sig)) continue;
    const pool = tree.people[to].gender === "F" ? F : M;
    if (!pool.includes(r.word)) continue;                          // unsure ("Chacha / Tau") or long chains are not fair questions
    const list = byWord.get(r.word) || []; if (list.length < 3) list.push({ from, to, ...r, pool }); byWord.set(r.word, list);
  }
  const out = [], words = shuffle([...byWord.keys()], rnd);
  for (let round = 0; round < 3 && out.length < count; round++) for (const w of words) { const q = byWord.get(w)[round]; if (q && out.length < count) out.push(q); }
  return out.map(({ from, to, word, path, short, pool }) => ({ from, to, word, path, short, options: shuffle([word, ...shuffle(pool.filter((x) => x !== word), rnd).slice(0, 3)], rnd) }));
}
export const quizVerdict = (right, of) => (right === of ? "Rishton ke ustad" : right >= of * .75 ? "Shaadi mein sabko pehchaan lenge" : right >= of * .5 ? "Dadi se thoda aur seekhiye" : "Agli shaadi se pehle taiyari kariye");
