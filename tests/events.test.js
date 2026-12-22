import { describe, it, expect } from "vitest";
import { upcomingEvents, ageOf, isLate } from "../src/model/events.js";

const T = (people, rels = []) => ({ people: Object.fromEntries(people.map((p) => [p.id, p])), rels });
const today = new Date(2026, 11, 23); // 23 Dec 2026

describe("events", () => {
  it("finds today's birthday, a couple's anniversary once, and punyatithi", () => {
    const t = T([
      { id: "a", name: "Sunita", born: "1976-12-23", married: "2001-12-25" },
      { id: "b", name: "Rangeshwar", born: "1972", married: "2001-12-25" },
      { id: "c", name: "Shrawan", born: "1945-03-02", died: "2019-12-30", title: "Late" },
      { id: "d", name: "", placeholder: true, born: "1990-12-23" },
    ], [{ a: "a", b: "b", t: "spouse" }]);
    const ev = upcomingEvents(t, { today });
    expect(ev.map((e) => e.type)).toEqual(["birthday", "anniversary", "punyatithi"]);
    expect(ev[0]).toMatchObject({ ids: ["a"], days: 0, years: 50 });
    expect(ev[1]).toMatchObject({ days: 2, years: 25 });
    expect(ev[1].ids.sort()).toEqual(["a", "b"]);
    expect(ev[2]).toMatchObject({ ids: ["c"], days: 7, years: 7 });
    expect(upcomingEvents(t, { today, withinDays: 0 }).length).toBe(1);
  });

  it("ages: now, or at death; a birth year alone is enough", () => {
    expect(ageOf({ born: "1976-12-24" }, today)).toBe(49);
    expect(ageOf({ born: "1976" }, today)).toBe(50);
    expect(ageOf({ born: "1945-03-02", died: "2019-12-30" }, today)).toBe(74);
    expect(ageOf({}, today)).toBe(null);
    expect(isLate({ title: "Late" })).toBe(true);
  });
});
