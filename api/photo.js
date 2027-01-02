// GET /api/photo?id=...  -> one picture from a tree. The id is a 128-bit hash, known only to people who have the tree.
import { mongoPhotos, readPhoto } from "../server/photos.js";
import { getDb, hasDb } from "./_db.js";
import { withLog } from "../server/log.js";

const photos = mongoPhotos(getDb);

export default withLog("photo", async (req, res) => {
  const id = String(req.query?.id || "");
  res.setHeader("Cache-Control", "no-store");
  if (!hasDb() || req.method !== "GET" || !/^[a-f0-9]{32}$/.test(id)) return res.status(404).end();
  try {
    const p = readPhoto(await photos.get(id));
    if (!p) return res.status(404).end();
    res.setHeader("Content-Type", p.type);
    res.setHeader("Cache-Control", "private, max-age=86400");
    return res.status(200).send(p.bytes);
  } catch (e) { console.error(e); return res.status(500).end(); }
});
