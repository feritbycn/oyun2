import { describe, expect, it } from "vitest";
import { COMMANDS } from "../src/game";
import * as E from "../../mobile-app/src/engine/economy";

const run = (k: string, s: any, a: any) => (COMMANDS[k][1] as any)(s, a, Date.now());
describe("Aşama 14/20: ev/araç komutları sunucu tarafındadır", () => {
  it("komutlar beyaz listede; fiyat/değer/konum çarpanı istemciden gelemez; değer/hediye yazan komut yok", () => {
    for (const k of ["buyHome", "setResidence", "upgradeHome", "sellHome", "buyCar", "serviceCar", "upgradeCar", "sellCar", "payEstateArrears"]) expect(COMMANDS[k], k).toBeTruthy();
    const p: any = (COMMANDS.buyHome[0] as any).safeParse({ model: "H01", city: 34, loc: "std", pool: false, price: 1, mult: 0 }); expect(p.success).toBe(true); expect(p.data.price).toBeUndefined(); expect(p.data.mult).toBeUndefined();
    expect((COMMANDS.buyCar[0] as any).safeParse({ fam: "bnc", tier: 9 }).success).toBe(false);
    expect(Object.keys(COMMANDS).filter((k) => /giftCar|giftHome|sendCar|transferCar|transferHome|setCarValue|setHomeValue/i.test(k))).toEqual([]);
  });
  it("gerçek durumda: ev alınır, nakit düşer; kıyı dışı şehirde denize sıfır reddedilir; krediyle alım kapalı", () => {
    let s = E.newGame("R", 1); s.xp = 1e9; s.money = 1e9; const r = run("buyHome", s, { model: "H03", city: 35, loc: "sea", pool: false }); expect(r.ok, r.error).toBe(true); expect(r.s.money).toBeLessThan(s.money);
    expect(run("buyHome", s, { model: "H03", city: 6, loc: "sea", pool: false }).ok).toBe(false);
    s.bank = { ...(s.bank as any), loans: [{ id: 1, type: "std", principal: 9.9e8, total: 1e9, n: 12, paidN: 0, inst: 8e7, left: 1e9, nextDue: 30, takenDay: 0, overdue: 0, lateFee: 0, lateMonths: 0, restr: 0, deferred: false, feeHalved: false, rate: 0.2 }], deposits: [] } as any;
    expect(run("buyCar", s, { fam: "zenovar", tier: 1 }).ok).toBe(false);
  });
});
