import { hasDb } from "./_db.js";
export default function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ ok: true, db: hasDb() });
}
