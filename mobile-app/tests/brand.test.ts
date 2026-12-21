import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as B from "../src/engine/brand";
import { CONFIG } from "../src/engine/data";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
function base(types = ["cay", "bakkal", "manav", "kafe", "restoran", "tamir"]) {
  let s = E.newGame("B", 1); s.xp = 1e9; s.money = 1e10;
  types.forEach((t, i) => { s = ok(E.buyBusiness(s, t, 1 + i)); const u = s.businesses[s.businesses.length - 1].uid; for (let k = 0; k < 6; k++) { const r: any = E.hire(s, u); if (r.ok) s = r.s; } });
  // Aşama 11/20: kendi marka şartı (≥30 gün kârlı geçmiş + yeterli yorum/puan)
  for (const b of s.businesses) { b.founded = s.day - 100; b.totalEarned = Math.max(b.totalEarned, 1000); (b as any).rv = { wn: 100, ws: 480, n: 100, sum: 480, last: [], days: [], seen: [] }; }
  return s;
}
describe("Aşama 8: marka", () => {
  it("isim moderasyonu, kod, kurma şartları", () => {
    expect(B.nameProblem("ab")).toBeTruthy(); expect(B.nameProblem("Amk Market")).toBeTruthy(); expect(B.nameProblem("<script>")).toBeTruthy(); expect(B.nameProblem("Admin Resmi")).toBeTruthy(); expect(B.nameProblem("Mavi Kartal")).toBeNull();
    expect(B.codeOf("Mavi Kartal")).toBe("MAVIKART");
    const low = E.newGame("B", 1); low.money = 1e9; expect((B.createBrand(low, "Mavi Kartal", B.BRAND_COLORS[0], B.BRAND_LOGOS[0]) as any).ok).toBe(false);
    let s = base(); expect((B.createBrand(s, "Mavi Kartal", "#000", B.BRAND_LOGOS[0]) as any).ok).toBe(false);
    s = ok(B.createBrand(s, "Mavi Kartal", B.BRAND_COLORS[1], B.BRAND_LOGOS[2])); expect(s.brand!.code).toBe("MAVIKART"); expect((B.createBrand(s, "Başka", B.BRAND_COLORS[1], B.BRAND_LOGOS[2]) as any).ok).toBe(false);
  });
  it("bağla/ayır; bonus sınırlı (≤%8), kalite standardı olmadan yok; marka değeri net servete EKLENMEZ", () => {
    let s = base(); s = ok(B.createBrand(s, "Mavi Kartal", B.BRAND_COLORS[1], B.BRAND_LOGOS[2]));
    expect(B.brandBonus(s)).toBe(0); const nw0 = E.netWorth(s);
    for (const b of s.businesses) s = ok(B.linkBranch(s, b.uid, true));
    const bonus = B.brandBonus(s); expect(bonus).toBeGreaterThan(0); expect(bonus).toBeLessThanOrEqual(0.06 + 1e-9);
    expect(E.netWorth(s)).toBe(nw0); expect(B.brandValue(s)).toBeGreaterThanOrEqual(0);
    s = ok(B.brandAd(s, 1e9)); expect(B.brandBonus(s)).toBeLessThanOrEqual(0.08 + 1e-9);              // reklam üst sınırı
    const sick = structuredClone(s); sick.unpaid = 1e12; for (const b of sick.businesses) b.staff = 0; expect(B.brandBonus(sick)).toBe(0);
    s = ok(B.linkBranch(s, s.businesses[0].uid, false)); expect(s.businesses[0].brand).toBeUndefined();
    expect(B.chainReport(s).rows.length).toBe(s.businesses.length - 1);
  });
  it("bonus gerçek geliri artırır ama marka bağlı olmayan şube etkilenmez; reklam söner", () => {
    let s = base(["bakkal", "bakkal"]); s = ok(B.createBrand(s, "Zincir X", B.BRAND_COLORS[0], B.BRAND_LOGOS[0])); s = ok(B.linkBranch(s, s.businesses[0].uid, true));
    const t = E.tick(structuredClone(s), CONFIG.dayRealSec); const g0 = t.businesses[0].totalEarned, g1 = t.businesses[1].totalEarned; expect(g0).toBeGreaterThan(g1 * 0.99);
    s = ok(B.brandAd(s, 5000)); const a0 = s.brand!.ad; const t2 = E.tick(s, 10 * CONFIG.dayRealSec); expect(t2.brand!.ad).toBeLessThan(a0);
  });
  it("franchise komisyonu yalnız pozitif net kârdan, yüzdesi kadar düşer ve birikir; süre bitince durur", () => {
    let s = base(["bakkal"]); const b = s.businesses[0]; b.fr = { id: "F1", code: "X", owner: "o", pct: 0.1, until: 1e9 };
    const ref = E.tick(structuredClone({ ...s, businesses: [{ ...b, fr: undefined }] }), CONFIG.dayRealSec).money - s.money;
    const t = E.tick(structuredClone(s), CONFIG.dayRealSec); const got = t.money - s.money, acc = t.frAccrued!.F1;
    expect(acc).toBeGreaterThan(0); expect(got + acc).toBeCloseTo(ref, 0); expect(acc / ref).toBeCloseTo(0.1, 1);
    s.businesses[0].fr!.until = -1; expect(E.tick(structuredClone(s), CONFIG.dayRealSec).frAccrued?.F1 ?? 0).toBe(0);
  });
});
describe("Aşama 8: holding", () => {
  it("kurma şartları: seviye, işletme, sektör çeşitliliği, likidite; ad moderasyonu", () => {
    const poor = E.newGame("H", 1); expect((B.createHolding(poor, "Test Holding") as any).ok).toBe(false);
    const few = base(["cay", "cay", "cay", "cay", "cay", "cay"]); expect(B.holdingCheck(few).join()).toContain("farklı sektör");
    let s = base(); s.money = 1e5; expect(B.holdingCheck(s).join()).toContain("Likidite"); s.money = 1e10; expect((B.createHolding(s, "Amk Holding") as any).ok).toBe(false);
    s = ok(B.createHolding(s, "Atlas Holding")); expect(s.holding!.cash).toBe(0); expect((B.createHolding(s, "Atlas 2") as any).ok).toBe(false);
  });
  it("iştirak net kazancı holding kasasına akar; net servet çift sayılmaz; aktarım kuralları", () => {
    let s = base(); s = ok(B.createHolding(s, "Atlas Holding")); const uid = s.businesses[0].uid; s = ok(B.holdAssign(s, uid, true));
    const m0 = s.money, w0 = E.netWorth(s); const t = E.tick(structuredClone(s), 5 * CONFIG.dayRealSec); expect(t.holding!.cash).toBeGreaterThan(0);
    const z = structuredClone(t); z.holding!.cash = 0; expect(Math.abs(E.netWorth(t) - E.netWorth(z) - t.holding!.cash)).toBeLessThanOrEqual(1);   // kasa bir kez sayılır
    void m0; void w0;
    let h = ok(B.holdTransfer(s, "in", 1_000_000)); expect(E.netWorth(h)).toBe(E.netWorth(s));                    // kişisel→holding net serveti değiştirmez
    expect((B.holdTransfer(h, "out", 600_000) as any).ok).toBe(false);                                           // %25 sınırı
    h = ok(B.holdTransfer(h, "out", 250_000)); expect((B.holdTransfer(h, "out", 1000) as any).ok).toBe(false);   // 1 gün bekleme
    expect(E.netWorth(h)).toBe(E.netWorth(s)); h.day += 2; h = ok(B.holdTransfer(h, "out", 1000)); expect(h.hlog!.length).toBeGreaterThan(2);
  });
  it("CEO: bedel kasadan, iştiraklere küçük bonus, günlük maaş; kasa yetmezse atanamaz", () => {
    let s = base(); s = ok(B.createHolding(s, "Atlas Holding")); expect((B.hireCeo(s) as any).ok).toBe(false);
    s = ok(B.holdTransfer(s, "in", 5e6)); s = ok(B.holdAssign(s, s.businesses[0].uid, true)); s = ok(B.hireCeo(s)); expect(s.holding!.cash).toBe(4.5e6);
    const r = B.holdingReport(s); expect(r.subs).toBe(1); expect(r.ceoDaily).toBeGreaterThan(0); expect(B.ceoBonus(s, s.businesses[0])).toBe(0.03); expect(B.ceoBonus(s, s.businesses[1])).toBe(0);
  });
  it("eski kayıt (brand/holding yok) sorunsuz çalışır; franchise şube markaya/holdinge bağlanamaz", () => {
    let s = base(["bakkal"]); delete (s as any).brand; delete (s as any).holding; expect(() => E.tick(structuredClone(s), 100)).not.toThrow();
    s.brand = { name: "A B C", code: "ABC", color: B.BRAND_COLORS[0], logo: "🏢", since: 0, ad: 0 }; s.businesses[0].fr = { id: "F", code: "Z", owner: "o", pct: 0.05, until: 1e9 };
    expect((B.linkBranch(s, s.businesses[0].uid, true) as any).ok).toBe(false);
  });
});
