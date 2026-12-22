// Also called once a day by a Vercel cron (vercel.json) so the free MongoDB
// cluster sees activity and is not paused for being idle.
import { hasDb, getDb } from "./_db.js";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  let dbOk = false;
  if (hasDb() && req.query?.ping) {
    try { await (await getDb()).command({ ping: 1 }); dbOk = true; } catch { dbOk = false; }
  }
  res.status(200).json({ ok: true, db: hasDb(), ...(req.query?.ping ? { dbOk } : {}) });
}
