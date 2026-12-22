import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as ES from "../src/engine/estate";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
const rich = (m = 1e12) => { const s = E.newGame("G", 1); s.xp = 1e9; s.money = m; return s; };
const adv = (s: GameState, d: number) => { ES.estateStep(s, d); s.day += d; return s; };
const setup = () => { let s = rich(); s = ok(ES.buyHome(s, "H04", 34, "std", false)); s = ok(ES.buyCars(s, "arvena", 3, 1)); return s; };

describe("G5: aylık/yıllık zorunlu giderler", () => {
  it("kalemler: araç yıllık = trafik sigortası+kasko+MTV; ev yıllık = emlak vergisi+konut sigortası; aylık kalemler ayrı; ay×12+yıl = eski yıllık toplam", () => {
    const s = setup(), e = ES.est(s), c = ES.carCosts(e.cars[0], s.day), h = ES.homeCosts(e.homes[0], s.day);
    expect(c.yearly.map((l) => l.k)).toEqual(["traffic", "kasko", "tax"]); expect(c.monthly.map((l) => l.k)).toEqual(["maint", "garage"]); expect(h.yearly.map((l) => l.k)).toEqual(["tax", "insure"]);
    expect(h.monthly.map((l) => l.k)).toEqual(["dues", "clean", "energy", "maint", "sec", "garden"]); expect(Math.abs(h.annual - ES.homeUpkeep(e.homes[0]) * 12)).toBeLessThan(12); expect(Math.abs(c.annual - ES.carUpkeep(e.cars[0], s.day).total * 12)).toBeLessThan(12);
  });
  it("yıllık giderler yıl dönümünde TEK kez tahsil edilir; aylık gider yıllık kalemleri içermez; tekrar adım çift tahsilat yapmaz", () => {
    let s = setup(); const e0 = ES.est(s), y = ES.yearlyCost(s), p0 = e0.paid;
    adv(s, 100); const paid100 = ES.est(s).paid - p0; expect(paid100).toBeGreaterThan(0); expect(paid100).toBeLessThan(y);                      // yalnız aylık
    adv(s, 261); const paidY = ES.est(s).paid - p0; expect(paidY).toBeGreaterThan(paid100 + y * 0.9);                                            // yıl dönümü geçti → yıllık tahsil
    const rows = ES.est(s).log!.filter((r) => r.per === "yıllık"); expect(rows.length).toBe(5); expect(rows.every((r) => r.st === "ödendi")).toBe(true);
    const before = ES.est(s).paid; ES.estateStep(s, 0); ES.estateStep(s, 0); expect(ES.est(s).paid).toBe(before);                                  // aynı gün çift tahsilat yok
    adv(s, 30); expect(ES.est(s).log!.filter((r) => r.per === "yıllık").length).toBe(5);
  });
  it("yetersiz bakiye: gider borca yazılır, kayıt tutulur, borç FIFO ödenir; kredi/teminat fonu kullanılmaz", () => {
    let s = setup(); s.money = 1000; s.pf = 1000; adv(s, 40); const e = ES.est(s); expect(e.arrears).toBeGreaterThan(0); expect(s.money).toBe(1000);              // pf kilitli: harcanmadı
    expect(e.owed!.length).toBeGreaterThan(0); expect(Math.abs(e.owed!.reduce((a, o) => a + o.a, 0) - e.arrears)).toBeLessThan(0.05); expect(e.log!.some((r) => r.st === "borç")).toBe(true);
    expect(ES.payArrears(s).ok).toBe(false);                                                                                                    // serbest nakit yok
    s.money = 1e9; const a0 = ES.est(s).arrears; s = ok(ES.payArrears(s)); expect(ES.est(s).arrears).toBe(0); expect(ES.est(s).owed).toEqual([]); expect(a0).toBeGreaterThan(0);
  });
  it("borçluyken ev/araç/garaj alımı ve yükseltme yapılamaz", () => {
    let s = setup(); ES.est(s).arrears = 100; for (const r of [ES.buyHome(s, "H01", 34, "std", false), ES.buyCar(s, "arvena", 1), ES.buyCars(s, "arvena", 1, 1), ES.upgradeHome(s, ES.est(s).homes[0].id), ES.upgradeCar(s, ES.est(s).cars[0].id), ES.upgradeGarage(s)]) expect(r.ok).toBe(false);
  });
  it("eski kayıt (yp yok) göç: bugünden başlar, geçmiş için çift tahsilat/ani fatura yok", () => {
    const s = setup(); const e = ES.est(s); for (const x of [...e.homes, ...e.cars]) delete x.yp; s.day += 500; const m0 = s.money; ES.estateStep(s, 1); expect(e.homes[0].yp).toBeGreaterThanOrEqual(s.day - 1);
    expect(e.log?.filter((r) => r.per === "yıllık").length ?? 0).toBe(0); expect(m0 - s.money).toBeGreaterThanOrEqual(0);
  });
  it("uzun çevrimdışı: kayıp yok — birden çok yıl dönümü sırayla tahsil edilir (en çok 5 yıl/adım)", () => {
    let s = setup(); adv(s, 1100); const yr = ES.est(s).log!.filter((r) => r.per === "yıllık" && r.k === "car"); expect(yr.length).toBe(9);
  });
  it("enflasyon: ikinci yılda yıllık gider %3 artar", () => {
    expect(ES.inflation(0)).toBe(1); expect(ES.inflation(360)).toBeCloseTo(1.03, 6); const s = setup(), h = ES.est(s).homes[0]; expect(ES.homeCosts(h, 400).y / ES.homeCosts(h, 10).y).toBeCloseTo(1.03, 3);
  });
  it("al-sat ile yıllık gider kaçırılamaz: satışta birikmiş yıllık gider düşülür; önizleme = motor sonucu", () => {
    let s = setup(); adv(s, 200); const e = ES.est(s), c = e.cars[0], sn = ES.saleNet(c, "car", s.day); expect(sn.accrued).toBeGreaterThan(0); const m0 = s.money; s = ok(ES.sellCar(s, c.id)); expect(Math.round(s.money - m0)).toBe(Math.round(sn.net));
    adv(s, 3); const h = ES.est(s).homes[0], hn = ES.saleNet(h, "home", s.day); const m1 = s.money; s = ok(ES.sellHome(s, h.id)); expect(Math.round(s.money - m1)).toBe(Math.round(hn.net));
  });
  it("yükseltme yıl dönümünü sıfırlamaz (araç)", () => {
    let s = setup(); adv(s, 100); const c = ES.est(s).cars[0], yp = c.yp; s = ok(ES.upgradeCar(s, c.id)); expect(ES.est(s).cars[0].yp).toBe(yp);
  });
  it("ödeme takvimi: aylık ve yıllık vadeler sıralı, tutarlar gider fonksiyonlarıyla aynı", () => {
    const s = setup(), cal = ES.dueCalendar(s, 400); expect(cal[0].day).toBe(30); expect(cal.filter((d) => d.kind === "yıllık").length).toBe(2); expect(cal.every((d, i) => i === 0 || cal[i - 1].day <= d.day)).toBe(true); expect(cal[0].a).toBe(ES.monthlyCost(s));
  });
});
