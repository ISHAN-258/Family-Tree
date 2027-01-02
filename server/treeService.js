// Server side of the tree API, independent of Vercel so it can be tested.
// Trees are owned by logged-in admins; anyone with the link can view and add.
// A card that is already filled can be changed only by an admin or by the browser that filled it. That browser
// keeps a random key and sends it along; the tree stores just its hash, in `keys`.

import crypto from "node:crypto";
import { applyOp, emptyTree, OpError } from "../src/model/ops.js";
import { dropUnused, memoryPhotos, takeOut } from "./photos.js";

const hash = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");

/** What the browser sees: no internal fields, admins by name only. */
function publicTree(doc) {
  if (!doc) return doc;
  const { _id, adminHash, adminIds, keys, ...rest } = doc;
  return rest;
}

const goodKey = (k) => /^[\w-]{16,64}$/.test(String(k || ""));
const cardsOf = (doc, editKey) => {
  if (!goodKey(editKey)) return [];
  const h = hash(editKey).slice(0, 32);
  return Object.keys(doc.keys || {}).filter((id) => doc.keys[id] === h && doc.people?.[id]);
};

export function treeService(store, { now = () => Date.now(), photos = memoryPhotos() } = {}) {
  const isAdminOf = (doc, user, adminKey) =>
    (!!user && (doc.adminIds || []).includes(user.id)) || (!!adminKey && !!doc.adminHash && hash(adminKey) === doc.adminHash);

  return {
    async get(id, user, adminKey, editKey) {
      if (!/^[\w-]{6,40}$/.test(String(id || ""))) throw new OpError("Galat tree link.");
      const doc = await store.get(id);
      if (!doc) throw Object.assign(new OpError("Yeh tree nahi mila. Link check karein."), { status: 404 });
      return { tree: publicTree(doc), isAdmin: isAdminOf(doc, user, adminKey), mine: cardsOf(doc, editKey) };
    },

    async create({ name, person }, user) {
      if (!user) throw Object.assign(new OpError("Naya tree banane ke liye pehle login kariye."), { status: 401 });
      const id = crypto.randomBytes(6).toString("base64url");
      let tree = emptyTree(id, name);
      if (person?.name) tree = applyOp(tree, { type: "batch", people: [{ ...person, id: person.id || "p_first" }], rels: [] }, { now: now() });
      tree = { ...tree, people: await takeOut(photos, id, tree.people) };
      const doc = { ...tree, version: 1, adminIds: [user.id], admins: [{ name: user.name, owner: true }], ownerId: user.id };
      await store.create(doc);
      return { tree: publicTree(doc), isAdmin: true, mine: [] };
    },

    async op(id, op, user, adminKey, editKey) {
      for (let attempt = 0; attempt < 4; attempt++) {
        const doc = await store.get(id);
        if (!doc) throw Object.assign(new OpError("Yeh tree nahi mila."), { status: 404 });
        const isAdmin = isAdminOf(doc, user, adminKey);
        const { _id, adminHash, adminIds, admins, ownerId, version, keys: old, ...plain } = doc;
        const next = applyOp(plain, op, { isAdmin, mine: cardsOf(doc, editKey).includes(op?.id), now: now() });
        next.people = await takeOut(photos, id, next.people);
        // a card this visitor has just filled is theirs to correct later
        const keys = Object.fromEntries(Object.entries(old || {}).filter(([p]) => next.people[p]));
        if (!isAdmin && goodKey(editKey)) for (const [p, card] of Object.entries(next.people)) {
          if (card.placeholder || !card.name) continue;
          if (!plain.people[p] || plain.people[p].placeholder) keys[p] = hash(editKey).slice(0, 32);
        }
        const saved = { ...next, version: (version || 0) + 1, adminHash, adminIds, admins, ownerId, keys };
        if (await store.replace(id, version || 0, saved)) {
          await dropUnused(photos, id, plain.people, next.people).catch((e) => console.error(e));
          return { tree: publicTree(saved), isAdmin, mine: cardsOf(saved, editKey) };
        }
      }
      throw new OpError("Kai log ek saath badlaav kar rahe hain. Ek baar phir try karein.");
    },

    /** Trees this admin manages, newest first. */
    async mine(user) {
      if (!user) return [];
      const docs = await store.byAdmin(user.id);
      return docs.map((d) => ({ id: d.id, name: d.name, people: Object.keys(d.people || {}).length, updatedAt: d.updatedAt }))
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    },

    /** Owner adds another admin (who must have an account). */
    async addAdmin(id, user, other) {
      const doc = await store.get(id);
      if (!doc) throw new OpError("Yeh tree nahi mila.");
      if (!user || doc.ownerId !== user.id) throw new OpError("Sirf tree banane wale naye admin jod sakte hain.");
      if (!other) throw new OpError("Is email se koi account nahi mila. Pehle unse site par account banwaiye.");
      if ((doc.adminIds || []).includes(other.id)) return { tree: publicTree(doc), isAdmin: true };
      const saved = { ...doc, adminIds: [...(doc.adminIds || []), other.id], admins: [...(doc.admins || []), { name: other.name }], version: (doc.version || 0) + 1 };
      if (!(await store.replace(id, doc.version || 0, saved))) throw new OpError("Phir try kariye.");
      return { tree: publicTree(saved), isAdmin: true };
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
    async byAdmin(uid) { return [...m.values()].filter((d) => (d.adminIds || []).includes(uid)).map((d) => structuredClone(d)); },
  };
}

/** MongoDB store: one document per tree in the `trees` collection. */
export function mongoStore(getDb) {
  const col = async () => {
    const c = (await getDb()).collection("trees");
    if (!col.indexed) { await c.createIndex({ id: 1 }, { unique: true }); await c.createIndex({ adminIds: 1 }); col.indexed = true; }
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
    async byAdmin(uid) { return (await col()).find({ adminIds: uid }, { projection: { id: 1, name: 1, people: 1, updatedAt: 1 } }).toArray(); },
  };
}
