import { describe, it, expect } from "vitest";
import { treeService, memoryStore } from "../server/treeService.js";
import { authService, memoryUsers, verifyToken } from "../server/auth.js";

describe("accounts and tree ownership", () => {
  it("only logged-in admins create trees; link visitors can add; admin ops need the admin", async () => {
    const svc = treeService(memoryStore());
    const auth = authService(memoryUsers());
    await expect(svc.create({ name: "X" }, null)).rejects.toThrow(/login/);

    const { user: ishan, token } = await auth.signup({ name: "Ishan Tripathi", email: "Ishan@Example.com", password: "secret123" });
    expect(verifyToken(token)).toBe(ishan.id);
    await expect(auth.login({ email: "ishan@example.com", password: "wrong-pass" })).rejects.toThrow(/galat/);
    await expect(auth.signup({ name: "A", email: "ishan@example.com", password: "secret123" })).rejects.toThrow(/pehle se/);

    const { tree } = await svc.create({ name: "Tripathi Parivar", person: { name: "Ishan", gender: "M" } }, ishan);
    expect(tree.admins).toEqual([{ name: "Ishan Tripathi", owner: true }]);
    expect(tree.adminIds).toBeUndefined();
    const me = Object.keys(tree.people)[0];

    // a relative with the link, no login
    const r = await svc.op(tree.id, { type: "batch", people: [{ id: "p2", name: "Papa", gender: "M" }], rels: [{ a: "p2", b: me, t: "parent" }] }, null);
    expect(r.isAdmin).toBe(false);
    await expect(svc.op(tree.id, { type: "delete", id: "p2" }, null)).rejects.toThrow(/admin/);
    const r2 = await svc.op(tree.id, { type: "delete", id: "p2" }, ishan);
    expect(r2.tree.people.p2).toBeUndefined();

    expect((await svc.mine(ishan)).map((t) => t.name)).toEqual(["Tripathi Parivar"]);

    // owner adds a co-admin
    const { user: bhai } = await auth.signup({ name: "Aditya", email: "adi@example.com", password: "secret123" });
    await expect(svc.addAdmin(tree.id, bhai, bhai)).rejects.toThrow(/Sirf/);
    const added = await svc.addAdmin(tree.id, ishan, await auth.byEmail("ADI@example.com"));
    expect(added.tree.admins.map((a) => a.name)).toEqual(["Ishan Tripathi", "Aditya"]);
    expect((await svc.get(tree.id, bhai)).isAdmin).toBe(true);
    await expect(svc.get("nope-not-here")).rejects.toThrow(/nahi mila/);
  });
});
