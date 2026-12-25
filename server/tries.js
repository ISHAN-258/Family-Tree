// Wrong-password limit, kept in the database: each serverless copy has its own memory, so counting there is not enough.
import { createHash } from "node:crypto";
export const WINDOW = 15 * 60_000, MAX = 20;
const key = (email, now) => createHash("sha256").update("login|" + email).digest("base64url").slice(0, 24) + ":" + Math.floor(now / WINDOW);

export async function blocked(d, email, now = Date.now()) { return ((await d.collection("logintries").findOne({ _id: key(email, now) }))?.n || 0) >= MAX; }
export async function wrong(d, email, now = Date.now()) {
  await d.collection("logintries").updateOne({ _id: key(email, now) }, { $inc: { n: 1 }, $setOnInsert: { expireAt: new Date(now + 2 * WINDOW) } }, { upsert: true });
}
