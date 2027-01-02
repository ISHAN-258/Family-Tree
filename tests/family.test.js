import { test } from "vitest"; import assert from "node:assert/strict";
import { sampleTree } from "../src/model/sample.js"; import { applyOp } from "../src/model/ops.js"; import { makeQuiz } from "../src/model/quiz.js"; import { relationBetween } from "../src/model/relations.js"; import { familyStats } from "../src/model/stats.js"; import { familyCalendar } from "../src/model/calendar.js";
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
test("quiz: right answer is always there once, options are of one gender and all different", () => {
  const t = sampleTree();
  for (let k = 1; k < 60; k++) for (const q of makeQuiz(t, { rnd: seeded(k * 991) })) { assert.equal(q.options.length, 4); assert.equal(new Set(q.options).size, 4); assert.equal(q.options.filter((o) => o === q.word).length, 1); assert.equal(relationBetween(t, q.from, q.to).word, q.word); }
  const q = makeQuiz(t, { rnd: seeded(5) }); assert.equal(q.length, 8); assert.ok(new Set(q.map((x) => x.word)).size >= 7);
  assert.deepEqual(makeQuiz({ people: {}, rels: [] }), []);
});
test("stories: added by anyone, kept through edits and merges, removed only by admin", () => {
  let t = sampleTree(); t = applyOp(t, { type: "addStory", id: "d3", text: "Subah char baje uth jaate the", by: "Arjun" }, { now: 1 });
  t = applyOp(t, { type: "addStory", id: "d3", text: "Subah char baje uth jaate the" }); assert.equal(t.people.d3.stories.length, 1);
  t = applyOp(t, { type: "update", id: "d3", patch: { place: "Ajmer", stories: [] } }, { isAdmin: true }); assert.equal(t.people.d3.stories.length, 1); assert.equal(t.people.d3.place, "Ajmer");
  const s = t.people.d3.stories[0]; assert.throws(() => applyOp(t, { type: "removeStory", id: "d3", story: s.id })); assert.equal(applyOp(t, { type: "removeStory", id: "d3", story: s.id }, { isAdmin: true }).people.d3.stories.length, 0);
  assert.throws(() => applyOp(t, { type: "addStory", id: "d3", text: " " })); assert.equal(applyOp(t, { type: "addStory", id: "d4", text: "x".repeat(5000) }).people.d4.stories[0].text.length, 600);
  t = applyOp(t, { type: "batch", people: [{ id: "zz", name: "Naya", stories: [{ id: "a", text: "<b>" }] }], rels: [] }); assert.equal(t.people.zz.stories, undefined);
  let m = sampleTree(); for (let i = 0; i < 30; i++) m = applyOp(m, { type: "addStory", id: "d3", text: `yaad ${i}` }); assert.throws(() => applyOp(m, { type: "addStory", id: "d3", text: "ek aur" }));
});
test("numbers", () => { const s = familyStats(sampleTree(), new Date(2026, 11, 28)); assert.deepEqual([s.people, s.generations, s.couples, s.eldest.p.id, s.youngest.p.id], [14, 4, 5, "d1", "d14"]); assert.equal(familyStats({ people: {}, rels: [] }).generations, 0); });
test("calendar repeats every year and keeps lines short", () => {
  const c = familyCalendar(sampleTree(), (e) => `${e.type}, ${"बहुत लंबा नाम ".repeat(6)}`, new Date(2026, 11, 28));
  assert.equal(c.match(/BEGIN:VEVENT/g).length, 14); assert.equal(c.match(/RRULE:FREQ=YEARLY/g).length, 14); for (const l of c.split("\r\n")) assert.ok(new TextEncoder().encode(l).length <= 75);
});
