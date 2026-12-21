import { describe, expect, it } from "vitest";
import { COMMANDS } from "../src/game";
describe("Aşama 9/20: online sipariş/kurye komutları sunucu beyaz listesinde", () => {
  it("12 komut tanımlı; şema sınırları", () => {
    for (const k of ["setOnline", "setAuto", "acceptOrder", "rejectOrder", "cancelOrder", "packOrder", "assignOrder", "refundOrder", "buyVehicle", "upgradeVehicle", "serviceVehicle", "sellVehicle"]) expect((COMMANDS as any)[k], k).toBeTruthy();
    const a = (COMMANDS as any).assignOrder[0]; expect(a.safeParse({ uid: "a", id: "x", vid: "ext" }).success).toBe(true); expect(a.safeParse({ uid: "a", id: "x", vid: 3 }).success).toBe(true); expect(a.safeParse({ uid: "a", id: "x", vid: "zz" }).success).toBe(false);
    expect((COMMANDS as any).buyVehicle[0].safeParse({ uid: "a", lvl: 6 }).success).toBe(false); expect((COMMANDS as any).setAuto[0].safeParse({ uid: "a", key: "x", on: true }).success).toBe(false);
  });
});
