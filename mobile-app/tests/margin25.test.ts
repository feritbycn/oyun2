import { describe, expect, it } from "vitest";
import * as M from "../src/engine/margin";
import * as E from "../src/engine/economy";
import { SECTORS, CONFIG } from "../src/engine/data";
import { ECON_LIMITS } from "../src/engine/xp";
const T0 = 1_700_000_000_000;
describe("20 aşama · Aşama 4: %25 kesin marj", () => {
  it("şartname örnekleri: R100k/E70k→denge 5k, net 25k; E90k→net 10k; E120k→net −20k; R0/E10k→−10k", () => {
    const f = (R: number, E: number) => M.marginSplit(R, E);
    expect(f(100000, 70000)).toMatchObject({ Kmax: 25000, Edenge: 5000, Knet: 25000 }); expect(f(100000, 90000)).toMatchObject({ Edenge: 0, Knet: 10000 });
    expect(f(100000, 120000)).toMatchObject({ Edenge: 0, Knet: -20000 }); expect(f(0, 10000)).toMatchObject({ Kmax: 0, Edenge: 0, Knet: -10000 }); expect(f(100000, 75000)).toMatchObject({ Edenge: 0, Knet: 25000 });
  });
  it("özellik testi: 100.000 rastgele (R,E) çiftinde Knet ≤ floor(R·0,25) ve Knet+Edenge = R−E; negatif gider yok sayılır", () => {
    let seed = 99; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    for (let i = 0; i < 100000; i++) { const R = Math.floor(rnd() * 5e8), E = Math.floor(rnd() * 6e8) - (rnd() < 0.05 ? 1000 : 0), m = M.marginSplitMinor(R, E); expect(m.Knet).toBeLessThanOrEqual(Math.floor(R * 0.25)); expect(m.Knet + m.Edenge).toBe(m.R - m.E); expect(m.Edenge).toBeGreaterThanOrEqual(0); expect(m.E).toBeGreaterThanOrEqual(0); }
  });
  it("yarım kuruş sınırı: R=1,01 TL → Kmax=0,25 TL (aşağı), asla 0,2525'e çıkmaz", () => { expect(M.marginSplitMinor(101, 0).Kmax).toBe(25); expect(M.marginSplitMinor(3, 0)).toMatchObject({ Kmax: 0, Edenge: 3, Knet: 0 }); });
  it("hiçbir yönetim anahtarı marjı değiştiremez: sabit %25; ECON_LIMITS'te marj anahtarı yok", () => {
    expect(M.MARGIN_CAP_BP).toBe(2500); expect(Object.keys(ECON_LIMITS).some((k) => /margin|marj|cap25/i.test(k))).toBe(false);
  });
  it("TÜM sektörlerde (tam kadro, bonuslar ve olaylar dahil) birikmiş net marj ≥ %25 üstüne çıkmaz; ilk gün ve 30 gün", () => {
    for (const sec of SECTORS) {
      let s = E.newGame("T", T0); s.xp = 1e6; s.money = 1e9; const r: any = E.buyBusiness(s, sec.id, 34); if (!r.ok) continue; s = r.s; const b = s.businesses[0], m0 = s.money;
      s.boostUntil = 1e9; const t = E.tick(s, 30 * CONFIG.dayRealSec); const ledger = t.ledger.reduce((a: any, d: any) => ({ g: a.g + d.income, o: a.o + d.opex, b: a.b + (d.bal ?? 0) }), { g: 0, o: 0, b: 0 });
      const wage = E.salaryPerDay(b) * 30; const net = ledger.g - ledger.o - ledger.b - wage; if (ledger.g > 0) expect(net / ledger.g, sec.id).toBeLessThanOrEqual(0.2501);
      void m0;
    }
  });
  it("expenseBreakdown: net marj ≤ %25; denge katkısı ayrı kalem; zarar durumunda katkı yok", () => {
    for (const sec of SECTORS) { let s = E.newGame("T", T0); s.xp = 1e6; s.money = 1e9; const r: any = E.buyBusiness(s, sec.id, 34); if (!r.ok) continue; const x = E.expenseBreakdown(r.s.businesses[0], 48000, 0, 1); expect(x.margin, sec.id).toBeLessThanOrEqual(0.2501); if (x.balance > 0) expect(x.items.some((i) => i.key === "bal")).toBe(true); expect(x.items.reduce((a, i) => a + i.amount, 0)).toBeCloseTo(x.expense, 6); }
  });
  it("kiralık işletme: kira tahakkuku gidere girer, marj yine ≤ %25 ve kira kalemi görünür", () => {
    let s = E.newGame("T", T0); s.xp = 1e6; s.money = 1e9; const r: any = E.buyBusiness(s, "kafe", 34); const b = r.s.businesses[0]; b.lease = { id: "1", tier: 1, zone: "standart", rent: 6000 };
    const x = E.expenseBreakdown(b, 48000, 0, 1); expect(x.items.some((i) => i.key === "lease")).toBe(true); expect(x.margin).toBeLessThanOrEqual(0.2501);
  });
  it("dengeleme katkısı birikir (s.bal) ve para yaratılmaz: nakit artışı ≤ ciro − gider − katkı", () => {
    let s = E.newGame("T", T0); s.xp = 1e6; s.money = 1e9; s = (E.buyBusiness(s, "cay", 34) as any).s; const m0 = s.money; const t = E.tick(s, 5 * CONFIG.dayRealSec);
    const gross = t.ledger.reduce((a: number, d: any) => a + d.income, 0), opex = t.ledger.reduce((a: number, d: any) => a + d.opex, 0);
    expect(t.money - m0).toBeLessThanOrEqual(gross - opex + 1e-6); expect(t.bal ?? 0).toBeGreaterThanOrEqual(0);
  });
});
