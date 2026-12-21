import { describe, expect, it } from "vitest";
import { COMMANDS } from "../src/game";
import * as E from "../../mobile-app/src/engine/economy";

describe("Aşama 11/20: bayilik komutları sunucu tarafındadır", () => {
  it("beyaz listede bayilik komutları var; marka değeri/bayi sayısı/marka sahipliği yazan komut yok", () => {
    for (const k of ["signBayi", "exitBayi", "renewBayi", "convertToOwnBrand", "setBrandProfile"]) expect(COMMANDS[k], k).toBeTruthy();
    expect(Object.keys(COMMANDS).filter((k) => /brandValue|setBayiCount|setValuation|setFranchisees/i.test(k))).toEqual([]);
  });
  it("istemci tutarı/royalty/indirim gönderemez (şema yalnız kimlik alır)", () => {
    const [schema] = COMMANDS.signBayi; expect(schema.safeParse({ uid: "a", brandId: "kahvekosesi", fee: 0, disc: 1 }).success).toBe(true);
    const parsed: any = schema.safeParse({ uid: "a", brandId: "kahvekosesi", fee: 0, disc: 1 }); expect(parsed.data.fee).toBeUndefined(); expect(parsed.data.disc).toBeUndefined();
  });
  it("komut gerçek durumda çalışır: bayilik başlar, ücret düşer", () => {
    let s = E.newGame("R", 1); s.xp = 1e9; s.money = 1e9; const r: any = E.buyBusiness(s, "kafe", 34); s = r.s; s.businesses[0].staff = 6;
    const res: any = (COMMANDS.signBayi[1] as any)(s, { uid: s.businesses[0].uid, brandId: "kahvekosesi" }, Date.now()); expect(res.ok, res.error).toBe(true); expect(res.s.money).toBe(s.money - 25000);
  });
});
