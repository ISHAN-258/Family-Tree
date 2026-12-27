// The whole tree as one picture, to print and hang on the wall. Drawn on this device; nothing is uploaded.
import { layoutTree } from "./model/layout.js";
import { displayName } from "./model/graph.js";
import { familyStats } from "./model/stats.js";

const LOOK = {
  raat: { bg: "#18234d", dot: "rgba(242,207,126,.13)", title: "#f2cf7e", text: "#f6efdf", sub: "#c9c0aa", bark: "#8a5a2b", leaf: "#6f9f5c", ring: "#e0a526", m: "#2e3d78", f: "#7b2f45", ink: "#fff4d8", frame: "#e0a526" },
  kaagaz: { bg: "#ffffff", dot: "rgba(24,35,77,.05)", title: "#18234d", text: "#1d2233", sub: "#5b6075", bark: "#8a5a2b", leaf: "#5f8f4e", ring: "#b07c10", m: "#dfe4f5", f: "#f6dfe3", ink: "#18234d", frame: "#18234d" },
};
const image = (src) => new Promise((ok) => { if (!src) return ok(null); const i = new Image(); if (!src.startsWith("data:")) { i.crossOrigin = "anonymous"; i.referrerPolicy = "no-referrer"; } i.onload = () => ok(i); i.onerror = () => ok(null); setTimeout(() => ok(null), 6000); i.src = src; });
function lines(g, text, width, max) {
  const out = []; let cur = "";
  for (const w of text.split(/\s+/)) { const t = cur ? `${cur} ${w}` : w; if (g.measureText(t).width <= width || !cur) cur = t; else { out.push(cur); cur = w; } }
  out.push(cur); if (out.length > max) { out.length = max; out[max - 1] += "…"; }
  return out;
}

export async function drawPoster(tree, look = "raat", { maxSide = 7000, maxArea = 32e6 } = {}) {
  const c = LOOK[look] || LOOK.raat, L = layoutTree(tree), b = L.bounds, side = 130, head = 250, foot = 120;
  await Promise.all(["64px 'Yatra One'", "600 20px Mukta", "400 18px Mukta"].map((f) => document.fonts?.load(f, tree.name + "अ").catch(() => {})));
  const w = Math.max(1500, b.maxX - b.minX + side * 2), h = Math.max(w / 1.6, b.maxY - b.minY + head + foot + 60);
  // phones refuse very large pictures, so the size is kept within limits
  const k = Math.min(2, maxSide / Math.max(w, h), Math.sqrt(maxArea / (w * h)));
  const cv = Object.assign(document.createElement("canvas"), { width: Math.round(w * k), height: Math.round(h * k) }), g = cv.getContext("2d");
  if (!g) throw new Error("Is phone par poster nahi ban paya.");
  g.scale(k, k); g.fillStyle = c.bg; g.fillRect(0, 0, w, h);
  g.fillStyle = c.dot; for (let y = 24; y < h; y += 24) for (let x = 24; x < w; x += 24) g.fillRect(x, y, 2, 2);
  g.strokeStyle = c.frame; g.lineWidth = 5; g.strokeRect(34, 34, w - 68, h - 68); g.lineWidth = 1.5; g.strokeRect(46, 46, w - 92, h - 92);
  g.textAlign = "center"; g.fillStyle = c.title; let size = 88; do g.font = `400 ${size}px 'Yatra One', Mukta, serif`; while (g.measureText(tree.name).width > w - 220 && (size -= 4) > 30); g.fillText(tree.name, w / 2, 165);
  const s = familyStats(tree); g.fillStyle = c.sub; g.font = "400 28px Mukta, sans-serif"; g.fillText(`${s.people} log, ${s.generations} pidhiyan`, w / 2, 212);
  g.fillText("Parivar Vriksh", w / 2, h - 78);
  g.save(); g.translate(w / 2 - (b.minX + b.maxX) / 2, head + (h - head - foot - (b.maxY - b.minY)) / 2 - b.minY);
  const curve = (e) => { const sx = e.from.x, sy = e.from.y, cx = e.to.x, cy = e.to.y + 6, dy = cy - sy; g.beginPath(); g.moveTo(sx, sy); g.bezierCurveTo(sx, sy + dy * .62, cx, cy - dy * .62, cx, cy); g.stroke(); return [(sx + cx) / 2, (sy + cy) / 2]; };
  g.lineCap = "round"; g.strokeStyle = c.bark;
  L.branches.forEach((e, i) => { g.lineWidth = Math.max(2.5, 9 - (e.gen - 1) * 1.6); const [x, y] = curve(e); g.save(); g.translate(x, y); g.rotate(i % 2 ? 2.4 : .7); g.fillStyle = c.leaf; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(6, -7, 16, -7, 22, 0); g.bezierCurveTo(16, 7, 6, 7, 0, 0); g.fill(); g.restore(); });
  g.setLineDash([6, 8]); g.lineWidth = 2.5; L.cross.forEach(curve); g.setLineDash([]);
  g.strokeStyle = c.ring; g.lineWidth = 4; for (const l of L.spouseLinks) { g.beginPath(); g.moveTo(l.x1 + 46, l.y + 52); g.lineTo(l.x2 - 46, l.y + 52); g.stroke(); g.fillStyle = c.ring; g.beginPath(); g.arc((l.x1 + l.x2) / 2, l.y + 52, 7, 0, 7); g.fill(); }
  const pics = await Promise.all(L.nodes.map((n) => image(tree.people[n.id].photo)));
  L.nodes.forEach((n, i) => {
    const p = tree.people[n.id], cy = n.y + 52, r = 46, late = p.title === "Late" || p.died;
    g.save(); g.beginPath(); g.arc(n.x, cy, r, 0, 7); g.fillStyle = p.placeholder ? c.bg : p.gender === "F" ? c.f : c.m; g.fill();
    const im = pics[i];
    if (im) { g.clip(); const z = Math.max(92 / im.width, 92 / im.height); if (late) g.filter = "grayscale(1)"; g.drawImage(im, n.x - im.width * z / 2, cy - im.height * z / 2, im.width * z, im.height * z); g.filter = "none"; }
    else { g.fillStyle = c.ink; g.font = "600 32px Mukta, sans-serif"; g.fillText(p.placeholder ? "?" : displayName(p).split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase(), n.x, cy + 11); }
    g.restore(); g.beginPath(); g.arc(n.x, cy, r, 0, 7); g.strokeStyle = c.ring; g.lineWidth = 4; if (p.placeholder) g.setLineDash([6, 6]); g.stroke(); g.setLineDash([]);
    g.fillStyle = c.text; g.font = "600 18px Mukta, sans-serif"; const ls = lines(g, p.placeholder ? p.hint || "Naam pata nahi" : displayName(p), 138, 2); ls.forEach((t, j) => g.fillText(t, n.x, n.y + 126 + j * 20));
    const y1 = /\d{4}/.exec(p.born || "")?.[0], y2 = /\d{4}/.exec(p.died || "")?.[0], sub = late ? (y1 || y2 ? `${y1 || ""} – ${y2 || ""}` : "Late") : y1 || ""; g.fillStyle = c.sub; g.font = "400 15px Mukta, sans-serif"; if (sub) g.fillText(sub, n.x, n.y + 126 + ls.length * 20);
  });
  g.restore();
  return new Promise((ok, no) => { try { cv.toBlob((x) => (x ? ok(x) : no(new Error("Poster nahi ban paya."))), "image/png"); } catch { no(new Error("Ek photo ki wajah se poster nahi ban paya.")); } });
}
