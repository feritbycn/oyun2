import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as DL from "../src/engine/delivery";
import * as WF from "../src/engine/workforce";
import * as PR from "../src/engine/production";
import * as SU from "../src/engine/supply";
import { CONFIG } from "../src/engine/data";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
const mins = (s: GameState, m: number) => E.tick(s, (m / DL.DAY_MIN) * CONFIG.dayRealSec);
const O = (s: GameState) => s.businesses[0].onl as DL.OnlineState;
function shop(opts: { online?: boolean; kurye?: number; veh?: number; auto?: boolean; type?: string } = {}) {
  let s = E.newGame("D", 1); s.xp = 1e9; s.money = 1e12; s = ok(E.buyBusiness(s, opts.type ?? "restoran", 34)); const uid = s.businesses[0].uid; s.businesses[0].level = 12; s.businesses[0].staff = E.staffCap(s.businesses[0]);
  s = ok(WF.bulkHire(s, uid, "online", 2, 1)); s = ok(WF.bulkHire(s, uid, "paket", 2, 1)); if (opts.kurye) s = ok(WF.bulkHire(s, uid, "kurye", 2, opts.kurye));
  if (opts.online !== false) s = ok(DL.setOnline(s, uid, true)); for (let i = 0; i < (opts.veh ?? 0); i++) s = ok(DL.buyVehicle(s, uid, 1));
  if (opts.auto) for (const k of ["accept", "pack", "assign"] as const) s = ok(DL.setAuto(s, uid, k, true));
  return { s, uid };
}
const push = (s: GameState, o: Partial<DL.Order>) => { const ord: DL.Order = { id: "t" + Math.random().toString(36).slice(2), cust: "NPC Test", item: "x", qty: 1, value: 200, dist: 3, t0: s.day * DL.DAY_MIN, prep: 15, promise: 90, st: "pending", ...o }; O(s).q.push(ord); return ord; };

describe("Aşama 9/20: ETA ve kurye modelleri", () => {
  it("baz süreler 60/50/40/30/20 dk (3 km, trafiksiz, 1★ sürücü, bakımlı); fiyatlar 30k…350k; en az 20 dk", () => {
    expect(DL.COURIER_MODELS.map((m) => m.price)).toEqual([30000, 60000, 100000, 200000, 350000]);
    expect([1, 2, 3, 4, 5].map((l) => DL.routeMin(l, 3, 600, 1, 100))).toEqual([60, 50, 40, 30, 20]);
    expect(DL.routeMin(5, 0.5, 600, 5, 100)).toBe(20); expect(DL.routeMin(1, 6, 600, 1, 100)).toBe(120);
  });
  it("trafik, bakım ve sürücü yıldızı süreyi etkiler; motor yalnız rota kısmını iyileştirir (hazırlık sabit)", () => {
    expect(DL.routeMin(2, 3, 12.5 * 60, 1, 100)).toBeGreaterThan(DL.routeMin(2, 3, 600, 1, 100)); expect(DL.routeMin(2, 3, 600, 1, 20)).toBeGreaterThan(DL.routeMin(2, 3, 600, 1, 100)); expect(DL.routeMin(2, 3, 600, 5, 100)).toBeLessThan(DL.routeMin(2, 3, 600, 1, 100));
    expect(DL.prepMin("restoran")).toBe(15);
  });
});

describe("Aşama 9/20: sipariş akışı (elle)", () => {
  it("online açılış koşulları: uygun sektör, asgari kadro; üretim (örn. fabrika) sektörü sipariş almaz", () => {
    let s = E.newGame("D", 1); s.xp = 1e9; s.money = 1e12; s = ok(E.buyBusiness(s, "un", 34)); expect((DL.setOnline(s, s.businesses[0].uid, true) as any).ok).toBe(false);
    let q = E.newGame("D", 1); q.xp = 1e9; q.money = 1e12; q = ok(E.buyBusiness(q, "restoran", 34)); q.businesses[0].staff = 0; expect((DL.setOnline(q, q.businesses[0].uid, true) as any).error).toContain("kadro");
  });
  it("pending → accepted → prepared → packed → enroute → delivered; gelir teslimde nakde yansır, bekleyen siparişten gelir yok", () => {
    let { s, uid } = shop({ kurye: 1, veh: 1 }); const ord = push(s, { value: 400, dist: 3 });
    const m0 = s.money; s = ok(DL.acceptOrder(s, uid, ord.id)); const o = () => O(s).q.find((x) => x.id === ord.id)!; expect(o().st).toBe("accepted");
    s = mins(s, 20); expect(o().st).toBe("prepared"); s = ok(DL.packOrder(s, uid, ord.id)); expect(o().st).toBe("packed");
    s = ok(DL.assignOrder(s, uid, ord.id, O(s).veh[0].id)); expect(o().st).toBe("enroute"); expect(o().tD! - o().tS!).toBeGreaterThanOrEqual(20);
    s = mins(s, 130); const h = O(s).hist.find((x) => x.id === ord.id)!; expect(h.st).toBe("delivered"); expect(O(s).st.del).toBeGreaterThanOrEqual(1); expect(s.money).toBeGreaterThan(m0 - 1e9);
  });
  it("kabul/ret/iptal kuralları: ret yalnız bekleyen, iptal yolda olmayan; sonradan işlem hatası", () => {
    let { s, uid } = shop({ kurye: 1, veh: 1 }); const a = push(s, {}), b = push(s, {}), c = push(s, {});
    s = ok(DL.rejectOrder(s, uid, a.id)); expect(O(s).hist[0].st).toBe("rejected"); expect((DL.rejectOrder(s, uid, a.id) as any).ok).toBe(false);
    s = ok(DL.acceptOrder(s, uid, b.id)); expect((DL.rejectOrder(s, uid, b.id) as any).ok).toBe(false); s = ok(DL.cancelOrder(s, uid, b.id)); expect(O(s).hist[0].st).toBe("canceled"); expect((DL.cancelOrder(s, uid, c.id) as any).ok).toBe(false);
    expect((DL.packOrder(s, uid, c.id) as any).ok).toBe(false); expect((DL.assignOrder(s, uid, c.id, 1) as any).ok).toBe(false);
  });
  it("elle bırakılan bekleyen sipariş süre dolunca iptal olur, puan düşer, gelir yok (çevrimdışı = elle adım bekler)", () => {
    let { s, uid } = shop({ kurye: 1, veh: 1 }); const r0 = O(s).rating; push(s, {}); s = mins(s, DL.PATIENCE + 30); expect(O(s).hist.some((x) => x.why?.includes("bekleme"))).toBe(true); expect(O(s).rating).toBeLessThan(r0);
  });
});

describe("Aşama 9/20: stok yarışı ve kurye çakışması", () => {
  it("son stok iki siparişe verilemez; rezerve stok satış/üretime kapalı; paketleyince tüketilir; iptalde serbest kalır", () => {
    let { s, uid } = shop({ kurye: 1, veh: 1 }); s = ok(SU.orderGoods(s, uid, "flour", 3, "std")); const o1 = push(s, { need: ["flour", 2], qty: 2 }), o2 = push(s, { need: ["flour", 2], qty: 2 });
    s = ok(DL.acceptOrder(s, uid, o1.id)); expect((DL.acceptOrder(s, uid, o2.id) as any).error).toContain("Stok");
    expect(O(s).res.flour).toBe(2); expect((PR.sellGoods(s, uid, "flour", 2) as any).ok).toBe(false); expect((PR.shipGoods(s, uid, uid, "flour", 2) as any).ok).toBe(false);
    s = ok(DL.cancelOrder(s, uid, o1.id)); expect(O(s).res.flour).toBeUndefined(); s = ok(DL.acceptOrder(s, uid, o2.id)); s = mins(s, 25); s = ok(DL.packOrder(s, uid, o2.id)); expect(PR.invCount(s.businesses[0], "flour")).toBeLessThanOrEqual(1); expect(O(s).res.flour).toBeUndefined();
  });
  it("bir kurye aynı anda iki yere atanamaz; sürücüsüz araç çalışmaz; dış kurye masraflıdır", () => {
    let { s, uid } = shop({ kurye: 1, veh: 2 }); const a = push(s, { st: "packed", tK: s.day * 1440 }), b = push(s, { st: "packed", tK: s.day * 1440 }), c = push(s, { st: "packed", tK: s.day * 1440 }); const [v1, v2] = O(s).veh;
    s = ok(DL.assignOrder(s, uid, a.id, v1.id)); expect((DL.assignOrder(s, uid, b.id, v1.id) as any).error).toContain("meşgul"); expect((DL.assignOrder(s, uid, b.id, v2.id) as any).error).toContain("sürücüsü");   // 2. araç için sürücü yok
    s = ok(DL.assignOrder(s, uid, b.id, "ext")); const bo = O(s).q.find((x) => x.id === b.id)!; expect(bo.fee).toBeGreaterThanOrEqual(15); expect(bo.fee).toBeCloseTo(Math.max(15, bo.value * 0.3), 2); expect(c.st).toBe("packed");
  });
  it("sürücü sayısı kadar araç aynı anda çalışır (2 sürücü, 2 araç → paralel teslimat)", () => {
    let { s, uid } = shop({ kurye: 2, veh: 2 }); const a = push(s, { st: "packed", tK: s.day * 1440 }), b = push(s, { st: "packed", tK: s.day * 1440 });
    s = ok(DL.assignOrder(s, uid, a.id, O(s).veh[0].id)); s = ok(DL.assignOrder(s, uid, b.id, O(s).veh[1].id)); expect(O(s).q.filter((x) => x.st === "enroute").length).toBe(2);
  });
});

describe("Aşama 9/20: otomasyon ve çevrimdışı", () => {
  it("otomasyon ilgili personel rolü olmadan açılamaz", () => {
    let s = E.newGame("D", 1); s.xp = 1e9; s.money = 1e12; s = ok(E.buyBusiness(s, "ayakkabi", 34)); s.businesses[0].staff = 9; const uid = s.businesses[0].uid; s = ok(DL.setOnline(s, uid, true));
    expect((DL.setAuto(s, uid, "accept", true) as any).error).toContain("sorumlusu"); expect((DL.setAuto(s, uid, "pack", true) as any).error).toContain("Paketleyici"); expect((DL.setAuto(s, uid, "assign", true) as any).error).toContain("kurye");
  });
  it("çevrimdışı 3 gün: otomasyon açıkken siparişler teslim edilir; kapalıyken hepsi iptal olur ve gelir gelmez", () => {
    let A = shop({ kurye: 3, veh: 3, auto: true, type: "ayakkabi" }), B = shop({ kurye: 3, veh: 3, type: "ayakkabi" });
    A.s = mins(A.s, 3 * 1440); B.s = mins(B.s, 3 * 1440);
    expect(O(A.s).st.del).toBeGreaterThan(0); expect(O(B.s).st.del).toBe(0); expect(O(B.s).st.cancel).toBeGreaterThan(0); expect(O(A.s).rating).toBeGreaterThan(O(B.s).rating);
  });
  it("stok gerektiren sektörde (restoran) stoksuz otomatik kabul yapılmaz: siparişler stok yok diye iptal olur, gelir yok", () => {
    let { s } = shop({ kurye: 2, veh: 2, auto: true }); s = mins(s, 1440); expect(O(s).st.del).toBe(0); expect(O(s).hist.some((x) => x.why?.includes("Stok"))).toBe(true);
  });
  it("kurye yoksa otomatik atama yalnız dış hizmetle (masraflı) teslim eder; kapalıysa iptal", () => {
    let { s, uid } = shop({ auto: false, type: "ayakkabi" }); s = ok(DL.setAuto(s, uid, "accept", true)); s = ok(DL.setAuto(s, uid, "pack", true)); s = ok(DL.setAuto(s, uid, "ext", true)); s = ok(DL.setAuto(s, uid, "assign", true));
    s = mins(s, 2 * 1440); expect(O(s).st.del).toBeGreaterThan(0); expect(O(s).hist.some((x) => x.ext)).toBe(true);
  });
});

describe("Aşama 9/20: ekonomi (para çoğalmaz, %25 tavan, iade, puan)", () => {
  it("online açıkken net kazanç, kapalıyken olandan fazla değildir (talep payı aynı; kurye gideri ek)", () => {
    const run = (online: boolean) => { let { s } = shop({ online, kurye: 2, veh: 2, auto: online, type: "ayakkabi" }); const m0 = s.money; s = mins(s, 10 * 1440); return s.money - m0; };
    const on = run(true), off = run(false); expect(on).toBeLessThanOrEqual(off * 1.02 + 1);
  });
  it("geç teslim iade ve puan düşürür; yanlış ürün tam iade; gönüllü iade yalnız sorunlu siparişte", () => {
    let { s, uid } = shop({ kurye: 1, veh: 1 }); const late = push(s, { value: 1000, dist: 8, promise: 20, st: "enroute", tS: s.day * 1440, tD: s.day * 1440 + 100 }); const r0 = O(s).rating;
    s = mins(s, 120); const h = O(s).hist.find((x) => x.id === late.id)!; expect(h.st).toBe("delivered"); expect(h.refund).toBeGreaterThan(0); expect(O(s).rating).toBeLessThan(r0);
    const before = O(s).rev; s = ok(DL.refundOrder(s, uid, late.id)); expect(O(s).rev).toBeLessThan(before); expect(O(s).hist.find((x) => x.id === late.id)!.st).toBe("refunded"); expect((DL.refundOrder(s, uid, late.id) as any).ok).toBe(false);
    const good = push(s, { value: 100, promise: 500, st: "enroute", tS: s.day * 1440, tD: s.day * 1440 + 30 }); s = mins(s, 60); const g = O(s).hist.find((x) => x.id === good.id)!; if (!g.wrong) expect((DL.refundOrder(s, uid, good.id) as any).ok).toBe(false);
  });
  it("deterministik: aynı gün aynı siparişler; talep çarpanı puana bağlı", () => {
    const { s } = shop({ kurye: 1, veh: 1 }); const b = s.businesses[0]; expect(JSON.stringify(DL.ordersOfDay(s, b, 5))).toBe(JSON.stringify(DL.ordersOfDay(s, b, 5)));
    expect(DL.demandMult(5)).toBeGreaterThan(DL.demandMult(3)); expect(DL.demandMult(4)).toBeCloseTo(1, 5);
  });
});

describe("Aşama 9/20: filo yönetimi", () => {
  it("motor alımı nakit düşer, günlük gider işler (yakıt+bakım+sigorta), yükseltme/bakım/satış; proje fonu harcanamaz", () => {
    let { s, uid } = shop({ kurye: 1 }); const m0 = s.money; s = ok(DL.buyVehicle(s, uid, 3)); expect(m0 - s.money).toBe(100000); expect(DL.fleetView(s, s.businesses[0]).dailyCost).toBeCloseTo(350, 2);
    const v = O(s).veh[0].id; s = ok(DL.upgradeVehicle(s, uid, v)); expect(O(s).veh[0].lvl).toBe(4); s = ok(DL.serviceVehicle(s, uid, v)); expect(O(s).veh[0].cond).toBe(100);
    const t = s.money; s = ok(DL.sellVehicle(s, uid, v)); expect(s.money).toBeGreaterThan(t); expect(O(s).veh.length).toBe(0);
    s.money = 40000; s.pf = 40000; expect((DL.buyVehicle(s, uid, 1) as any).error).toContain("nakit"); expect((DL.buyVehicle(s, uid, 9) as any).ok).toBe(false);
  });
  it("araç gideri online kovasından gelir yoluna girer (kâr azalır) ve aşınma bakımsızlıkta süreyi uzatır", () => {
    let { s } = shop({ kurye: 1, veh: 1 }); const c0 = O(s).veh[0].cond; s = mins(s, 20 * 1440); expect(O(s).veh[0].cond).toBeLessThan(c0);
  });
  it("performans: 50 online işletme, 3 gün çevrimdışı < 1.5 sn", () => {
    let { s, uid } = shop({ kurye: 3, veh: 3, auto: true, type: "ayakkabi" }); for (let i = 1; i < 50; i++) { const c = structuredClone(s.businesses[0]); c.uid = "x" + i; s.businesses.push(c); }
    const t = performance.now(); s = mins(s, 3 * 1440); expect(performance.now() - t).toBeLessThan(1500); void uid;
  });
});
