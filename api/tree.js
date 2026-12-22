// GET  /api/tree?id=...                        -> { tree }
// POST /api/tree { action: "create", name, person } -> { tree, adminKey }
// POST /api/tree { action: "op", id, op }      -> { tree }   (admin key in X-Admin-Key)
import { treeService, mongoStore } from "../server/treeService.js";
import { getDb, hasDb } from "./_db.js";
import { OpError } from "../src/model/ops.js";

const svc = treeService(mongoStore(getDb));
const hits = new Map(); // simple per-IP limit for writes

function limited(req) {
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0] || "x";
  const now = Date.now();
  const h = (hits.get(ip) || []).filter((t) => now - t < 10 * 60_000);
  h.push(now); hits.set(ip, h);
  return h.length > 120;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!hasDb()) return res.status(503).json({ error: "Database set nahi hai (MONGODB_URI)." });
  try {
    if (req.method === "GET") {
      const tree = await svc.get(req.query.id);
      return res.status(200).json({ tree });
    }
    if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
    if (limited(req)) return res.status(429).json({ error: "Bahut saare badlaav. Thodi der baad try karein." });
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    if (body.action === "create") {
      const out = await svc.create({ name: body.name, person: body.person });
      return res.status(201).json(out);
    }
    if (body.action === "op") {
      const out = await svc.op(body.id, body.op, req.headers["x-admin-key"]);
      return res.status(200).json(out);
    }
    if (body.action === "checkAdmin") {
      return res.status(200).json({ isAdmin: await svc.checkAdmin(body.id, req.headers["x-admin-key"]) });
    }
    return res.status(400).json({ error: "Anjaan request." });
  } catch (e) {
    if (e instanceof OpError) return res.status(e.status || 400).json({ error: e.message });
    console.error(e);
    return res.status(500).json({ error: "Server mein dikkat. Thodi der baad try karein." });
  }
}
