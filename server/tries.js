// Wrong-password limit, kept in the database: each serverless copy has its own memory, so counting there is not enough.
import { createHash } from "node:crypto";
// Counted for one account from one address, so a stranger who types wrong passwords does not lock out the owner.
// The account as a whole also has a limit, much higher, against guessing from many addresses at once.
export const WINDOW = 15 * 60_000, MAX = 20, MAX_ALL = 300;
const key = (email, now) => createHash("sha256").update("login|" + email).digest("base64url").slice(0, 24) + ":" + Math.floor(now / WINDOW);

const count = async (d, name, now) => (await d.collection("logintries").findOne({ _id: key(name, now) }))?.n || 0;
export async function blocked(d, email, ip, now = Date.now()) { return (await count(d, `${email}|${ip}`, now)) >= MAX || (await count(d, email, now)) >= MAX_ALL; }
export async function wrong(d, email, ip, now = Date.now()) {
  for (const name of [`${email}|${ip}`, email]) await d.collection("logintries").updateOne({ _id: key(name, now) }, { $inc: { n: 1 }, $setOnInsert: { expireAt: new Date(now + 2 * WINDOW) } }, { upsert: true });
}
