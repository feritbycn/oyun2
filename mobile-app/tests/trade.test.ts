import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as T from "../src/engine/trade";

const T0 = 1_700_000_000_000;
function shop(type = "telefon", cash = 2_000_000) {
  let s = E.newGame("T", T0); s.xp = 1e6; s.money = 1e7;
  const r = E.buyBusiness(s, type, 34); if (!r.ok) throw new Error(r.error); s = r.s; s.money = cash; s.businesses[0].staff = 3;
  return s;
}
const ok = (r: E.Result) => { if (!r.ok) throw new Error(r.error); return r.s; };
const uid = (s: any) => s.businesses[0].uid;

describe("stoklu ticaret", () => {
  it("fiyatlar piyasa/toptan olarak oynar; en pahalı telefon amiral gemisi; ±%10 bandı", () => {
    const its = T.ITEMS.telefon; expect(its[0].name).toBe("iFon 17 Pro Max"); expect(Math.max(...its.map((x) => x.base))).toBe(its[0].base);
    for (let d = 0; d < 200; d++) for (const it of its) { const m = T.marketPrice(it, d); expect(m).toBeGreaterThan(it.base * 0.89); expect(m).toBeLessThan(it.base * 1.11); expect(T.wholesalePrice(it, d)).toBeLessThan(m); }
  });
  it("100 adet toptan alınır, kapasite ve nakit sınırı uygulanır", () => {
    const s = shop(); const a = ok(T.buyStock(s, uid(s), "p11", 100)); const b = a.businesses[0];
    expect(b.stock!.p11.n).toBe(100); expect(a.money).toBeLessThan(s.money);
    expect(T.buyStock(a, uid(a), "p11", 1000).ok).toBe(false);
    expect(T.buyStock(shop("telefon", 1000), uid(s), "p0", 1).ok).toBe(false);
  });
  it("hemen sat: piyasa fiyatından nakit, kâr hesaplanır; bütçeden fazlası reddedilir; üst fiyat daha az sığar", () => {
    const s0 = shop(), s = ok(T.buyStock(s0, uid(s0), "p11", 100)), b = s.businesses[0];
    const m = s.money, r = ok(T.instantSell(s, uid(s), "p11", 100, false)), rb = r.businesses[0];
    const sold = 100 - (rb.stock?.p11?.n ?? 0); expect(sold).toBeGreaterThan(0); expect(r.money).toBeGreaterThan(m);
    const p = ok(T.instantSell(s, uid(s), "p11", 100, true)).businesses[0]; expect(100 - (p.stock?.p11?.n ?? 0)).toBeLessThanOrEqual(sold);
    expect(T.instantSell(s, uid(s), "p5", 1, false).ok).toBe(false); void b;
  });
  it("online pazar: gün geçtikçe satılır (çevrimdışı dahil), %6 komisyon; pahalı fiyat daha yavaş", () => {
    const s0 = shop(), s = ok(T.buyStock(s0, uid(s0), "p11", 100));
    const a = ok(T.listOnline(s, uid(s), "p11", 50, 1.0)), c = ok(T.listOnline(s, uid(s), "p11", 50, 1.15));
    const x = structuredClone(a), y = structuredClone(c); E.advance(x, 3); E.advance(y, 3);
    const sx = 50 - (x.businesses[0].lst?.[0]?.qty ?? 0), sy = 50 - (y.businesses[0].lst?.[0]?.qty ?? 0);
    expect(sx).toBeGreaterThan(0); expect(sy).toBeLessThan(sx); expect(x.money).toBeGreaterThan(a.money - 5000);
    expect(T.listOnline(s, uid(s), "p11", 10, 2).ok).toBe(false);
    const cc = ok(T.cancelListing(a, uid(a), a.businesses[0].lst![0].id)); expect(cc.businesses[0].stock!.p11.n).toBe(100); expect(cc.businesses[0].lst!.length).toBe(0);
  });
  it("sömürü yok: toptan al → hemen sat döngüsü 30 günde makul kâr verir (işletme maliyetinin çok altında)", () => {
    let s = shop("telefon", 1_500_000); const m0 = s.money;
    for (let d = 0; d < 30; d++) {
      for (const it of T.ITEMS.telefon) { const r = T.buyStock(s, uid(s), it.id, 10); if (r.ok) s = r.s; }
      for (const it of T.ITEMS.telefon) for (const pr of [true, false]) { const b = s.businesses[0], n = b.stock?.[it.id]?.n ?? 0; if (n > 0) { const r = T.instantSell(s, uid(s), it.id, n, pr); if (r.ok) s = r.s; } }
      E.advance(s, 1);
    }
    expect(s.money - m0).toBeLessThan(E.setupCost("telefon", 34) * 1.5);
  });
  it("stok net servete maliyetiyle yansır: alım serveti değiştirmez", () => {
    const s = shop(), w0 = E.netWorth(s), a = ok(T.buyStock(s, uid(s), "p3", 20)); expect(Math.abs(E.netWorth(a) - w0)).toBeLessThan(5);
  });
  it("galeri ve lüks galeri de ticaret yapar; ticaret olmayan sektörde yok", () => {
    expect(T.hasTrade("galeri")).toBe(true); expect(T.hasTrade("luxgaleri")).toBe(true); expect(T.hasTrade("bakkal")).toBe(false);
    const g = shop("galeri", 5_000_000); expect(T.buyStock(g, uid(g), "c0", 3).ok).toBe(true);
  });
});
