import { describe, it, expect } from "vitest";
import { treeService, memoryStore } from "../server/treeService.js";

describe("tree service", () => {
  it("creates, edits, protects admin ops and hides the admin hash", async () => {
    const svc = treeService(memoryStore());
    const { tree, adminKey } = await svc.create({ name: "Tripathi Parivar", person: { name: "Ishan", gender: "M" } });
    expect(tree.adminHash).toBeUndefined();
    const me = Object.keys(tree.people)[0];
    const r = await svc.op(tree.id, { type: "batch", people: [{ id: "p2", name: "Papa", gender: "M" }], rels: [{ a: "p2", b: me, t: "parent" }] });
    expect(r.tree.version).toBe(2);
    await expect(svc.op(tree.id, { type: "delete", id: "p2" })).rejects.toThrow(/admin/);
    const r2 = await svc.op(tree.id, { type: "delete", id: "p2" }, adminKey);
    expect(r2.tree.people.p2).toBeUndefined();
    await expect(svc.get("nope-not-here")).rejects.toThrow(/nahi mila/);
  });
});
