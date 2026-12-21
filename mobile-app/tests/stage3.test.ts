import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import { CONFIG, SECTORS } from "../src/engine/data";

const T0 = 1_700_000_000_000;
const withB = (type = "bakkal") => { let s = E.newGame("T", T0); s.xp = 1e6; s.money = 1e9; s = (E.buyBusiness(s, type, 1) as any).s; const u = s.businesses[0].uid; const sec = SECTORS.find((x) => x.id === type)!; for (let i = 0; i < 80; i++) { const r: any = E.hire(s, u); if (!r.ok) break; s = r.s; } s.money = 1e9; return s; };

describe("Aşama 3: ciro / gider / net kâr", () => {
  it("1.000 TL ciro, %25 marj → 750 gider (300/200/100/75/50/25) ve 250 net", () => {
    const r = E.splitExpenses(1000, 0.25), by = Object.fromEntries(r.map((x) => [x.key, x.amount]));
    expect(r.reduce((a, x) => a + x.amount, 0)).toBeCloseTo(750, 6);
    expect(by.cogs).toBeCloseTo(300, 6); expect(by.wage).toBeCloseTo(200, 6); expect(by.rent).toBeCloseTo(100, 6); expect(by.tax).toBeCloseTo(75, 6); expect(by.energy).toBeCloseTo(50, 6); expect(by.logistics).toBeCloseTo(25, 6);
    expect(1000 - r.reduce((a, x) => a + x.amount, 0)).toBeCloseTo(250, 6);
  });
  it("1.000 TL ciro, %20 marj → 800 gider, 200 net; vergi giderin İÇİNDE (ikinci kesinti yok)", () => {
    const r = E.splitExpenses(1000, 0.2); expect(r.reduce((a, x) => a + x.amount, 0)).toBeCloseTo(800, 6); expect(1000 - 800).toBe(200);
    expect(r.find((x) => x.key === "tax")!.amount).toBeCloseTo(80, 6);
  });
  it("her sektörde tam kadro günlük ortalama net marj pozitif ve makul (%15–%70); gider dökümü ciro − net'e eşit", () => {
    for (const sec of SECTORS) {
      const s = withB(sec.id), b = s.businesses[0]; let g = 0, n = 0;
      for (let d = 0; d < 96; d++) { const x = E.expenseBreakdown(b, d + 48000, 0, 1); g += x.gross; n += x.net; expect(x.expense + x.net, sec.id).toBeCloseTo(x.gross, 6); expect(x.items.reduce((a, i) => a + i.amount, 0), sec.id).toBeCloseTo(x.expense, 6); }
      expect(n / g, sec.id).toBeGreaterThan(0.15); expect(n / g, sec.id).toBeLessThan(0.7);
    }
  });
  it("yatırım harcaması (işletme alımı) ciro değildir: alım sonrası ciro/gider defteri değişmez", () => {
    const s0 = E.newGame("T", T0); s0.xp = 1e6; const s1 = (E.buyBusiness(s0, "cay", 34) as any).s;
    expect(s1.ledger.reduce((a: number, d: any) => a + d.income + d.opex, 0)).toBe(0);
  });
  it("gelir artırıcı yalnız baz net kârı ikiye katlar (ciro ×2 / gider sabit → kâr ×5 hilesi yok)", () => {
    const base = withB(); const a = E.tick(structuredClone(base), CONFIG.dayRealSec).money - base.money;
    const bs = (E.adBoost(base, T0) as any).s; const c = E.tick(bs, CONFIG.dayRealSec).money - base.money;
    expect(c / a).toBeGreaterThan(1.15); expect(c / a).toBeLessThan(2.05);
  });
  it("genel merkez aidatı: ilk 7 gerçek gün muaf, sonra işletme değerine bağlı, nakitle sınırlı (borç yaratmaz)", () => {
    const s = withB(); expect(E.hqFeePerDay(s)).toBe(0);
    s.day = E.HQ_GRACE_DAYS + 1; expect(E.hqFeePerDay(s)).toBeCloseTo(E.businessValue(s.businesses[0]) * E.HQ_RATE, 6);
    s.money = 0; const hq = E.hqFeePerDay(s) * 5; const t = E.tick(s, 5 * CONFIG.dayRealSec); expect(t.money).toBeGreaterThanOrEqual(-1e-9); expect(hq).toBeGreaterThan(0);
    const none = E.newGame("T", T0); none.day = 5000; expect(E.hqFeePerDay(none)).toBe(0);
  });
  it("kredi anaparası kâr gideri değildir; kredi çekmek ciro/gider defterine yazılmaz", async () => {
    const K = await import("../src/engine/bankops"); const s = withB(); s.businesses[0].level = 60; s.xp = 1e8;
    const before = s.ledger.length; const r = K.takeLoan(s, "isletme", 10_000, 12); if (r.ok) expect(r.s.ledger.reduce((a: number, d: any) => a + d.opex, 0)).toBe(s.ledger.reduce((a: number, d: any) => a + d.opex, 0)); void before;
  });
  it("merhametli kurtarma: işletmesiz ve parasız oyuncu destek alır; 3 kez ve 1 gün arayla sınırlı", () => {
    let s = E.newGame("T", T0); s.money = 100; expect(E.rescueEligible(s)).toBe(true);
    s = (E.rescue(s) as any).s; expect(s.money).toBe(100 + E.RESCUE.amount);
    s.money = 50; expect(E.rescue(s).ok).toBe(false);                    // 1 gün dolmadı
    for (let i = 0; i < 2; i++) { s.day += 300; s.money = 50; s = (E.rescue(s) as any).s; }
    s.day += 300; s.money = 50; expect(E.rescue(s).ok).toBe(false);      // 3. haktan sonra yok
    const hasB = withB(); hasB.money = 0; expect(E.rescueEligible(hasB)).toBe(false);
  });
  it("çok yüksek rakamlarda gider dökümü sonlu ve tutarlı", () => {
    const s = withB("avm"); const b = s.businesses[0]; b.level = 200; b.stars = 5; const d = E.expenseBreakdown(b, 100000, 0, 1);
    expect(Number.isFinite(d.gross)).toBe(true); expect(d.expense + d.net).toBeCloseTo(d.gross, 3);
  });
});
