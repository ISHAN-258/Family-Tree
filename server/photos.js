// Photos live in their own collection, one document each. Inside the tree there is only a short address,
// so a big family never reaches MongoDB's limit of 16 MB for one document.
// A photo that no card uses any more is hidden at once and deleted after 8 days. Until then a tree restored
// from the daily backup still finds it:  db.treephotos.updateMany({ tree: "<id>" }, { $unset: { gone: 1 } })
import { createHash } from "node:crypto";

const KEEP_DAYS = 8;
const DATA = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;
export const photoUrl = (id) => `/api/photo?id=${id}`;
export const photoId = (src) => /^\/api\/photo\?id=([a-f0-9]{32})$/.exec(src || "")?.[1] || null;
const used = (people) => new Set(Object.values(people || {}).map((p) => photoId(p.photo)).filter(Boolean));

/** Move pictures out of the tree. Returns the people with short addresses in place of the data. */
export async function takeOut(store, treeId, people) {
  const out = { ...people };
  for (const [id, p] of Object.entries(people)) {
    if (!DATA.test(p.photo || "")) continue;
    const key = createHash("sha256").update(`${treeId}|${p.photo}`).digest("hex").slice(0, 32);
    await store.put({ _id: key, tree: treeId, data: p.photo });
    out[id] = { ...p, photo: photoUrl(key) };
  }
  return out;
}

/** After a change is saved: hide the photos it took out of use. */
export async function dropUnused(store, treeId, before, after) {
  const now = used(after), gone = [...used(before)].filter((k) => !now.has(k));
  if (gone.length) await store.hide(treeId, gone);
}

export function readPhoto(doc) {
  const m = doc && !doc.gone && DATA.exec(doc.data);
  return m ? { type: m[1], bytes: Buffer.from(m[2], "base64") } : null;
}

export function memoryPhotos() {
  const m = new Map();
  return {
    size: () => m.size,
    async put(d) { m.set(d._id, d); },
    async get(id) { return m.get(id) || null; },
    async hide(tree, ids) { for (const i of ids) if (m.get(i)?.tree === tree) m.set(i, { ...m.get(i), gone: new Date() }); },
  };
}

export function mongoPhotos(getDb) {
  const col = async () => {
    const c = (await getDb()).collection("treephotos");
    if (!col.ix) { await c.createIndex({ gone: 1 }, { expireAfterSeconds: KEEP_DAYS * 86400 }); await c.createIndex({ tree: 1 }); col.ix = true; }
    return c;
  };
  return {
    async put({ _id, ...d }) { await (await col()).updateOne({ _id }, { $set: d, $unset: { gone: 1 } }, { upsert: true }); },
    async get(id) { return (await col()).findOne({ _id: id }); },
    async hide(tree, ids) { await (await col()).updateMany({ _id: { $in: ids }, tree }, { $set: { gone: new Date() } }); },
  };
}
