// Every change to a tree goes through applyOp, on the server and in local mode,
// so the same rules hold everywhere. Throws OpError with a Hinglish message.

import { parentsOf, isAncestor, hasRel, spousesOf } from "./graph.js";

export class OpError extends Error {}

export const LIMITS = { stories: 30, people: 3000, name: 80, text: 600, photoBytes: 220_000 };
export const TITLES = ["Shri", "Smt", "Kumari", "Master", "Late"];
const EDITABLE = ["title", "name", "gender", "born", "died", "place", "bio", "photo", "nickname", "occupation", "education", "married", "native"];
const ADMIN_OPS = new Set(["delete", "removeRel", "rename", "mergeAny", "removeStory"]);

function cleanStr(v, max) {
  return typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "";
}

function cleanPerson(p, now) {
  if (!p || typeof p.id !== "string" || !/^[\w-]{2,40}$/.test(p.id)) throw new OpError("Galat vyakti id.");
  const photo = typeof p.photo === "string" ? p.photo : "";
  const okData = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo) && photo.length <= LIMITS.photoBytes;
  const okUrl = /^https:\/\/[^\s"'<>]{8,500}$/.test(photo);
  const okOwn = /^\/api\/photo\?id=[a-f0-9]{32}$/.test(photo);      // kept by server/photos.js
  if (photo && !okData && !okUrl && !okOwn) {
    throw new OpError("Photo bahut badi hai ya sahi format mein nahi.");
  }
  const gender = ["M", "F"].includes(p.gender) ? p.gender : "";
  const name = cleanStr(p.name, LIMITS.name);
  const stories = (Array.isArray(p.stories) ? p.stories : []).slice(-LIMITS.stories).filter((x) => x && typeof x.id === "string" && x.text);
  return {
    ...(stories.length ? { stories } : {}),
    id: p.id, name, gender, title: TITLES.includes(p.title) ? p.title : "",
    born: cleanStr(p.born, 10), died: cleanStr(p.died, 10), married: cleanStr(p.married, 10),
    nickname: cleanStr(p.nickname, 40), occupation: cleanStr(p.occupation, LIMITS.name),
    education: cleanStr(p.education, LIMITS.name), native: cleanStr(p.native, LIMITS.name),
    place: cleanStr(p.place, LIMITS.name), bio: cleanStr(p.bio, LIMITS.text),
    photo, placeholder: !!p.placeholder && !name,
    hint: cleanStr(p.hint, LIMITS.name),
    createdAt: typeof p.createdAt === "number" ? p.createdAt : now,
  };
}

function checkRel(t, r) {
  if (!r || !["parent", "spouse"].includes(r.t)) throw new OpError("Galat rishta.");
  if (!t.people[r.a] || !t.people[r.b]) throw new OpError("Rishte mein koi vyakti tree mein nahi hai.");
  if (r.a === r.b) throw new OpError("Koi khud se rishta nahi rakh sakta.");
  if (hasRel(t, r.a, r.b, r.t)) return false; // already there
  if (r.t === "parent") {
    if (parentsOf(t, r.b).length >= 2) throw new OpError("Ek vyakti ke do se zyada mata-pita nahi ho sakte.");
    if (r.a === r.b || isAncestor(t, r.b, r.a)) throw new OpError("Yeh rishta ulta pad raha hai (koi apne hi purvaj ka mata-pita nahi ho sakta).");
    if (hasRel(t, r.a, r.b, "spouse")) throw new OpError("Pati-patni mata-pita aur santaan nahi ho sakte.");
  } else {
    if (isAncestor(t, r.a, r.b) || isAncestor(t, r.b, r.a)) throw new OpError("Purvaj aur santaan pati-patni nahi ho sakte.");
  }
  return true;
}

/** Returns a NEW tree with the op applied. `isAdmin` unlocks admin ops. `mine`: this visitor filled the card being changed. */
export function applyOp(tree, op, { isAdmin = false, mine = false, now = Date.now() } = {}) {
  if (!op || typeof op.type !== "string") throw new OpError("Galat request.");
  if (ADMIN_OPS.has(op.type) && !isAdmin) throw new OpError("Yeh sirf tree ke admin kar sakte hain.");
  const t = { ...tree, people: { ...tree.people }, rels: [...tree.rels] };

  switch (op.type) {
    case "batch": {
      const people = Array.isArray(op.people) ? op.people : [];
      const rels = Array.isArray(op.rels) ? op.rels : [];
      if (people.length > 20 || rels.length > 40) throw new OpError("Ek baar mein itne log nahi jod sakte.");
      if (Object.keys(t.people).length + people.length > LIMITS.people) throw new OpError("Tree bhar gaya hai.");
      for (const p of people) {
        if (t.people[p.id]) throw new OpError("Yeh vyakti pehle se hai.");
        t.people[p.id] = cleanPerson({ ...p, stories: undefined }, now);
      }
      // filling in empty (placeholder) cards found on the way
      const updates = Array.isArray(op.updates) ? op.updates.slice(0, 5) : [];
      for (const u of updates) {
        const cur = t.people[u.id];
        if (!cur) throw new OpError("Vyakti nahi mila.");
        if (!cur.placeholder && !isAdmin) throw new OpError("Sirf khaali card bhare ja sakte hain.");
        const patch = {};
        for (const k of EDITABLE) if (u.patch && k in u.patch && u.patch[k]) patch[k] = u.patch[k];
        const next = cleanPerson({ ...cur, ...patch }, now);
        if (next.name) next.placeholder = false;
        t.people[u.id] = next;
      }
      for (const r of rels) {
        const rel = { a: r.a, b: r.b, t: r.t };
        if (checkRel(t, rel)) t.rels.push(rel);
      }
      break;
    }
    case "update": {
      const cur = t.people[op.id];
      if (!cur) throw new OpError("Vyakti nahi mila.");
      if (!cur.placeholder && !isAdmin && !mine) throw new OpError("Bhara hua card sirf admin ya use bharne wale badal sakte hain.");
      const patch = {};
      for (const k of EDITABLE) if (op.patch && k in op.patch) patch[k] = op.patch[k];
      const next = cleanPerson({ ...cur, ...patch, placeholder: cur.placeholder }, now);
      if (next.name) next.placeholder = false;
      t.people[op.id] = next;
      break;
    }
    case "addStory": {
      const cur = t.people[op.id];
      if (!cur || cur.placeholder) throw new OpError("Vyakti nahi mila.");
      const text = cleanStr(op.text, LIMITS.text), old = cur.stories || [];
      if (text.length < 3) throw new OpError("Kuch likhiye.");
      if (old.length >= LIMITS.stories) throw new OpError("Is vyakti ki yaadein bhar gayi hain.");
      if (old.some((x) => x.text === text)) break;                       // double tap
      t.people[op.id] = { ...cur, stories: [...old, { id: `s${now.toString(36)}${old.length}`, text, by: cleanStr(op.by, LIMITS.name), at: now }] };
      break;
    }
    case "removeStory": {
      const cur = t.people[op.id];
      if (!cur) throw new OpError("Vyakti nahi mila.");
      t.people[op.id] = { ...cur, stories: (cur.stories || []).filter((x) => x.id !== op.story) };
      break;
    }
    case "addRel": {
      const rel = { a: op.a, b: op.b, t: op.t };
      if (checkRel(t, rel)) t.rels.push(rel);
      break;
    }
    case "removeRel": {
      t.rels = t.rels.filter((r) => !(r.t === op.t && ((r.a === op.a && r.b === op.b) || (op.t === "spouse" && r.a === op.b && r.b === op.a))));
      break;
    }
    case "delete": {
      if (!t.people[op.id]) throw new OpError("Vyakti nahi mila.");
      delete t.people[op.id];
      t.rels = t.rels.filter((r) => r.a !== op.id && r.b !== op.id);
      break;
    }
    case "merge":
    case "mergeAny": {
      // `drop` becomes `keep`. Anyone may merge a placeholder into a real person
      // ("yeh wahi hain"); merging two real people needs the admin (mergeAny).
      const keep = t.people[op.keep], drop = t.people[op.drop];
      if (!keep || !drop || op.keep === op.drop) throw new OpError("Merge ke liye do alag log chahiye.");
      if (op.type === "merge" && !drop.placeholder && !isAdmin) throw new OpError("Do asli logon ko sirf admin jod sakte hain.");
      const merged = { ...keep };
      for (const k of EDITABLE) if (!merged[k] && drop[k]) merged[k] = drop[k];
      const both = [...(keep.stories || []), ...(drop.stories || [])]; if (both.length) merged.stories = both.map((x, i) => ({ ...x, id: `${x.id}${i}` })).slice(-LIMITS.stories);
      merged.placeholder = keep.placeholder && drop.placeholder && !merged.name;
      t.people[op.keep] = merged;
      delete t.people[op.drop];
      const moved = tree.rels.map((r) => ({ ...r, a: r.a === op.drop ? op.keep : r.a, b: r.b === op.drop ? op.keep : r.b }));
      t.rels = [];
      for (const r of moved) {
        if (r.a === r.b) continue;
        if (t.rels.some((x) => x.t === r.t && ((x.a === r.a && x.b === r.b) || (r.t === "spouse" && x.a === r.b && x.b === r.a)))) continue;
        t.rels.push(r);
      }
      // the result must still make sense
      for (const id of Object.keys(t.people)) if (parentsOf(t, id).length > 2) throw new OpError("Merge ke baad kisi ke do se zyada mata-pita ho jaate. Pehle ek rishta hatayein.");
      for (const r of t.rels) if (r.t === "parent" && isAncestor(t, r.b, r.a)) throw new OpError("Merge se rishta ulta pad jaata hai.");
      break;
    }
    case "rename": {
      const name = cleanStr(op.name, LIMITS.name);
      if (!name) throw new OpError("Tree ka naam khaali nahi ho sakta.");
      t.name = name;
      break;
    }
    default:
      throw new OpError("Anjaan request.");
  }
  t.updatedAt = now;
  return t;
}

export function emptyTree(id, name) {
  return { id, name: name || "Hamara Parivar", people: {}, rels: [], createdAt: Date.now(), updatedAt: Date.now() };
}

export { spousesOf };
