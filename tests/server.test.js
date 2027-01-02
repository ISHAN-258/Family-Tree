import { describe, it, expect } from "vitest";
import { treeService, memoryStore } from "../server/treeService.js";
import { authService, memoryUsers, verifyToken } from "../server/auth.js";
import { memoryPhotos, photoId, readPhoto } from "../server/photos.js";
import { blocked, wrong } from "../server/tries.js";

describe("accounts and tree ownership", () => {
  it("only logged-in admins create trees; link visitors can add; admin ops need the admin", async () => {
    const svc = treeService(memoryStore());
    const auth = authService(memoryUsers());
    await expect(svc.create({ name: "X" }, null)).rejects.toThrow(/login/);

    const { user: arjun, token } = await auth.signup({ name: "Arjun Sharma", email: "Arjun@Example.com", password: "secret123" });
    expect(verifyToken(token)).toBe(arjun.id);
    await expect(auth.login({ email: "arjun@example.com", password: "wrong-pass" })).rejects.toThrow(/galat/);
    await expect(auth.signup({ name: "A", email: "arjun@example.com", password: "secret123" })).rejects.toThrow(/pehle se/);

    const { tree } = await svc.create({ name: "Sharma Parivar", person: { name: "Arjun", gender: "M" } }, arjun);
    expect(tree.admins).toEqual([{ name: "Arjun Sharma", owner: true }]);
    expect(tree.adminIds).toBeUndefined();
    const me = Object.keys(tree.people)[0];

    // a relative with the link, no login
    const r = await svc.op(tree.id, { type: "batch", people: [{ id: "p2", name: "Papa", gender: "M" }], rels: [{ a: "p2", b: me, t: "parent" }] }, null);
    expect(r.isAdmin).toBe(false);
    await expect(svc.op(tree.id, { type: "delete", id: "p2" }, null)).rejects.toThrow(/admin/);
    const r2 = await svc.op(tree.id, { type: "delete", id: "p2" }, arjun);
    expect(r2.tree.people.p2).toBeUndefined();

    expect((await svc.mine(arjun)).map((t) => t.name)).toEqual(["Sharma Parivar"]);

    // owner adds a co-admin
    const { user: bhai } = await auth.signup({ name: "Aditya", email: "adi@example.com", password: "secret123" });
    await expect(svc.addAdmin(tree.id, bhai, bhai)).rejects.toThrow(/Sirf/);
    const added = await svc.addAdmin(tree.id, arjun, await auth.byEmail("ADI@example.com"));
    expect(added.tree.admins.map((a) => a.name)).toEqual(["Arjun Sharma", "Aditya"]);
    expect((await svc.get(tree.id, bhai)).isAdmin).toBe(true);
    await expect(svc.get("nope-not-here")).rejects.toThrow(/nahi mila/);
  });
});

describe("cards and photos", () => {
  const PIC = "data:image/jpeg;base64," + "A".repeat(2000), key = (c) => c.repeat(24);
  async function setup() {
    const photos = memoryPhotos(), store = memoryStore(), svc = treeService(store, { photos }), auth = authService(memoryUsers());
    const { user } = await auth.signup({ name: "Arjun", email: "a@example.com", password: "secret123" });
    const { tree } = await svc.create({ name: "T", person: { name: "Arjun", gender: "M" } }, user);
    return { photos, store, svc, user, id: tree.id, me: Object.keys(tree.people)[0] };
  }
  it("a filled card can be changed by an admin or by the browser that filled it, nobody else", async () => {
    const { svc, user, id, me } = await setup();
    await expect(svc.op(id, { type: "update", id: me, patch: { name: "Hacked" } }, null, null, key("x"))).rejects.toThrow(/admin/);
    const r = await svc.op(id, { type: "batch", people: [{ id: "p2", name: "Papa", gender: "M" }], rels: [{ a: "p2", b: me, t: "parent" }] }, null, null, key("r"));
    expect(r.mine).toEqual(["p2"]); expect(r.tree.keys).toBeUndefined();
    await expect(svc.op(id, { type: "update", id: "p2", patch: { name: "No" } }, null, null, key("x"))).rejects.toThrow(/admin/);
    await expect(svc.op(id, { type: "update", id: "p2", patch: { name: "No" } }, null)).rejects.toThrow(/admin/);
    expect((await svc.op(id, { type: "update", id: "p2", patch: { name: "Pitaji" } }, null, null, key("r"))).tree.people.p2.name).toBe("Pitaji");
    expect((await svc.op(id, { type: "update", id: "p2", patch: { place: "Kashi" } }, user)).tree.people.p2.place).toBe("Kashi");
    expect((await svc.get(id, null, null, key("r"))).mine).toEqual(["p2"]);
  });
  it("anyone fills an empty card, and then it is theirs", async () => {
    const { svc, id, me } = await setup();
    await svc.op(id, { type: "batch", people: [{ id: "ph", placeholder: true, hint: "Papa" }], rels: [{ a: "ph", b: me, t: "parent" }] }, null, null, key("a"));
    const r = await svc.op(id, { type: "update", id: "ph", patch: { name: "Ramesh" } }, null, null, key("b"));
    expect(r.mine).toEqual(["ph"]);
    await expect(svc.op(id, { type: "update", id: "ph", patch: { name: "X" } }, null, null, key("a"))).rejects.toThrow(/admin/);
  });
  it("pictures are kept outside the tree, old ones move out, unused ones are hidden", async () => {
    const { svc, store, photos, user, id, me } = await setup();
    const old = await store.get(id); old.people[me].photo = PIC; await store.replace(id, old.version, old);     // as saved before
    let t = (await svc.op(id, { type: "rename", name: "New" }, user)).tree;
    expect(JSON.stringify(t).length).toBeLessThan(1500);
    const pid = photoId(t.people[me].photo);
    expect(readPhoto(await photos.get(pid))).toMatchObject({ type: "image/jpeg" });
    t = (await svc.op(id, { type: "update", id: me, patch: { place: "Agra", photo: t.people[me].photo } }, user)).tree;
    expect(photoId(t.people[me].photo)).toBe(pid);
    await svc.op(id, { type: "update", id: me, patch: { photo: "" } }, user);
    expect(readPhoto(await photos.get(pid))).toBe(null);
  });
  it("wrong passwords from one address do not lock the account for another", async () => {
    const m = new Map(), d = { collection: () => ({ findOne: async (q) => m.get(q._id), updateOne: async (q) => m.set(q._id, { n: (m.get(q._id)?.n || 0) + 1 }) }) };
    for (let i = 0; i < 20; i++) await wrong(d, "a@b.co", "9.9.9.9", 1e12);
    expect(await blocked(d, "a@b.co", "9.9.9.9", 1e12)).toBe(true);
    expect(await blocked(d, "a@b.co", "1.1.1.1", 1e12)).toBe(false);
  });
});
