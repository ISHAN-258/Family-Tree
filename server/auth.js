// Accounts for tree admins: email + password (scrypt), signed tokens (HMAC).
import crypto from "node:crypto";

const TOKEN_DAYS = 90;
function secret() {
  return process.env.AUTH_SECRET || crypto.createHash("sha256").update("pv:" + (process.env.MONGODB_URI || "dev-only")).digest("hex");
}

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(pw), salt, 64).toString("hex");
  return `${salt}:${hash}`;
}
export function verifyPassword(pw, stored) {
  const [salt, hash] = String(stored || "").split(":");
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(String(pw), salt, 64);
  const want = Buffer.from(hash, "hex");
  return want.length === test.length && crypto.timingSafeEqual(want, test);
}
export function signToken(userId) {
  const body = Buffer.from(JSON.stringify({ u: userId, exp: Date.now() + TOKEN_DAYS * 864e5 })).toString("base64url");
  const sig = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}
export function verifyToken(token) {
  const [body, sig] = String(token || "").split(".");
  if (!body || !sig) return null;
  const want = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  if (want.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return null;
  try { const p = JSON.parse(Buffer.from(body, "base64url").toString()); return p.exp > Date.now() ? p.u : null; } catch { return null; }
}
export const bearer = (req) => String(req.headers?.authorization || "").replace(/^Bearer\s+/i, "");

const DUMMY = hashPassword(crypto.randomBytes(12).toString("hex"));
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

/** users store: { byEmail(email), byId(id), create(user) } */
export function authService(users) {
  const pub = (u) => u && { id: u.id, name: u.name, email: u.email };
  return {
    async signup({ name, email, password }) {
      email = String(email || "").trim().toLowerCase();
      name = String(name || "").trim().slice(0, 80);
      if (!name) throw new Error("Naam likhiye.");
      if (!EMAIL.test(email)) throw new Error("Sahi email likhiye.");
      if (String(password || "").length < 8) throw new Error("Password kam se kam 8 akshar ka rakhiye.");
      if (String(password).length > 128) throw new Error("Password 128 akshar se chhota rakhiye.");
      if (await users.byEmail(email)) throw new Error("Is email se account pehle se hai. Login kariye.");
      const u = { id: "u_" + crypto.randomBytes(8).toString("hex"), name, email, pass: hashPassword(password), createdAt: Date.now() };
      await users.create(u);
      return { user: pub(u), token: signToken(u.id) };
    },
    async login({ email, password }) {
      const u = await users.byEmail(String(email || "").trim().toLowerCase());
      // same work whether the account exists or not, so the time taken tells nothing; huge passwords are refused
      const ok = String(password || "").length <= 128 && verifyPassword(password, u?.pass || DUMMY);
      if (!u || !ok) throw new Error("Email ya password galat hai.");
      return { user: pub(u), token: signToken(u.id) };
    },
    async fromToken(token) {
      const id = verifyToken(token);
      return id ? pub(await users.byId(id)) : null;
    },
    async byEmail(email) { return pub(await users.byEmail(String(email || "").trim().toLowerCase())); },
  };
}

export function memoryUsers() {
  const m = new Map();
  return {
    async byEmail(e) { return [...m.values()].find((u) => u.email === e) || null; },
    async byId(id) { return m.get(id) || null; },
    async create(u) { m.set(u.id, { ...u }); },
  };
}

export function mongoUsers(getDb) {
  const col = async () => {
    const c = (await getDb()).collection("users");
    if (!col.ix) { await c.createIndex({ email: 1 }, { unique: true }); await c.createIndex({ id: 1 }, { unique: true }); col.ix = true; }
    return c;
  };
  return {
    async byEmail(email) { return (await col()).findOne({ email }); },
    async byId(id) { return (await col()).findOne({ id }); },
    async create(u) { await (await col()).insertOne(u); },
  };
}
