// GET  /api/tree?id=...                          -> { tree, isAdmin }
// POST /api/tree { action: "create", name, person } (login needed)
// POST /api/tree { action: "op", id, op }        (anyone with the link; admin ops, and changing a card somebody else filled, need an admin login)
// POST /api/tree { action: "mine" }               -> { trees }
// POST /api/tree { action: "addAdmin", id, email }
import { treeService, mongoStore } from "../server/treeService.js";
import { authService, mongoUsers, bearer } from "../server/auth.js";
import { mongoPhotos } from "../server/photos.js";
import { getDb, hasDb } from "./_db.js";
import { withLog } from "../server/log.js";
import { OpError } from "../src/model/ops.js";

const svc = treeService(mongoStore(getDb), { photos: mongoPhotos(getDb) });
const auth = authService(mongoUsers(getDb));
const hits = new Map();

function limited(req) {
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0] || "x";
  const now = Date.now();
  const h = (hits.get(ip) || []).filter((t) => now - t < 10 * 60_000);
  h.push(now); hits.set(ip, h);
  return h.length > 150;
}

export default withLog("tree", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!hasDb()) return res.status(503).json({ error: "Database set nahi hai (MONGODB_URI)." });
  try {
    const user = await auth.fromToken(bearer(req));
    const adminKey = req.headers["x-admin-key"], editKey = req.headers["x-edit-key"];
    if (req.method === "GET") return res.status(200).json(await svc.get(req.query.id, user, adminKey, editKey));
    if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
    if (limited(req)) return res.status(429).json({ error: "Bahut saare badlaav. Thodi der baad try karein." });
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    switch (body.action) {
      case "create": return res.status(201).json(await svc.create({ name: body.name, person: body.person }, user));
      case "op": return res.status(200).json(await svc.op(body.id, body.op, user, adminKey, editKey));
      case "mine": return res.status(200).json({ trees: await svc.mine(user) });
      case "addAdmin": return res.status(200).json(await svc.addAdmin(body.id, user, await auth.byEmail(body.email)));
      default: return res.status(400).json({ error: "Anjaan request." });
    }
  } catch (e) {
    if (e instanceof OpError) return res.status(e.status || 400).json({ error: e.message });
    console.error(e);
    return res.status(500).json({ error: "Server mein dikkat. Thodi der baad try karein." });
  }
});
