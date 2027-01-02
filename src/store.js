// Talks to /api/tree when the server has a database; otherwise keeps the tree
// in this browser (local mode), so the app always works.

import { applyOp, emptyTree } from "./model/ops.js";
import { sampleTree } from "./model/sample.js";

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

// This browser's own key: lets a visitor correct the cards they filled, without a login
function editKey() {
  let k = ls.get("pv:key");
  if (!k) { k = [...crypto.getRandomValues(new Uint8Array(18))].map((b) => b.toString(16).padStart(2, "0")).join(""); ls.set("pv:key", k); }
  return k;
}

// ---- admin login
export const getAuth = () => ls.get("pv:auth");
export const logout = () => ls.del("pv:auth");

function headersFor(id) {
  const h = { "Content-Type": "application/json" };
  const key = id && adminKeyFor(id);
  if (key && key !== "local") h["X-Admin-Key"] = key;
  if (id) h["X-Edit-Key"] = editKey();
  const a = getAuth();
  if (a?.token) h.Authorization = `Bearer ${a.token}`;
  return h;
}

async function authCall(body) {
  if ((await getMode()) === "local") {
    // demo mode: an account that lives in this browser only
    const user = { id: "local", name: body.name || body.email?.split("@")[0] || "Admin", email: body.email || "" };
    ls.set("pv:auth", { token: "local", user });
    return user;
  }
  const r = await fetch("/api/auth", { method: "POST", headers: headersFor(), body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Server se jawab nahi aaya.");
  ls.set("pv:auth", { token: j.token, user: j.user });
  return j.user;
}
export const signUp = (name, email, password) => authCall({ action: "signup", name, email, password });
export const logIn = (email, password) => authCall({ action: "login", email, password });

/** Check the saved login is still valid (cloud mode). */
export async function refreshAuth() {
  const a = getAuth();
  if (!a) return null;
  if ((await getMode()) === "local") return a.user;
  try {
    const r = await fetch("/api/auth", { method: "POST", headers: headersFor(), body: JSON.stringify({ action: "me" }) });
    if (r.status === 401) { logout(); return null; }
    const j = await r.json();
    return j.user || a.user;
  } catch { return a.user; }
}

export async function myTrees() {
  if ((await getMode()) === "local") {
    return recentTrees().filter((r) => ls.get(`pv:tree:${r.id}`)).map((r) => ({ id: r.id, name: r.name, people: Object.keys(ls.get(`pv:tree:${r.id}`).people).length }));
  }
  if (!getAuth()) return [];
  return (await api({ action: "mine" })).trees;
}

export async function addAdmin(id, email) {
  return (await api({ action: "addAdmin", id, email }, id)).tree;
}

async function api(body, id) {
  const r = await fetch("/api/tree", { method: "POST", headers: headersFor(id), body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Server se jawab nahi aaya.");
  return j;
}

export async function loadTree(id) {
  if (id === "demo") return ls.get("pv:tree:demo") || sampleTree();   // an invented family to look around in; changes stay in this browser
  if ((await getMode()) === "local") {
    const t = ls.get(`pv:tree:${id}`);
    if (!t) throw new Error("Yeh tree is device par nahi mila.");
    remember(t);
    return t;
  }
  const r = await fetch(`/api/tree?id=${encodeURIComponent(id)}`, { cache: "no-store", headers: headersFor(id) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Tree load nahi hua.");
  remember(j.tree);
  lastAdmin[id] = !!j.isAdmin; lastMine[id] = j.mine || [];
  return j.tree;
}
const lastAdmin = {}, lastMine = {};

export async function createTree(name, person) {
  if ((await getMode()) === "local") {
    const id = Math.random().toString(36).slice(2, 10);
    let t = emptyTree(id, name);
    t.admins = [{ name: getAuth()?.user?.name || person?.name || "Aap", owner: true }];
    if (person?.name) t = applyOp(t, { type: "batch", people: [{ ...person, id: "p_first" }], rels: [] });
    ls.set(`pv:tree:${id}`, t);
    ls.set(`pv:admin:${id}`, "local");
    remember(t);
    return t;
  }
  const { tree } = await api({ action: "create", name, person });
  lastAdmin[tree.id] = true;
  remember(tree);
  return tree;
}

/** Apply a change. Returns the updated tree (the server's copy in cloud mode). */
export async function sendOp(id, op) {
  if (id === "demo") { const t = applyOp(await loadTree(id), op, { isAdmin: true }); ls.set("pv:tree:demo", t); return t; }
  if ((await getMode()) === "local") {
    const t = applyOp(ls.get(`pv:tree:${id}`), op, { isAdmin: true });
    ls.set(`pv:tree:${id}`, t);
    return t;
  }
  const { tree, isAdmin, mine } = await api({ action: "op", id, op }, id);
  lastAdmin[id] = !!isAdmin; lastMine[id] = mine || [];
  return tree;
}

/** Is the current login an admin of this tree? (known after loadTree) */
export async function isAdmin(id) {
  if (id === "demo") return true;
  if ((await getMode()) === "local") return true;
  return !!lastAdmin[id];
}


/** May this visitor change a card that is already filled? (admins, and whoever filled it) */
export const canEdit = (treeId, personId, admin) => !!admin || (lastMine[treeId] || []).includes(personId);

/** The tree with its pictures inside, for a backup file that is complete on its own. */
export async function withPhotos(tree) {
  const people = { ...tree.people };
  await Promise.all(Object.values(people).filter((p) => p.photo?.startsWith("/api/photo")).map(async (p) => {
    const blob = await fetch(p.photo).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
    if (!blob) return;
    const photo = await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = () => ok(p.photo); f.readAsDataURL(blob); });
    people[p.id] = { ...p, photo };
  }));
  return { ...tree, people };
}

/** Shrink a photo to a small JPEG data URL. */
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
