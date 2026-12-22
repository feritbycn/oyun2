import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as ES from "../src/engine/estate";
import * as W from "../src/engine/wealth";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
const rich = (m = 1e13) => { const s = E.newGame("G", 1); s.xp = 1e9; s.money = m; return s; };
const later = (s: GameState, d: number) => { const n = structuredClone(s); ES.estateStep(n, d); n.day += d; return n; };
const big = (s: GameState) => { for (let i = 0; i < 5; i++) s = later(ok(ES.upgradeGarage(s)), 60); return s; };

describe("G2: çoklu araç ve koleksiyon", () => {
  it("20 adet aynı model: tek işlemde, 20 benzersiz id, toplam tutar bir kez düşer", () => {
    let s = big(rich()); const p = ES.carPrice("arvena", 4), m0 = s.money; s = ok(ES.buyCars(s, "arvena", 4, 20));
    const cs = ES.est(s).cars; expect(cs.length).toBe(20); expect(new Set(cs.map((c) => c.id)).size).toBe(20); expect(m0 - s.money).toBeCloseTo(p * 20, 0);
    expect(cs.every((c) => c.fam === "arvena" && c.tier === 4 && c.cond === 100 && c.paid === p && c.since === s.day)).toBe(true);
  });
  it("hepsi ya da hiçbiri: garaj yetersiz, nakit yetersiz, adet sınırı, borç", () => {
    const s = rich(); expect(ES.buyCars(s, "arvena", 1, 2).ok).toBe(false);                                   // 1 yer var
    const t = big(rich()); t.money = 1e6; expect(ES.buyCars(t, "arvena", 4, 10).ok).toBe(false); expect(t.money).toBe(1e6);
    expect(ES.buyCars(t, "arvena", 1, 0).ok).toBe(false); expect(ES.buyCars(t, "arvena", 1, 101).ok).toBe(false); expect(ES.buyCars(t, "arvena", 1, 1.5).ok).toBe(false);
    const d = big(rich()); ES.est(d).arrears = 5; expect(ES.buyCars(d, "arvena", 1, 2).ok).toBe(false);
    const k = big(rich()); k.money = 5e8; k.pf = 4.9e8; expect(ES.buyCars(k, "arvena", 4, 50).ok).toBe(false);              // kredi fonu kullanılamaz
  });
  it("tek tek işlem: servis, yükseltme, satış yalnız seçilen araca uygulanır", () => {
    let s = big(rich()); s = ok(ES.buyCars(s, "arvena", 1, 5)); const ids = ES.est(s).cars.map((c) => c.id); ES.est(s).cars[0].cond = 40;
    s = ok(ES.serviceCar(s, ids[0])); expect(ES.est(s).cars.map((c) => c.cond)).toEqual([100, 100, 100, 100, 100]);
    s = ok(ES.upgradeCar(s, ids[1])); expect(ES.est(s).cars.filter((c) => c.tier === 2).length).toBe(1); expect(ES.est(s).cars.length).toBe(5);
    s = later(s, 10); s = ok(ES.sellCar(s, ids[2])); expect(ES.est(s).cars.length).toBe(4); expect(ES.est(s).cars.some((c) => c.id === ids[2])).toBe(false);
  });
  it("gruplama ve filtreler: marka/seviye/değer/durum/favori", () => {
    let s = big(rich()); s = ok(ES.buyCars(s, "arvena", 1, 3)); s = ok(ES.buyCars(s, "arvena", 3, 2)); s = ok(ES.buyCars(s, ES.FAMS.find((f) => f.id !== "arvena")!.id, 2, 1)); const e = ES.est(s); e.cars[0].cond = 30;
    const g = ES.groupCars(e.cars, s.day); expect(g.length).toBe(3); expect(g.reduce((a, x) => a + x.n, 0)).toBe(6); expect(g.find((x) => x.key === "arvena1")!.minCond).toBe(30);
    expect(ES.filterCars(e, s.day, { fam: "arvena" }).length).toBe(5); expect(ES.filterCars(e, s.day, { tier: 3 }).length).toBe(2); expect(ES.filterCars(e, s.day, { maxCond: 60 }).length).toBe(1);
    expect(ES.filterCars(e, s.day, { minPrice: ES.carValue(e.cars[3], s.day) * 0.99 }).every((c) => ES.carValue(c, s.day) >= 1)).toBe(true); expect(ES.filterCars(e, s.day, { sort: "value" })[0].tier).toBe(3);
  });
  it("favori araç: seçilir, yükseltmede izlenir, satılınca temizlenir; yabancı id kabul edilmez", () => {
    let s = big(rich()); s = ok(ES.buyCars(s, "arvena", 1, 3)); const id = ES.est(s).cars[1].id; expect(ES.setFavCar(s, 99999).ok).toBe(false);
    s = ok(ES.setFavCar(s, id)); expect(ES.est(s).favCar).toBe(id); s = ok(ES.upgradeCar(s, id)); expect(ES.est(s).cars.find((c) => c.id === ES.est(s).favCar)?.tier).toBe(2);
    s = later(s, 10); s = ok(ES.sellCar(s, ES.est(s).favCar!)); expect(ES.est(s).favCar).toBeUndefined(); s = ok(ES.setFavCar(s, ES.est(s).cars[0].id)); s = ok(ES.setFavCar(s, 0)); expect(ES.est(s).favCar).toBeUndefined();
  });
  it("aynı modelden çok alım ek prestij vermez; farklı model verir", () => {
    let s = big(rich()); s = ok(ES.buyCars(s, "arvena", 1, 1)); const p1 = W.prestigeScore(s).cars; s = ok(ES.buyCars(s, "arvena", 1, 20)); expect(W.prestigeScore(s).cars).toBe(p1);
    s = ok(ES.buyCars(s, "arvena", 2, 1)); expect(W.prestigeScore(s).cars).toBeGreaterThan(p1);
  });
  it("hediye/aktarım yok; eski kayıtlar (favCar yok) çalışır", () => {
    const s = rich(); expect(Object.keys(ES).some((k) => /gift|hediye|transfer/i.test(k))).toBe(false); expect(ES.est(s).favCar).toBeUndefined(); expect(ES.groupCars([], 0)).toEqual([]);
  });
});
