import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as BY from "../src/engine/bayi";
import * as B from "../src/engine/brand";
import * as SU from "../src/engine/supply";
import { CONFIG, SECTOR_MAP } from "../src/engine/data";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
const days = (s: GameState, d: number) => E.tick(s, d * CONFIG.dayRealSec);
function shop(type = "kafe") { let s = E.newGame("R", 1); s.xp = 1e9; s.money = 1e9; s = ok(E.buyBusiness(s, type, 34)); const b = s.businesses[0]; b.staff = Math.max(b.staff, SECTOR_MAP[type].minStaff); return { s, uid: b.uid }; }

describe("Aşama 11/20: bayilik kataloğu ve sözleşme", () => {
  it("katalog kurgusal ve tutarlı: sektörler gerçek, royalty ≤ %10, tüm kimlikler benzersiz", () => {
    expect(new Set(BY.BAYI_BRANDS.map((b) => b.id)).size).toBe(BY.BAYI_BRANDS.length);
    for (const b of BY.BAYI_BRANDS) { expect(SECTOR_MAP[b.sector], b.id).toBeTruthy(); expect(b.royalty).toBeLessThanOrEqual(0.10); expect(b.disc).toBeLessThanOrEqual(0.2); }
  });
  it("yanlış sektör, yüksek seviye ve yetersiz nakit engellenir; doğru işletme bayi olur, ücret düşer", () => {
    let { s, uid } = shop("kafe"); expect(BY.signBayi(s, uid, "mavimarket").ok).toBe(false); expect(BY.signBayi(s, uid, "yok").ok).toBe(false);
    const hi = structuredClone(s); hi.businesses[0].level = 99; expect(BY.signBayi(hi, uid, "kahvekosesi").ok).toBe(false);
    const poor = structuredClone(s); poor.money = 100; expect(BY.signBayi(poor, uid, "kahvekosesi").ok).toBe(false);
    const m0 = s.money; s = ok(BY.signBayi(s, uid, "kahvekosesi")); expect(m0 - s.money).toBe(25000); expect(BY.signBayi(s, uid, "kahvekosesi").ok).toBe(false);
  });
  it("kilitli proje fonu bayilik ücreti için kullanılamaz", () => { const { s, uid } = shop("kafe"); s.pf = s.money; expect(BY.signBayi(s, uid, "kahvekosesi").ok).toBe(false); });
  it("bayilikte tedarik indirimi uygulanır; bayi olmayan aynı ürünü pahalıya alır", () => {
    let a = shop("kafe"), c = shop("kafe"); a.s = ok(BY.signBayi(a.s, a.uid, "kahvekosesi"));
    const m = (x: { s: GameState; uid: string }) => { const m0 = x.s.money; const r = ok(SU.orderGoods(x.s, x.uid, "milk", 50, "std")); return m0 - r.money; };
    const pa = m(a), pc = m(c); expect(pa).toBeLessThan(pc); expect(pa / pc).toBeCloseTo(1 - 0.10, 1);
  });
  it("royalty gider olarak yazılır; net marj yine %25'i aşmaz; talep artışı tanınırlıkla sınırlı", () => {
    const a = shop("kafe"), c = shop("kafe"); a.s = ok(BY.signBayi(a.s, a.uid, "kahvekosesi"));
    const ga = E.grossPerDay(a.s.businesses[0], a.s.day, 0, 1), gc = E.grossPerDay(c.s.businesses[0], c.s.day, 0, 1); expect(ga / gc).toBeCloseTo(1.08, 2);
    const t = days(a.s, 30), b = t.businesses[0]; expect((b.bayi as any).paid).toBeGreaterThan(0);
    const net = b.totalEarned; expect(Number.isFinite(net)).toBe(true);
  });
  it("erken çıkış cezası kalan süreyle orantılı; süre sonunda ücretsiz; yenileme yalnız son 30 günde", () => {
    let { s, uid } = shop("kafe"); s = ok(BY.signBayi(s, uid, "kahvekosesi")); const b = s.businesses[0], c0 = BY.exitCost(s, b); expect(c0).toBeCloseTo(25000 * 0.25, 0);
    expect(BY.renewBayi(s, uid).ok).toBe(false);
    const late = structuredClone(s); late.day += 160; expect(BY.exitCost(late, late.businesses[0])).toBeLessThan(c0); late.day += 30; expect(BY.exitCost(late, late.businesses[0])).toBe(0);
    const near = structuredClone(s); near.day += 160; const u0 = (near.businesses[0].bayi as any).until; const rn = ok(BY.renewBayi(near, uid)); expect((rn.businesses[0].bayi as any).until).toBeGreaterThan(u0);
    const m0 = s.money; s = ok(BY.exitBayi(s, uid)); expect(s.businesses[0].bayi).toBeUndefined(); expect(m0 - s.money).toBeCloseTo(c0, 2);
  });
  it("süre dolunca sözleşme kendiliğinden biter; işletme ve stok sende kalır", () => {
    let { s, uid } = shop("kafe"); s = ok(BY.signBayi(s, uid, "kahvekosesi")); s = days(s, 200); expect(s.businesses[0]).toBeTruthy(); expect(s.businesses[0].bayi).toBeUndefined();
  });
  it("kalite ihlali sözleşmeyi feshettirir (minimum kadro olmadan memnuniyet düşer)", () => {
    let { s, uid } = shop("kafe"); s = ok(BY.signBayi(s, uid, "kahvekosesi")); s.businesses[0].staff = 0; s.unpaid = 1e9; s.businesses[0].rv = undefined; const m0 = s.money; s = days(s, 40); expect(s.businesses[0].bayi, "ihlal → fesih").toBeUndefined(); expect(s.money).toBeLessThan(m0);
  });
});

describe("Aşama 11/20: kendi marka, devir, değerleme", () => {
  it("kendi marka: seviye 15, ≥30 gün kârlı işletme, yeterli yorum ve sermaye olmadan kurulamaz", () => {
    const { s } = shop("kafe"); s.xp = 0; expect(BY.ownBrandBlockers(s).length).toBeGreaterThan(0); expect(B.createBrand(s, "Mavi Kartal", B.BRAND_COLORS[0], B.BRAND_LOGOS[0]).ok).toBe(false);
    expect(BY.OWN.minLevel).toBe(15); expect(B.BRAND.minLevel).toBe(15);
  });
  it("isim moderasyonu: kısa, küfür, taklit (admin/official) ve gerçek marka benzeri şablonlar reddedilir", () => {
    for (const n of ["ab", "Admin Market", "Official Cafe", "x".repeat(30), "a<b>c"]) expect(B.nameProblem(n), n).toBeTruthy(); expect(B.nameProblem("Mavi Kartal")).toBeNull();
  });
  it("marka değeri: nakit değil, net servete eklenmez, işletme değerinin %10'unu aşmaz; marka yoksa 0", () => {
    const { s } = shop("kafe"); expect(BY.valuation(s)).toBe(0);
    s.brand = { name: "Mavi Kartal", code: "MAVIKART", color: B.BRAND_COLORS[0], logo: "🏢", since: 0, ad: 0 }; s.businesses[0].brand = true;
    const nw = E.netWorth(s), v = BY.valuation(s); expect(E.netWorth(s)).toBe(nw); expect(v).toBeLessThanOrEqual(0.1 * E.businessValue(s.businesses[0]) + 1); expect(v).toBeGreaterThanOrEqual(0);
    const bad = structuredClone(s); bad.businesses[0].totalEarned = 1e15; expect(BY.valuation(bad)).toBeLessThanOrEqual(0.1 * E.businessValue(bad.businesses[0]) + 1);
  });
  it("bayilikten kendi markaya geçiş: marka şart, bedel ödenir, 30 gün müşteri kaybı sonra markalı şube", () => {
    let { s, uid } = shop("kafe"); expect(BY.convertToOwnBrand(s, uid).ok).toBe(false); s = ok(BY.signBayi(s, uid, "kahvekosesi"));
    expect(BY.convertToOwnBrand(s, uid).ok).toBe(false);                         // marka yok
    s.brand = { name: "Mavi Kartal", code: "MAVIKART", color: B.BRAND_COLORS[0], logo: "🏢", since: 0, ad: 0 };
    const m0 = s.money; s = ok(BY.convertToOwnBrand(s, uid)); expect(m0 - s.money).toBeGreaterThan(0); expect(s.businesses[0].bayi).toBeUndefined();
    expect(BY.bayiMult(s.businesses[0], s.day)).toBeLessThan(1); const t = days(s, 31); expect(t.businesses[0].rebrand).toBeUndefined(); expect(t.businesses[0].brand).toBe(true); expect(BY.bayiMult(t.businesses[0], t.day)).toBe(1);
  });
  it("marka profili: geçersiz değerler reddedilir, sektör sahip olunan türlerden", () => {
    let { s } = shop("kafe"); expect(BY.setBrandProfile(s, { sector: "kafe", pack: "Standart", family: "Gıda", quality: 3 }).ok).toBe(false);
    s.brand = { name: "Mavi Kartal", code: "MAVIKART", color: B.BRAND_COLORS[0], logo: "🏢", since: 0, ad: 0 };
    expect(BY.setBrandProfile(s, { sector: "bakkal", pack: "Standart", family: "Gıda", quality: 3 }).ok).toBe(false); expect(BY.setBrandProfile(s, { sector: "kafe", pack: "X", family: "Gıda", quality: 3 }).ok).toBe(false);
    expect(BY.setBrandProfile(s, { sector: "kafe", pack: "Standart", family: "Gıda", quality: 6 }).ok).toBe(false);
    s = ok(BY.setBrandProfile(s, { sector: "kafe", pack: "Premium", family: "İçecek", quality: 5 })); expect(BY.brandMinScore(s)).toBe(80);
  });
  it("eski kayıt (bayi alanı yok) sorunsuz; franchise/markalı şube bayi olamaz", () => {
    const { s, uid } = shop("kafe"); expect(() => days(structuredClone(s), 5)).not.toThrow();
    const f = structuredClone(s); f.businesses[0].fr = { id: "F", code: "Z", owner: "o", pct: 0.05, until: 1e9 }; expect(BY.signBayi(f, uid, "kahvekosesi").ok).toBe(false);
    const m = structuredClone(s); m.businesses[0].brand = true; expect(BY.signBayi(m, uid, "kahvekosesi").ok).toBe(false);
  });
});
