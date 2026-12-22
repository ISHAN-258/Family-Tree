// Server side of the tree API, independent of Vercel so it can be tested.
// Storage is any object with { get(id), create(doc), replace(id, version, doc) }.

import crypto from "node:crypto";
import { applyOp, emptyTree, OpError } from "../src/model/ops.js";

const hash = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
const strip = (doc) => { if (!doc) return doc; const { _id, adminHash, ...rest } = doc; return rest; };

export function treeService(store, { now = () => Date.now() } = {}) {
  return {
    async get(id) {
      if (!/^[\w-]{6,40}$/.test(String(id || ""))) throw new OpError("Galat tree link.");
      const doc = await store.get(id);
      if (!doc) throw Object.assign(new OpError("Yeh tree nahi mila. Link check karein."), { status: 404 });
      return strip(doc);
    },

    async create({ name, person }) {
      const id = crypto.randomBytes(6).toString("base64url");
      const adminKey = crypto.randomBytes(18).toString("base64url");
      let tree = emptyTree(id, name);
      if (person?.name) {
        tree = applyOp(tree, { type: "batch", people: [{ ...person, id: person.id || "p_first" }], rels: [] }, { now: now() });
      }
      await store.create({ ...tree, version: 1, adminHash: hash(adminKey) });
      return { tree: strip({ ...tree, version: 1 }), adminKey };
    },

    async op(id, op, adminKey) {
      for (let attempt = 0; attempt < 4; attempt++) {
        const doc = await store.get(id);
        if (!doc) throw Object.assign(new OpError("Yeh tree nahi mila."), { status: 404 });
        const isAdmin = !!adminKey && hash(adminKey) === doc.adminHash;
        const next = applyOp(strip(doc), op, { isAdmin, now: now() });
        const saved = { ...next, version: (doc.version || 0) + 1, adminHash: doc.adminHash };
        if (await store.replace(id, doc.version || 0, saved)) return { tree: strip(saved), isAdmin };
      }
      throw new OpError("Kai log ek saath badlaav kar rahe hain. Ek baar phir try karein.");
    },

    async checkAdmin(id, adminKey) {
      const doc = await store.get(id);
      return !!doc && !!adminKey && hash(adminKey) === doc.adminHash;
    },
  };
}

/** In-memory store (tests, local dev without MongoDB). */
export function memoryStore() {
  const m = new Map();
  return {
    async get(id) { const d = m.get(id); return d ? structuredClone(d) : null; },
    async create(doc) { m.set(doc.id, structuredClone(doc)); },
    async replace(id, version, doc) {
      const cur = m.get(id);
      if (!cur || (cur.version || 0) !== version) return false;
      m.set(id, structuredClone(doc)); return true;
    },
  };
}

/** MongoDB store: one document per tree in the `trees` collection. */
export function mongoStore(getDb) {
  const col = async () => {
    const c = (await getDb()).collection("trees");
    if (!col.indexed) { await c.createIndex({ id: 1 }, { unique: true }); col.indexed = true; }
    return c;
  };
  return {
    async get(id) { return (await col()).findOne({ id }); },
    async create(doc) { await (await col()).insertOne(doc); },
    async replace(id, version, doc) {
      const { _id, ...rest } = doc;
      const r = await (await col()).replaceOne({ id, version }, rest);
      return r.matchedCount === 1;
    },
  };
}
