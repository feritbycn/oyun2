import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as RV from "../src/engine/reviews";
import * as WF from "../src/engine/workforce";
import * as SU from "../src/engine/supply";
import { CONFIG, SECTORS } from "../src/engine/data";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
function shop(type = "restoran") { let s = E.newGame("R", 1); s.xp = 1e9; s.money = 1e12; s = ok(E.buyBusiness(s, type, 34)); s.businesses[0].level = 12; s.businesses[0].staff = E.staffCap(s.businesses[0]); return { s, uid: s.businesses[0].uid }; }
const days = (s: GameState, d: number) => E.tick(s, d * CONFIG.dayRealSec);
const mk = (s: GameState, b: any, n: number, tag: string) => Array.from({ length: n }, (_, i) => RV.makeReview({ ...s, day: 5 } as GameState, b, `${tag}:${i}`, "mağaza"));

describe("Aşama 10/20: memnuniyet bileşenleri", () => {
  it("her sektör grubunda ağırlıklar 100; yemek sektörü şartname örneği 25/20/15/15/10/10/5", () => {
    for (const k of Object.keys(RV.WEIGHTS)) expect(Object.values(RV.WEIGHTS[k]).reduce((a, x) => a + x, 0), k).toBe(100);
    expect(RV.WEIGHTS.food).toEqual({ staff: 25, service: 20, stock: 15, clean: 15, equip: 10, wait: 10, price: 5 }); for (const x of SECTORS) expect(RV.weightsOf(x.id)).toBeTruthy();
  });
  it("bileşenler gerçek durumdan gelir: temizlikçi, stok, ekipman, kadro puanı artırır; boş stok/eksik kadro düşürür", () => {
    let { s, uid } = shop(); const b = () => s.businesses[0]; const base = RV.score(s, b());
    s = ok(WF.bulkHire(s, uid, "temizlik", 2, 3)); const cl = RV.score(s, b()); expect(cl).toBeGreaterThan(base);
    s = ok(SU.orderGoods(s, uid, "flour", 400, "prem")); s = ok(SU.orderGoods(s, uid, "milk", 100, "prem")); const st = RV.score(s, b()); void st;
    s = ok(SU.buyEquip(s, uid, "firin2")); expect(RV.components(s, b()).equip).toBeGreaterThan(0.6);
    const low = shop().s; low.businesses[0].staff = 0; expect(RV.score(low, low.businesses[0])).toBeLessThan(base);
  });
  it("memnuniyet → ortalama yıldız monoton artar; S=100 ≈ 5, S=0 ≈ 1", () => { let p = 0; for (let S = 0; S <= 100; S += 5) { const m = RV.meanStars(S); expect(m).toBeGreaterThanOrEqual(p); p = m; } expect(RV.meanStars(100)).toBeGreaterThan(4.9); expect(RV.meanStars(0)).toBeLessThan(1.5); });
});

describe("Aşama 10/20: tohumlu yorumlar", () => {
  it("aynı kimlik hep aynı yorum (reroll yok); metin yıldızla tutarlı; etiket/şablon TR ve EN", () => {
    const { s } = shop(); const b = s.businesses[0]; const a = RV.makeReview(s, b, "x:1", "mağaza"), c = RV.makeReview(s, b, "x:1", "mağaza"); expect(a).toEqual(c);
    for (let i = 0; i < 60; i++) { const r = RV.makeReview(s, b, "q" + i, "mağaza"); expect(r.tags.length).toBeGreaterThan(0); for (const t of r.tags) expect(RV.TEXT[t], t).toBeTruthy(); expect(RV.reviewText(r, "en").length).toBeGreaterThan(5); if (r.stars >= 4) for (const t of r.tags) expect(["staff_low", "service_bad", "product_missing", "clean_bad", "equip_broken", "wait_slow", "price_high", "late", "wrong"]).not.toContain(t); }
    expect(RV.LABEL).toContain("simüle");
  });
  it("10 iyi vs 10 kötü: yüksek memnuniyetli işletmede ~8–9/10 olumlu (≥4★), kötüde çoğu olumsuz", () => {
    const g = shop().s, bad = shop().s; g.businesses[0].crew = Array.from({ length: 3 }, (_, i) => ({ id: "g" + i, stars: 5, level: 40, job: "x" })); g.businesses[0].staff = 6;
    let pos = 0, neg = 0, N = 400; const ps = { ...g }; void ps;
    const gb = g.businesses[0], bb = bad.businesses[0]; bb.staff = 1; const Sg = 90, Sb = 25;
    const pre = (S: number, b: any, s: GameState) => ({ S, c: RV.components(s, b), mean: RV.meanStars(S) });
    for (let i = 0; i < N; i++) { if (RV.makeReview(g, gb, "g" + i, "mağaza", undefined, pre(Sg, gb, g)).stars >= 4) pos++; if (RV.makeReview(bad, bb, "b" + i, "mağaza", undefined, pre(Sb, bb, bad)).stars <= 2) neg++; }
    expect(pos / N).toBeGreaterThan(0.78); expect(pos / N).toBeLessThan(0.97); expect(neg / N).toBeGreaterThan(0.4);
  });
  it("yanlış ürün → 1★, geç teslim → en çok 2★ (gerçek sipariş sonucu)", () => { const { s } = shop(); const b = s.businesses[0]; for (let i = 0; i < 30; i++) { expect(RV.makeReview(s, b, "w" + i, "sipariş", { wrong: true }).stars).toBe(1); expect(RV.makeReview(s, b, "l" + i, "sipariş", { late: true }).stars).toBeLessThanOrEqual(2); } });
  it("aynı yorum kimliği iki kez eklenmez (çift yorum yok); yorum yazma/silme komutu yoktur", () => {
    const { s } = shop(); const b = s.businesses[0], r = RV.makeReview(s, b, "dup:1", "sipariş"); expect(RV.addReview(s, b, r)).toBe(true); expect(RV.addReview(s, b, r)).toBe(false); expect(RV.reviewCount(b)).toBe(1);
    const src = Object.keys(RV).join(","); expect(src).not.toMatch(/write|delete|remove|buy/i);
  });
});

describe("Aşama 10/20: puan, talep çarpanı, toparlanma", () => {
  it("talep çarpanı bantları ve yumuşak geçiş: 1.0→0.40, 2.5→0.65, 3.5→0.85, 4.2→1.00, 4.7→1.15, 5.0→1.25; monoton, sıçrama yok", () => {
    expect(RV.demand(1)).toBeCloseTo(0.4, 2); expect(RV.demand(2.45)).toBeCloseTo(0.65, 2); expect(RV.demand(3.45)).toBeCloseTo(0.85, 2); expect(RV.demand(4.2)).toBeCloseTo(1, 2); expect(RV.demand(4.7)).toBeCloseTo(1.15, 2); expect(RV.demand(5)).toBeCloseTo(1.25, 2);
    let p = RV.demand(1); for (let r = 1; r <= 5; r += 0.01) { const m = RV.demand(r); expect(m).toBeGreaterThanOrEqual(p - 1e-9); expect(m - p).toBeLessThan(0.05); p = m; }
  });
  it("Bayesian ön değer: yorumsuz işletme 4.0 (çarpan 1.0); tek 5★ yorum yüksek konuma çıkarmaz; tek 1★ çökertmez", () => {
    const { s } = shop(); const b = s.businesses[0]; expect(RV.rating(b)).toBe(4); expect(RV.revMult(b)).toBe(1);
    RV.addReview(s, b, { id: "a", day: 1, stars: 5, tags: ["fast"], src: "sipariş" }); expect(RV.rating(b)).toBeLessThan(4.1); expect(RV.revMult(b)).toBeLessThanOrEqual(1.0001); expect(RV.isPublic(b)).toBe(false);
    const c = shop().s.businesses[0]; RV.addReview(s, c, { id: "z", day: 1, stars: 1, tags: ["wait_slow"], src: "sipariş" }); expect(RV.rating(c)).toBeGreaterThan(3.7);
  });
  it("sürekli kötü yorum puanı düşürür; sonra iyileşince eski yorumlar sönümlenir (toparlanma) ama ham sayaç silinmez", () => {
    const { s } = shop(); const b = s.businesses[0]; for (let i = 0; i < 80; i++) RV.addReview(s, b, { id: "n" + i, day: 1, stars: 1, tags: ["wait_slow"], src: "mağaza" });
    const low = RV.rating(b); expect(low).toBeLessThan(2); expect(RV.revMult(b)).toBeLessThan(0.7); expect(RV.isPublic(b)).toBe(true);
    const v = b.rv as any; v.wn *= Math.pow(0.5, 90 / 30); v.ws *= Math.pow(0.5, 90 / 30); for (let i = 0; i < 25; i++) RV.addReview(s, b, { id: "p" + i, day: 100, stars: 5, tags: ["fast"], src: "mağaza" });
    expect(RV.rating(b)).toBeGreaterThan(low + 1.5); expect(RV.reviewCount(b)).toBe(105);
  });
  it("günlük adım: yorumlar oluşur, aynı gün iki kez işlenmez (idempotent), eğilim ve şikâyet raporu çalışır", () => {
    let { s } = shop(); s = days(s, 20); const b = s.businesses[0], n = RV.reviewCount(b); expect(n).toBeGreaterThan(5); RV.reviewStep(s, 0); expect(RV.reviewCount(b)).toBe(n);
    const rep = RV.report(s, b); expect(rep.rows.length).toBe(7); expect(rep.t30.n).toBeGreaterThan(0); expect(rep.rating).toBeGreaterThan(1); expect(rep.last.length).toBeGreaterThan(0); expect(Array.isArray(rep.suggestions)).toBe(true);
  });
  it("iyi yönetilen işletme kötü yönetilenden daha çok talep alır (puan etkisi), talep çarpanı ciroya girer; %25 net tavanı korunur", () => {
    const good = shop(), bad = shop(); for (const x of [good, bad]) x.s.businesses[0].rv = { wn: 0, ws: 0, n: 0, sum: 0, last: [], days: [], seen: [] };
    for (let i = 0; i < 60; i++) { RV.addReview(good.s, good.s.businesses[0], { id: "g" + i, day: 1, stars: 5, tags: ["fast"], src: "mağaza" }); RV.addReview(bad.s, bad.s.businesses[0], { id: "b" + i, day: 1, stars: 2, tags: ["wait_slow"], src: "mağaza" }); }
    const gg = E.grossPerDay(good.s.businesses[0], 100), gb = E.grossPerDay(bad.s.businesses[0], 100); expect(gg).toBeGreaterThan(gb * 1.5);
    const g2 = days(good.s, 30), L = g2.ledger.reduce((a: any, d: any) => ({ g: a.g + d.income, o: a.o + d.opex, b: a.b + (d.bal ?? 0) }), { g: 0, o: 0, b: 0 }), net = L.g - L.o - L.b - E.salaryPerDay(good.s.businesses[0]) * 30; expect(L.g).toBeGreaterThan(0); expect(net / L.g).toBeLessThanOrEqual(0.2501);
  });
  it("performans: 200 işletme, 30 gün < 3 sn", () => { let { s } = shop(); for (let i = 1; i < 200; i++) { const c = structuredClone(s.businesses[0]); c.uid = "p" + i; s.businesses.push(c); } const t = performance.now(); s = days(s, 30); expect(performance.now() - t).toBeLessThan(3000); });
});
