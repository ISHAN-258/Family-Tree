// Birthdays, wedding anniversaries and punyatithi (death anniversaries),
// from whatever dates people filled in. Only full dates (YYYY-MM-DD) give a
// day; a year alone still gives ages.

import { spousesOf } from "./graph.js";

const FULL = /^(\d{4})-(\d{2})-(\d{2})$/;
const year = (s) => { const m = /(\d{4})/.exec(s || ""); return m ? +m[1] : null; };

export const isLate = (p) => !!p && (p.title === "Late" || !!p.died);

/** Age now, or age at death. null if no birth year. */
export function ageOf(p, today = new Date()) {
  const b = FULL.exec(p?.born || "");
  const by = year(p?.born);
  if (by == null) return null;
  const end = isLate(p) ? (FULL.exec(p.died || "") ? new Date(p.died) : year(p.died) ? new Date(year(p.died), 6, 1) : null) : today;
  if (!end) return null;
  let a = end.getFullYear() - by;
  if (b && (end.getMonth() + 1 < +b[2] || (end.getMonth() + 1 === +b[2] && end.getDate() < +b[3]))) a--;
  return a >= 0 && a < 130 ? a : null;
}

/** Years since someone passed away. */
export function yearsSince(dateStr, today = new Date()) {
  const y = year(dateStr);
  return y == null ? null : Math.max(0, today.getFullYear() - y);
}

function nextOccurrence(mm, dd, today) {
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let d = new Date(t.getFullYear(), mm - 1, dd);
  if (d < t) d = new Date(t.getFullYear() + 1, mm - 1, dd);
  return { date: d, days: Math.round((d - t) / 864e5) };
}

/**
 * Upcoming events within `withinDays` (0 = only today), soonest first:
 * { type: "birthday"|"anniversary"|"punyatithi", ids, date, days, years }
 */
export function upcomingEvents(tree, { today = new Date(), withinDays = 30 } = {}) {
  const out = [];
  const seenCouples = new Set();
  for (const p of Object.values(tree.people)) {
    if (p.placeholder) continue;
    const b = FULL.exec(p.born || "");
    if (b && !isLate(p)) {
      const n = nextOccurrence(+b[2], +b[3], today);
      out.push({ type: "birthday", ids: [p.id], ...n, years: n.date.getFullYear() - +b[1] });
    }
    const d = FULL.exec(p.died || "");
    if (d) {
      const n = nextOccurrence(+d[2], +d[3], today);
      out.push({ type: "punyatithi", ids: [p.id], ...n, years: n.date.getFullYear() - +d[1] });
    }
    const m = FULL.exec(p.married || "");
    if (m) {
      const sp = spousesOf(tree, p.id).find((s) => !tree.people[s].placeholder) || null;
      const key = [p.id, sp].filter(Boolean).sort().join("+");
      if (seenCouples.has(key)) continue;
      seenCouples.add(key);
      // skip if one of them has passed away (anniversaries are for living couples)
      if (isLate(p) || (sp && isLate(tree.people[sp]))) continue;
      const n = nextOccurrence(+m[2], +m[3], today);
      out.push({ type: "anniversary", ids: sp ? [p.id, sp] : [p.id], ...n, years: n.date.getFullYear() - +m[1] });
    }
  }
  return out.filter((e) => e.days <= withinDays && e.years >= 0).sort((a, b) => a.days - b.days || a.type.localeCompare(b.type));
}
