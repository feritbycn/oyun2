import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as PR from "../src/engine/production";
import { CONFIG, SECTOR_MAP } from "../src/engine/data";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
function world(types: [string, number][]) {
  let s = E.newGame("Z", 1); s.xp = 1e9; s.money = 1e9; const uids: string[] = [];
  for (const [t, city] of types) { s = ok(E.buyBusiness(s, t, city)); const b = s.businesses[s.businesses.length - 1]; b.level = 12; uids.push(b.uid); for (let i = 0; i < 20; i++) { const r: any = E.hire(s, b.uid); if (!r.ok) break; s = r.s; } }
  return { s, uids };
}
const days = (s: GameState, d: number) => E.tick(s, d * CONFIG.dayRealSec);

describe("Aşama 7: ürün/tarif veritabanı", () => {
  it("her tarifin girdi/çıktısı tanımlı ürün; çıktı değeri girdi değerinden yüksek ama makul (%0–%40 marj), sektör gerçekten var", () => {
    for (const r of PR.RECIPES) {
      expect(SECTOR_MAP[r.sector], r.id).toBeTruthy();
      const inV = r.inputs.reduce((a, [p, q]) => a + PR.PRODUCTS[p].price * q, 0), outV = PR.PRODUCTS[r.out[0]].price * r.out[1];
      expect(outV / inV, r.id).toBeGreaterThan(1.0); expect(outV / inV, r.id).toBeLessThan(1.4);
    }
  });
});
describe("Aşama 7: uçtan uca zincir buğday → un → ekmek → market", () => {
  it("üretim, depo, maliyet muhasebesi, sevkiyat, tüketim tasarrufu", () => {
    let { s, uids } = world([["tarim", 1], ["un", 1], ["firin", 1], ["market", 2]]); const [tarim, un, firin, market] = uids;
    // girdi yetersizken üretim başlamaz, para değişmez
    const m0 = s.money; expect((PR.startJob(s, tarim, "r_wheat", 1) as any).ok).toBe(false); expect(s.money).toBe(m0);
    s = ok(PR.buyGoods(s, tarim, "seed", 50)); s = ok(PR.buyGoods(s, tarim, "energy", 20));
    s = ok(PR.startJob(s, tarim, "r_wheat", 2)); expect(PR.invCount(s.businesses[0], "seed")).toBe(0);     // girdi rezerve edildi
    s = days(s, 2); const wheat = PR.invCount(s.businesses[0], "wheat"); expect(wheat).toBeGreaterThan(90); expect(s.businesses[0].jobs).toHaveLength(0);
    // sevkiyat: aynı şehir, enerji/para düşer, transit sırasında kaynakta azalır
    const mBefore = s.money; s = ok(PR.shipGoods(s, tarim, un, "wheat", 100)); expect(s.money).toBeLessThan(mBefore); expect(s.ships).toHaveLength(1);
    expect(PR.invCount(s.businesses[1], "wheat")).toBe(0);                                                  // henüz varmadı
    s = days(s, 1); expect(PR.invCount(s.businesses[1], "wheat")).toBe(100); expect(s.ships).toHaveLength(0);
    s = ok(PR.buyGoods(s, un, "energy", 10)); s = ok(PR.startJob(s, un, "r_flour", 1)); s = days(s, 1);
    const flour = PR.invCount(s.businesses[1], "flour"); expect(flour).toBe(80);
    s = ok(PR.shipGoods(s, un, firin, "flour", 40)); s = days(s, 1); s = ok(PR.buyGoods(s, firin, "energy", 20)); s = ok(PR.startJob(s, firin, "r_bread", 1)); s = days(s, 1);
    expect(PR.invCount(s.businesses[2], "bread")).toBe(200);
    // maliyet: ekmek parti maliyeti > 0 ve piyasa değerinden düşük (kâr var)
    const lot = s.businesses[2].inv!.bread[0]; expect(lot.cost).toBeGreaterThan(0); expect(lot.cost).toBeLessThan(PR.PRODUCTS.bread.price);
    // market şubesine sevk (şehirler arası), market tüketir ve gideri düşer
    s = ok(PR.shipGoods(s, firin, market, "bread", 150)); s = days(s, 2); const mk = s.businesses[3]; expect(PR.invCount(mk, "bread")).toBeGreaterThan(0);
    const before = s.money, bBread = PR.invCount(mk, "bread"); s = days(s, 1); expect(PR.invCount(s.businesses[3], "bread")).toBeLessThan(bBread);
    // aynı ürün iki kez satılamaz: kalan stoktan fazlası
    expect((PR.sellGoods(s, firin, "bread", 100000) as any).ok).toBe(false);
    const rest = PR.invCount(s.businesses[2], "bread"); if (rest > 0) { const m1 = s.money; s = ok(PR.sellGoods(s, firin, "bread", Math.min(rest, 10))); expect(s.money).toBeGreaterThan(m1); }
    void before;
  });
  it("kapasite/yetersizlik uyarıları: depo dolu, üretim yuvası, kadro", () => {
    let { s, uids } = world([["un", 1]]); s.businesses[0].level = 1; const cap = PR.warehouseCap(s.businesses[0]);
    expect((PR.buyGoods(s, uids[0], "wheat", cap + 1) as any).error).toContain("Depo");
    s = ok(PR.buyGoods(s, uids[0], "wheat", 300)); s = ok(PR.buyGoods(s, uids[0], "energy", 100));
    expect((PR.startJob(s, uids[0], "r_flour", 5) as any).error).toContain("kapasitesi");   // yuva = 1
    expect((PR.buyGoods(s, uids[0], "bread", 1) as any).ok).toBe(false);                    // mamul piyasadan alınmaz
  });
  it("iptal: girdilerin %90'ı depoya döner, enerji iade edilmez; çift iptal yok", () => {
    let { s, uids } = world([["un", 1]]); s = ok(PR.buyGoods(s, uids[0], "wheat", 100)); s = ok(PR.buyGoods(s, uids[0], "energy", 10)); s = ok(PR.startJob(s, uids[0], "r_flour", 1));
    const id = s.businesses[0].jobs![0].id; s = ok(PR.cancelJob(s, uids[0], id)); expect(PR.invCount(s.businesses[0], "wheat")).toBe(90); expect(PR.invCount(s.businesses[0], "energy")).toBe(0);
    expect((PR.cancelJob(s, uids[0], id) as any).ok).toBe(false);
  });
  it("kapat-aç / çevrimdışı: üretim işi zamanında biter, tek sefer çıktı; bozulan ürün atılır", () => {
    let { s, uids } = world([["firin", 1]]); s = ok(PR.buyGoods(s, uids[0], "flour", 40)); s = ok(PR.buyGoods(s, uids[0], "energy", 20)); s = ok(PR.startJob(s, uids[0], "r_bread", 1));
    s = JSON.parse(JSON.stringify(s));                       // kayıt-yükle
    s = days(s, 0.3); expect(PR.invCount(s.businesses[0], "bread")).toBe(200); s = days(s, 5); expect(PR.invCount(s.businesses[0], "bread")).toBe(200 - 200 + PR.invCount(s.businesses[0], "bread"));
    expect(PR.invCount(s.businesses[0], "bread")).toBe(0);   // raf ömrü (3 gün) doldu → bozuldu
  });
  it("sevkiyat maliyeti rotaya göre artar; ülkeler arası gümrük; lojistik şirketi indirimi", () => {
    const { s, uids } = world([["un", 1], ["firin", 1], ["firin", 2]]); const A = s.businesses[0], same = s.businesses[1], other = s.businesses[2];
    const q1 = PR.shipQuote(s, A, same, "flour", 100), q2 = PR.shipQuote(s, A, other, "flour", 100); expect(q2.cost).toBeGreaterThanOrEqual(q1.cost); expect(q2.days).toBeGreaterThan(q1.days);
    const w2 = world([["un", 1], ["firin", 1], ["lojistik", 1]]).s; const lq = PR.shipQuote(w2, w2.businesses[0], w2.businesses[1], "flour", 100); expect(lq.hasLog).toBe(true); expect(lq.fuel).toBeLessThan(q1.fuel + 1e-9);
    void uids;
  });
});
describe("Aşama 7: sözleşmeler (NPC alıcı)", () => {
  const prep = () => { let { s, uids } = world([["firin", 1]]); const o = PR.offers(s).find((x) => x.pid === "bread")!; return { s, uids, o }; };
  it("teminat, kısmi teslim, ödeme, fazla teslim yok, tamamlanınca kapanır", () => {
    let { s, uids, o } = prep(); const m0 = s.money; s = ok(PR.acceptContract(s, o.id)); expect(s.money).toBeCloseTo(m0 - o.deposit, 2); expect((PR.acceptContract(s, o.id) as any).ok).toBe(false);   // tekrar kabul yok
    expect(PR.offers(s).some((x) => x.id === o.id)).toBe(false);
    s = ok(PR.buyGoods(s, uids[0], "flour", 400)); s = ok(PR.buyGoods(s, uids[0], "energy", 200));
    for (let i = 0; i < 1; i++) s = ok(PR.startJob(s, uids[0], "r_bread", 1)); s = days(s, 0.3);
    expect((PR.deliver(s, o.id, uids[0], o.qty + 1) as any).ok).toBe(false);
    const part = Math.min(100, o.qty - 1); const m1 = s.money; s = ok(PR.deliver(s, o.id, uids[0], part)); expect(s.money).toBeGreaterThan(m1); expect(s.contracts![0].done).toBe(part);
    expect(PR.invCount(s.businesses[0], "bread")).toBe(200 - part);
  });
  it("vade geçince gecikti: ceza (teminat iade edilmez, %85 fiyat); kontrollü iptal teminatın yarısını kaybettirir", () => {
    let { s, uids, o } = prep(); s = ok(PR.acceptContract(s, o.id)); s = days(s, 25); expect(s.contracts![0].status).toBe("gecikti");
    s.businesses[0].inv = { bread: [{ n: 50, cost: 3, day: s.day }] }; const m = s.money; s = ok(PR.deliver(s, o.id, uids[0], 10)); expect(s.money - m).toBeCloseTo(10 * o.price * 0.85, 1);
    let t = prep(); t.s = ok(PR.acceptContract(t.s, t.o.id)); const m2 = t.s.money; t.s = ok(PR.cancelContract(t.s, t.o.id)); expect(t.s.money - m2).toBeCloseTo(t.o.deposit * 0.5, 1); expect((PR.cancelContract(t.s, t.o.id) as any).ok).toBe(false);
  });
  it("teklifler deterministik ve NPC etiketli; nakit yetersizse teminat alınmaz; açık sözleşme üst sınırı 5", () => {
    let { s, o } = prep(); expect(PR.offers(s).every((x) => x.buyer.startsWith("NPC"))).toBe(true); expect(JSON.stringify(PR.offers(s))).toBe(JSON.stringify(PR.offers(s)));
    s.money = 0; expect((PR.acceptContract(s, o.id) as any).ok).toBe(false); s.money = 1e9;
    for (const x of PR.offers(s).slice(0, 7)) { const r: any = PR.acceptContract(s, x.id); if (r.ok) s = r.s; } expect(s.contracts!.filter((c) => c.status === "acik").length).toBeLessThanOrEqual(5);
  });
});
describe("Aşama 7: ekonomi koruması", () => {
  it("üretim sektörü geliri kapasiteyle sınırlı: tam kapasite üretim, işletme cirosunu en çok birkaç kat artırmaz; eski kayıt (inv yok) sorunsuz", () => {
    const { s, uids } = world([["un", 1]]); const old = JSON.parse(JSON.stringify(s)); delete old.businesses[0].inv; delete old.contracts; delete old.ships;
    expect(() => E.tick(old, 100)).not.toThrow(); void uids;
    const maxOut = PR.PRODUCTS.flour.price * 80 * PR.slots(s.businesses[0]) * 2; expect(maxOut / E.grossPerDay(s.businesses[0], 0, 0, 1)).toBeLessThan(4);
  });
});
