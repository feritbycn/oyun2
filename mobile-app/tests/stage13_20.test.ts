import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as L from "../src/engine/life";
import * as W from "../src/engine/wealth";
import * as SU from "../src/engine/supply";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
const rich = () => { let s = E.newGame("W", 1); s.xp = 1e9; s.money = 5e8; return s; };

describe("Aşama 13/20: doğrulanmış net servet", () => {
  it("satın alma nakdi düşürür; varlık likidasyon değeriyle girer; al-sat servet farm'ı kârlı değil", () => {
    let s = rich(); const w0 = W.wealth(s).net;
    for (const buy of [(x: GameState) => L.luxBuy(x, "villa"), (x: GameState) => L.luxBuy(x, "otomobil"), (x: GameState) => L.propBuy(x, "konut", 34), (x: GameState) => L.stockBuy(x, Object.keys(L.COMPANY_MAP)[0], 10)]) {
      const m = s.money, w = W.wealth(s).net; s = ok(buy(s)); expect(s.money).toBeLessThan(m); expect(W.wealth(s).net).toBeLessThanOrEqual(w + 1e-6);          // alış anında servet artmaz
    }
    expect(W.wealth(s).net).toBeLessThan(w0);
    let t = rich(); for (let i = 0; i < 5; i++) { t = ok(L.luxBuy(t, "saat")); t = ok(L.luxSell(t, t.lux![t.lux!.length - 1].id)); } expect(W.wealth(t).net).toBeLessThan(W.wealth(rich()).net);
  });
  it("borç net serveti düşürür (kredi parası çift sayılmaz); emanet ayrı satır, toplamda bir kez", () => {
    const s = rich(); s.pf = 1e8; const w = W.wealth(s); expect(w.escrow).toBe(1e8); expect(w.freeCash).toBe(s.money - 1e8); expect(w.net).toBeCloseTo(s.money, 0);
    const d = structuredClone(s); d.bank = { ...(d.bank as any), loans: [{ id: 1, type: "std", principal: 1e8, total: 1.2e8, n: 12, paidN: 0, inst: 1e7, left: 1.2e8, nextDue: 30, takenDay: 0, overdue: 0, lateFee: 0, lateMonths: 0, restr: 0, deferred: false, feeHalved: false, rate: 0.2 }], deposits: [] } as any; d.money += 1e8;      // kredi parası nakde girdi, borç yazıldı
    expect(W.wealth(d).net).toBeCloseTo(W.wealth(s).net, 0);                     // kredi geldi ama borç da yazıldı: servet artmaz
    expect(W.wealth(d).lines.find((l) => l.key === "debt")!.value).toBeLessThan(0);
  });
  it("negatif servet mümkündür (borçlu); sıralama puanı 0'a sabitlenir", () => {
    const s = rich(); s.money = 0; s.unpaid = 5e6; const w = W.wealth(s); expect(w.net).toBeLessThan(0); expect(W.rankScore(s)).toBe(0);
  });
  it("kiralık bina/klan kasası/sponsor/marka değeri dahil değil: kiralık işletmede yalnız donanım+stok sayılır", () => {
    let s = rich(); s = ok(E.buyBusiness(s, "un", 34)); const w1 = W.wealth(s); const biz = w1.lines.find((l) => l.key === "biz")!;
    s.businesses[0].lease = { rent: 1000 } as any; const w2 = W.wealth(s); expect(w2.lines.find((l) => l.key === "biz")!.value).toBe(0); expect(biz.value).toBeGreaterThan(0);
    s.brand = { name: "X Y Z", code: "XYZ", color: "#000", logo: "🏢", since: 0, ad: 1e9 }; expect(W.wealth(s).net).toBe(w2.net);
  });
  it("ekipman defter değeri ve stok muhafazakâr (%60 / %80)", () => {
    let s = rich(); s = ok(E.buyBusiness(s, "restoran", 34)); s.businesses[0].level = 12; s = ok(SU.buyEquip(s, s.businesses[0].uid, "firin2")); const eq = W.wealth(s).lines.find((l) => l.key === "equip")!.value;
    expect(eq).toBeGreaterThan(0); expect(eq).toBeLessThanOrEqual(SU.EQ_MAP["firin2"].price * W.HAIRCUT.equip + 1);
  });
  it("hediye/aktarım komutu motorda yok", () => { expect(Object.keys(L).filter((k) => /gift|hediye|transfer/i.test(k))).toEqual([]); });
});

describe("Aşama 13/20: ticari mülk yasağı ve kişisel konut", () => {
  it("ofis/depo/dükkân satın alınamaz; konut/arsa alınabilir; konut kiraya verilmez (ilk sürüm: prestij/masraf)", () => {
    const s = rich(); for (const t of ["ofis", "depo", "dukkan"]) expect(L.propBuy(s, t, 34).ok, t).toBe(false);
    const k = ok(L.propBuy(s, "konut", 34)); expect(L.propLease(k, k.re![0].id).ok).toBe(false); expect(L.propBuy(s, "arsa", 34).ok).toBe(true);
  });
});

describe("Aşama 13/20: varlık listeleri ve prestij", () => {
  it("aynı ev iki listede çift sayılmaz: lüks evler 'homes', mülk kayıtları 'estates'; araçlar ayrı", () => {
    let s = rich(); s = ok(L.luxBuy(s, "villa")); s = ok(L.luxBuy(s, "yat")); s = ok(L.propBuy(s, "konut", 6)); const a = W.assets(s);
    expect(a.homes.map((x) => x.id)).toEqual(["villa"]); expect(a.vehicles.map((x) => x.id)).toEqual(["yat"]); expect(a.estates.length).toBe(1);
    const all = [...a.homes, ...a.vehicles, ...a.collection].map((x) => x.id); expect(new Set(all).size).toBe(all.length);
  });
  it("prestij: altın etkilemez; aynı varlığı tekrar tekrar al-sat puanı şişirmez; benzersiz varlık bir kez sayılır", () => {
    let s = rich(); const p0 = W.prestigeScore(s).total; s.diamonds = 1e9; expect(W.prestigeScore(s).total).toBe(p0);
    s = ok(L.luxBuy(s, "villa")); const p1 = W.prestigeScore(s).total; expect(p1).toBeGreaterThan(p0); expect(L.luxBuy(s, "villa").ok).toBe(false); s = ok(L.luxSell(s, "villa")); s = ok(L.luxBuy(s, "villa")); expect(W.prestigeScore(s).total).toBe(p1);
  });
  it("eski kayıt (lux/re/port yok) sorunsuz", () => { const s = rich(); delete (s as any).lux; delete (s as any).re; delete (s as any).port; expect(() => { W.wealth(s); W.assets(s); W.prestigeScore(s); }).not.toThrow(); });
});
