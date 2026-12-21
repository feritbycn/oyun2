import { describe, expect, it } from "vitest";
import { COMMANDS } from "../src/game";
describe("Aşama 8/20: personel komutları sunucu beyaz listesinde", () => {
  it("4 yeni komut tanımlı; adet/yıldız/vardiya sınırları şemada", () => {
    for (const k of ["bulkHire", "bulkFire", "setShifts", "trainCohort"]) expect((COMMANDS as any)[k], k).toBeTruthy();
    const h = (COMMANDS as any).bulkHire[0];
    expect(h.safeParse({ uid: "a", role: "isci", stars: 1, n: 5000 }).success).toBe(true);
    for (const bad of [{ stars: 0, n: 5 }, { stars: 6, n: 5 }, { stars: 1, n: 0 }, { stars: 1, n: 1e6 }, { stars: 1, n: 1.5 }]) expect(h.safeParse({ uid: "a", role: "isci", ...bad }).success).toBe(false);
    expect((COMMANDS as any).setShifts[0].safeParse({ uid: "a", shifts: 4 }).success).toBe(false);
  });
});
