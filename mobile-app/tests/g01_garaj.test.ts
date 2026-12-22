import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as ES from "../src/engine/estate";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
const rich = (m = 1e12) => { const s = E.newGame("G", 1); s.xp = 1e9; s.money = m; return s; };
const later = (s: GameState, d: number) => { const n = structuredClone(s); ES.estateStep(n, d); n.day += d; return n; };

describe("G1: bağımsız garaj ve otopark", () => {
  it("şartname tablosu: 1/4/10/25/50/100 araç; 0/250K/1M/5M/25M/100M TL; başlangıç ev gerektirmeden 1 araç", () => {
    expect(ES.GARAGES.map((g) => g.cap)).toEqual([1, 4, 10, 25, 50, 100]); expect(ES.GARAGES.map((g) => g.price)).toEqual([0, 250_000, 1_000_000, 5_000_000, 25_000_000, 100_000_000]);
    expect(ES.garageCap(ES.est(rich()))).toBe(1);
  });
  it("ev satın almadan genişletme: ödeme düşer, süre dolana dek kapasite eski kalır, sonra yeni kapasite", () => {
    let s = rich(); s = ok(ES.upgradeGarage(s)); expect(s.money).toBe(1e12 - 250_000); expect(ES.garageCap(ES.est(s))).toBe(1); expect(ES.est(s).homes.length).toBe(0);
    expect(ES.upgradeGarage(s).ok).toBe(false);                                                 // yükseltme sürerken ikincisi yok (çift tahsilat yok)
    s = later(s, 3); expect(ES.garageCap(ES.est(s))).toBe(4); expect(ES.garOf(ES.est(s)).lvl).toBe(2);
  });
  it("garaj yetersizken araç satın alınamaz; genişletince alınır; ev/araç satmaya zorlanmaz", () => {
    let s = rich(); s = ok(ES.buyCar(s, "arvena", 1)); const r = ES.buyCar(s, "arvena", 1); expect(r.ok).toBe(false); expect((r as any).error).toContain("genişlet");
    s = later(ok(ES.upgradeGarage(s)), 3); for (let i = 0; i < 3; i++) s = ok(ES.buyCar(s, "arvena", 1)); expect(ES.est(s).cars.length).toBe(4); expect(ES.buyCar(s, "arvena", 1).ok).toBe(false);
  });
  it("100 araçtan sonra sınırsız ek paket (+25, fiyat %5 artar); 250 araca çıkarılabilir", () => {
    let s = rich(1e15); for (let i = 0; i < 5; i++) { s = ok(ES.upgradeGarage(s)); s = later(s, 60); } expect(ES.garageCap(ES.est(s))).toBe(100); expect(ES.nextGarage(ES.est(s)).kind).toBe("pack");
    const p0 = ES.nextGarage(ES.est(s)).price; expect(p0).toBe(35_000_000); for (let i = 0; i < 6; i++) { s = ok(ES.upgradeGarage(s)); s = later(s, 20); } expect(ES.garageCap(ES.est(s))).toBe(250); expect(ES.nextGarage(ES.est(s)).price).toBe(ES.packPrice(6)); expect(ES.packPrice(6)).toBeGreaterThan(p0);
    for (let i = 0; i < 250; i++) s = ok(ES.buyCar(s, "arvena", 1)); expect(ES.est(s).cars.length).toBe(250);
  });
  it("evlerden gelen kapasite korunur ve garaj kapasitesine EKLENİR; ev yükseltmesi garaj kapasitesi kazandırır", () => {
    let s = rich(); s = ok(ES.buyHome(s, "H03", 34, "std", false)); const m = ES.HOME_MAP.H03; expect(ES.garageCap(ES.est(s))).toBe(1 + m.garage);
    s = later(ok(ES.upgradeGarage(s)), 3); expect(ES.garageCap(ES.est(s))).toBe(4 + m.garage);
    const e = ES.est(s); e.homes[0].lvl = 3; expect(ES.garageCap(e)).toBe(4 + m.garage + 1); e.homes[0].lvl = 5; expect(ES.garageCap(e)).toBe(4 + m.garage + 2);
    expect(ES.garageBreakdown(e)).toMatchObject({ garage: 4, packs: 0, homes: m.garage + 2 });
  });
  it("ev satışı garaj kapasitesi araçlara yetmezse engellenir (araç varken kapasite kaybı yok)", () => {
    let s = rich(); s = ok(ES.buyHome(s, "H03", 34, "std", false)); const cap = ES.garageCap(ES.est(s)); for (let i = 0; i < cap; i++) s = ok(ES.buyCar(s, "arvena", 1)); s = later(s, 200); const r = ES.sellHome(s, ES.est(s).homes[0].id); expect(r.ok).toBe(false);
  });
  it("garaj gideri: elektrik+güvenlik+bakım+işletme = toplam; seviyeyle ve doluluk ile artar; aylık tahsil edilir; bakiye yetmezse borç, borçluyken genişletme yok", () => {
    let s = rich(); expect(ES.garageUpkeep(ES.est(s)).total).toBe(0); s = later(ok(ES.upgradeGarage(s)), 3); const u1 = ES.garageUpkeep(ES.est(s)); expect(u1.total).toBe(u1.elektrik + u1.guvenlik + u1.bakim + u1.isletme); expect(u1.total).toBeGreaterThan(0);
    s = later(ok(ES.upgradeGarage(s)), 6); expect(ES.garageUpkeep(ES.est(s)).total).toBeGreaterThan(u1.total); expect(ES.monthlyCost(s)).toBeGreaterThanOrEqual(ES.garageUpkeep(ES.est(s)).total);
    const m0 = s.money; const n = structuredClone(s); n.day = Math.ceil(n.day / 30) * 30 - 1; ES.estateStep(n, 2); expect(n.money).toBeLessThan(m0);
    const poor = structuredClone(s); poor.money = 10; poor.day = Math.ceil(poor.day / 30) * 30 - 1; ES.estateStep(poor, 2); expect(ES.est(poor).arrears).toBeGreaterThan(0); poor.money = 1e12; expect(ES.upgradeGarage(poor).ok).toBe(false);
  });
  it("yetersiz nakit ve kilitli kredi fonu ile genişletme yapılamaz; mevcut kayıtlar (eski est) bozulmaz", () => {
    const s = rich(300_000); s.pf = 200_000; expect(ES.upgradeGarage(s).ok).toBe(false); const old = rich(); (old as any).est = { homes: [], cars: [{ id: 1, fam: "arvena", tier: 1, since: 0, paid: 1e6, cond: 90 }], seq: 1, arrears: 0, paid: 0 }; expect(ES.garageCap(ES.est(old))).toBe(1); expect(ES.est(old).gar).toBeUndefined();
    expect(ES.nextGarage(ES.est(old)).name).toBe("Geniş garaj");
  });
});
