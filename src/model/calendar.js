// Birthdays, anniversaries and punyatithi as a calendar file that repeats every year.
import { upcomingEvents } from "./events.js";
const esc = (s) => String(s).replace(/[\\,;]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
/** RFC 5545: lines are at most 75 bytes, longer ones continue after a space */
function fold(line) {
  const out = []; let cur = "", n = 0;
  for (const ch of line) { const b = new TextEncoder().encode(ch).length; if (n + b > 74) { out.push(cur); cur = " "; n = 1; } cur += ch; n += b; }
  return [...out, cur].join("\r\n");
}
export function familyCalendar(tree, textOf, today = new Date()) {
  const d8 = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Parivar Vriksh//HI", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${esc(tree.name)}`];
  for (const e of upcomingEvents(tree, { today, withinDays: 366 })) {
    const leap = e.date.getMonth() === 1 && e.date.getDate() === 29;
    lines.push("BEGIN:VEVENT", `UID:${e.type}-${e.ids.join("-")}@parivar-vriksh`, `DTSTAMP:${d8(today)}T000000Z`, `DTSTART;VALUE=DATE:${d8(e.date)}`, leap ? "RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1" : "RRULE:FREQ=YEARLY",
      `SUMMARY:${esc(textOf({ ...e, years: 0 }))}`, "TRANSP:TRANSPARENT", "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(textOf({ ...e, years: 0 }))}`, "TRIGGER:PT9H", "END:VALARM", "END:VEVENT");
  }
  return [...lines, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
