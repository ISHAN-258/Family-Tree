// Also called once a day by a Vercel cron (vercel.json) so the free MongoDB
// cluster sees activity and is not paused for being idle.
// The same call saves a copy of all trees and accounts, once a day at most (server/backup.js).
import { hasDb, getDb } from "./_db.js";
import { dailyBackup } from "../server/backup.js";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  let dbOk = false, backup;
  if (hasDb() && req.query?.ping) {
    try { await (await getDb()).command({ ping: 1 }); dbOk = true; } catch { dbOk = false; }
    if (dbOk) backup = await dailyBackup(await getDb(), ["trees", "users", "treephotos"]).catch((e) => { console.error("backup failed:", e.message); return "failed"; });
  }
  res.status(200).json({ ok: true, db: hasDb(), ...(req.query?.ping ? { dbOk, backup } : {}) });
}
