import { describe, expect, it } from "vitest";
import { COMMANDS } from "../src/game";
describe("Aşama 7/20: tedarik/ekipman komutları sunucu beyaz listesinde", () => {
  it("5 yeni komut tanımlı, geçersiz girdi şemaya takılır", () => {
    for (const k of ["orderGoods", "setReorder", "buyEquip", "sellEquip", "overhaulEquip"]) expect((COMMANDS as any)[k], k).toBeTruthy();
    const c = (COMMANDS as any).orderGoods[0]; expect(c.safeParse({ uid: "a", pid: "flour", qty: 5, supId: "std" }).success).toBe(true); expect(c.safeParse({ uid: "a", pid: "flour", qty: -5, supId: "std" }).success).toBe(false);
  });
});
