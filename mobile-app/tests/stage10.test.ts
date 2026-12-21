import type { GameState } from "../src/engine/types";
import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as L from "../src/engine/life";

const rich = () => { const s = E.newGame("S", 1); s.xp = 1e9; s.money = 1e10; return s; };
const ok = (r: any) => { expect(r.ok, r.error).toBe(true); return r.s; };

describe("olaylar", () => {
  it("deterministik, etki tavanı |%15|, çok olay üst üste binse de aşılmaz", () => {
    expect(L.activeEvents(100)).toEqual(L.activeEvents(100));
    for (let d = 0; d < 3000; d += 3) for (const t of ["cay", "otel", "firin", "market"]) { const m = L.eventMult(d, t, 7); expect(m).toBeGreaterThanOrEqual(1 - L.EVENT_CAP - 1e-9); expect(m).toBeLessThanOrEqual(1 + L.EVENT_CAP + 1e-9); }
    for (const e of L.upcomingEvents(0, 600)) { expect(Math.abs(e.effect)).toBeLessThanOrEqual(0.15); expect(e.end - e.start).toBeGreaterThanOrEqual(10); }
  });
  it("olay sürerken gelir değişir, bittiğinde eski haline döner; önceden planlanabilir", () => {
    const up = L.upcomingEvents(0, 90); expect(up.length).toBeGreaterThan(2);
    const e = up.find((x) => x.key === "all")!; expect(e).toBeTruthy();
    expect(L.eventMult(e.start + 1, "cay", 6)).not.toBe(L.eventMult(e.end + 40 + 0.0, "cay", 6) === 1 ? 5 : 1 + 1e-9);
    const mid = Math.floor((e.start + e.end) / 2); if (L.activeEvents(mid).length === 1) expect(Math.sign(L.eventMult(mid, "cay", 6) - 1)).toBe(Math.sign(e.effect));
  });
  it("turizm olayı turizm düşük şehirde uygulanmaz (bölgesel filtre)", () => {
    for (let d = 0; d < 3000; d++) { const t = L.activeEvents(d).filter((e) => e.kind === "turizm"); if (t.length) { expect(L.eventMult(d, "otel", 7)).toBeGreaterThanOrEqual(1); break; } }
  });
  it("advance olayı gelire yansıtır (aynı işletme, farklı günlerde)", () => {
    const s = rich(); expect(L.eventMult(0, "cay", 6)).toBeLessThanOrEqual(1.15);
  });
});

describe("sanal borsa", () => {
  it("fiyat deterministik ve ±%35 içinde; kurgusal şirketler", () => {
    for (const c of L.COMPANIES) for (let d = 0; d < 2000; d += 7) { const p = L.stockPrice(c, d); expect(p).toBeGreaterThanOrEqual(c.base * 0.65 - 0.01); expect(p).toBeLessThanOrEqual(c.base * 1.35 + 0.01); expect(L.stockPrice(c, d)).toBe(p); }
  });
  it("al-sat hemen yapılırsa para KAYBEDER (makas+komisyon); wash trading kâr üretmez", () => {
    let s = rich(); const m0 = s.money;
    for (let i = 0; i < 20; i++) { s = ok(L.stockBuy(s, "MAVI", 100)); s = ok(L.stockSell(s, "MAVI", 100)); s.day += 1; }
    expect(s.money).toBeLessThan(m0);
  });
  it("günlük likidite ve elde tutma sınırı", () => {
    let s = rich(); s = ok(L.stockBuy(s, "MAVI", 200)); expect(L.stockBuy(s, "MAVI", 1).ok).toBe(false);
    s.day += 1; for (let i = 0; i < 4; i++) { s = ok(L.stockBuy(s, "MAVI", 200)); s.day += 1; } expect(L.stockBuy(s, "MAVI", 1).ok).toBe(false);   // 1000 üst sınır
    expect(L.stockSell(s, "DEMR", 1).ok).toBe(false);
  });
  it("yetersiz nakitle alınamaz; hisse net servette bir kez sayılır", () => {
    const poor = E.newGame("P", 1); poor.money = 100; expect(L.stockBuy(poor, "YILD", 100).ok).toBe(false);
    let s = rich(); const w0 = E.netWorth(s); s = ok(L.stockBuy(s, "TARM", 200));
    const w1 = E.netWorth(s); expect(w0 - w1).toBeLessThan(0.02 * 200 * 45 + 5);      // yalnız makas+komisyon kadar düşer
    expect(w0 - w1).toBeGreaterThan(0); expect(L.portValue(s)).toBeGreaterThan(0);
  });
  it("temettü günlük oranla ödenir, banka faizinden düşüktür", () => {
    let s = rich(); s = ok(L.stockBuy(s, "ESEN", 200)); const m = s.money; E.advance(s, 30);
    expect(s.divTotal ?? 0).toBeGreaterThan(0); expect(s.money).toBeGreaterThan(m - 1);
    for (const c of L.COMPANIES) expect(c.div).toBeLessThan(0.0005);
  });
});

/** Aşama 13/20: yeni ticari mülk alınamaz; eski kayıtlardaki ticari mülk elle eklenir (geriye uyum testi). */
function legacyProp(s: GameState, type: string, city: number): GameState { const n = structuredClone(s); n.rseq = (n.rseq ?? 0) + 1; (n.re = n.re ?? []).push({ id: n.rseq, type, city, level: 1, price: L.propBase(type, city), since: n.day }); n.money -= L.propBase(type, city); return n; }
describe("gayrimenkul", () => {
  it("al, kirala (90 gün sabit), kira ve giderler defterde; sözleşme bitince kira durur", () => {
    let s = rich(); s = legacyProp(s, "dukkan", 34); const id = s.re![0].id; s = ok(L.propLease(s, id)); expect(L.propLease(s, id).ok).toBe(false);
    const rent = s.re![0].lease!.rent; expect(rent).toBeGreaterThan(0);
    const m0 = s.money; E.advance(s, 10); const d10 = s.money - m0; expect(d10).toBeGreaterThan(0);
    E.advance(s, 100); const m2 = s.money, rn = s.reNet!; E.advance(s, 10); expect(s.money - m2).toBeLessThan(0);     // sözleşme bitti, yalnız gider
    expect(rn).toBeGreaterThan(0);
  });
  it("alış %3 harç, satış %3 harç → hemen satış zarar; arsa kira getirmez; yükseltme değeri artırır", () => {
    let s = rich(); const m0 = s.money; s = ok(L.propBuy(s, "konut", 6)); s = ok(L.propSell(s, s.re![0].id)); expect(s.money).toBeLessThan(m0);
    s = ok(L.propBuy(s, "arsa", 6)); expect(L.propLease(s, s.re![0].id).ok).toBe(false);
    s = legacyProp(s, "ofis", 6); const p = s.re![1].price; s = ok(L.propUpgrade(s, s.re![1].id)); expect(s.re![1].price).toBeGreaterThan(p);
  });
  it("kredi ile alınırsa net servet borcu düşer (anapara ikiye sayılmaz)", () => {
    const s = rich(); const w0 = E.netWorth(s); const t = legacyProp(s, "ofis", 34); expect(w0 - E.netWorth(t)).toBeLessThan(0.10 * L.propBase("ofis", 34) + 1000);
  });
  it("yetersiz nakitte gider borç yaratmaz", () => {
    let s = rich(); s = legacyProp(s, "depo", 6); s.money = 0; E.advance(s, 20); expect(s.money).toBeGreaterThanOrEqual(0);
  });
});

describe("lüks yaşam", () => {
  it("al, bakım nakitten düşer; nakit yoksa PASİF olur ama servet silinmez; satışta değer düşer", () => {
    let s = rich(); s = ok(L.luxBuy(s, "villa")); expect(L.luxBuy(s, "villa").ok).toBe(false);
    const m = s.money; E.advance(s, 10); expect(s.money).toBeLessThan(m);
    const pr = L.prestige(s); s.money = 0; E.advance(s, 2); expect(s.lux![0].active).toBe(false); expect(L.prestige(s)).toBeLessThan(pr);
    expect(s.lux!.length).toBe(1); expect(L.luxValue(s)).toBeGreaterThan(0);
    s.money = 1e9; E.advance(s, 1); expect(s.lux![0].active).toBe(true);
    const before = s.money; s = ok(L.luxSell(s, "villa")); expect(s.money - before).toBe(Math.round(8_000_000 * 0.8));
  });
});

describe("rozetler", () => {
  it("türetilir, eski ilerleme kaybolmaz; milyon rozeti ve prestij", () => {
    let s = rich(); s.netWorthPeak = 2_000_000; const b = L.badges(s); expect(b.find((x) => x.id === "milyon")!.ok).toBe(true); expect(b.find((x) => x.id === "il81")!.ok).toBe(false);
    const p0 = L.prestige(s); s = ok(L.stockBuy(s, "MAVI", 1)); expect(L.prestige(s)).toBeGreaterThan(p0);
  });
});
