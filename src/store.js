// Talks to /api/tree when the server has a database; otherwise keeps the tree
// in this browser (local mode), so the app always works.

import { applyOp, emptyTree } from "./model/ops.js";

const ls = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

let modePromise = null;
export function getMode() {
  if (!modePromise) {
    modePromise = fetch("/api/health", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (j && j.db ? "cloud" : "local"))
      .catch(() => "local");
  }
  return modePromise;
}

export const adminKeyFor = (id) => ls.get(`pv:admin:${id}`);
export const meFor = (id) => ls.get(`pv:me:${id}`);
export const setMe = (id, personId) => (personId ? ls.set(`pv:me:${id}`, personId) : ls.del(`pv:me:${id}`));
export const recentTrees = () => ls.get("pv:recent", []);
function remember(tree) {
  const list = recentTrees().filter((x) => x.id !== tree.id);
  list.unshift({ id: tree.id, name: tree.name, at: Date.now() });
  ls.set("pv:recent", list.slice(0, 8));
}

async function api(body, id) {
  const headers = { "Content-Type": "application/json" };
  const key = id && adminKeyFor(id);
  if (key) headers["X-Admin-Key"] = key;
  const r = await fetch("/api/tree", { method: "POST", headers, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Server se jawab nahi aaya.");
  return j;
}

export async function loadTree(id) {
  if ((await getMode()) === "local") {
    const t = ls.get(`pv:tree:${id}`);
    if (!t) throw new Error("Yeh tree is device par nahi mila.");
    remember(t);
    return t;
  }
  const r = await fetch(`/api/tree?id=${encodeURIComponent(id)}`, { cache: "no-store" });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Tree load nahi hua.");
  remember(j.tree);
  return j.tree;
}

export async function createTree(name, person) {
  if ((await getMode()) === "local") {
    const id = Math.random().toString(36).slice(2, 10);
    let t = emptyTree(id, name);
    if (person?.name) t = applyOp(t, { type: "batch", people: [{ ...person, id: "p_first" }], rels: [] });
    ls.set(`pv:tree:${id}`, t);
    ls.set(`pv:admin:${id}`, "local");
    remember(t);
    return t;
  }
  const { tree, adminKey } = await api({ action: "create", name, person });
  ls.set(`pv:admin:${tree.id}`, adminKey);
  remember(tree);
  return tree;
}

/** Apply a change. Returns the updated tree (the server's copy in cloud mode). */
export async function sendOp(id, op) {
  if ((await getMode()) === "local") {
    const t = applyOp(ls.get(`pv:tree:${id}`), op, { isAdmin: true });
    ls.set(`pv:tree:${id}`, t);
    return t;
  }
  const { tree } = await api({ action: "op", id, op }, id);
  return tree;
}

export async function isAdmin(id) {
  if ((await getMode()) === "local") return true;
  if (!adminKeyFor(id)) return false;
  try { return (await api({ action: "checkAdmin", id }, id)).isAdmin; } catch { return false; }
}

/** Let the owner open admin tools on another device by pasting the key. */
export function saveAdminKey(id, key) { ls.set(`pv:admin:${id}`, key.trim()); }

/** Shrink a photo to a small JPEG data URL (stored inside the tree). */
export function photoToDataUrl(file, max = 360, quality = 0.82) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) return reject(new Error("Sirf photo chuniye."));
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Photo khul nahi payi.")); };
    img.src = url;
  });
}
