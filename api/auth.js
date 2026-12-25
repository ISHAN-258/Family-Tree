// POST /api/auth { action: "signup", name, email, password } | { action: "login", email, password } | { action: "me" }
import { authService, mongoUsers, bearer } from "../server/auth.js";
import { getDb, hasDb } from "./_db.js";
import { withLog } from "../server/log.js";
import { blocked, wrong } from "../server/tries.js";

const auth = authService(mongoUsers(getDb));
const tries = new Map();
let ix = false;

export default withLog("auth", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!hasDb()) return res.status(503).json({ error: "Database set nahi hai (MONGODB_URI)." });
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  let body = req.body || {};
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { return res.status(400).json({ error: "Galat request." }); } }
  if (!body || typeof body !== "object") return res.status(400).json({ error: "Galat request." });
  try {
    if (body.action === "me") {
      const user = await auth.fromToken(bearer(req));
      return user ? res.status(200).json({ user }) : res.status(401).json({ error: "Login khatam ho gaya." });
    }
    const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0] || "x";
    const t = (tries.get(ip) || []).filter((x) => Date.now() - x < 15 * 60_000);
    if (t.length >= 15) return res.status(429).json({ error: "Bahut baar koshish hui. 15 minute baad try kariye." });
    // guesses against one account from many addresses
    const acct = "a:" + String(body.email || "").trim().toLowerCase().slice(0, 254), at = (tries.get(acct) || []).filter((x) => Date.now() - x < 15 * 60_000);
    if (body.action === "login" && at.length >= 30) return res.status(429).json({ error: "Bahut baar koshish hui. 15 minute baad try kariye." });
    if (tries.size > 5000) tries.clear();
    at.push(Date.now()); tries.set(acct, at);
    t.push(Date.now()); tries.set(ip, t);
    if (body.action === "signup") return res.status(201).json(await auth.signup(body));
    if (body.action === "login") {
      const db = await getDb(), email = acct.slice(2);
      if (!ix) { await db.collection("logintries").createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 }).catch(() => {}); ix = true; }
      if (await blocked(db, email)) return res.status(429).json({ error: "Bahut baar koshish hui. 15 minute baad try kariye." });
      try { return res.status(200).json(await auth.login(body)); }
      catch (e) { if (!e.code) await wrong(db, email).catch(() => {}); throw e; }
    }
    return res.status(400).json({ error: "Anjaan request." });
  } catch (e) {
    if (e.code === 11000) return res.status(400).json({ error: "Is email se account pehle se hai." });
    if (e instanceof Error && !e.code) return res.status(400).json({ error: e.message });
    console.error(e);
    return res.status(500).json({ error: "Server mein dikkat." });
  }
});
