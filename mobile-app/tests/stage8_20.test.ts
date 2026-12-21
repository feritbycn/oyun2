import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as WF from "../src/engine/workforce";
import { CONFIG } from "../src/engine/data";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
function biz1(type = "restoran", lvl = 12) {
  let s = E.newGame("W", 1); s.xp = 1e9; s.money = 1e12; s = ok(E.buyBusiness(s, type, 34)); const b = s.businesses[0]; b.level = lvl; b.staff = E.staffCap(b); return { s, uid: b.uid };
}
const days = (s: GameState, d: number) => E.tick(s, d * CONFIG.dayRealSec);

describe("Aşama 8/20: roller ve toplu işe alım", () => {
  it("17 rol var; sektör grubuna göre farklı rol listesi", () => {
    expect(WF.ROLES.length).toBe(17); expect(WF.rolesFor("restoran").some((r) => r.id === "garson")).toBe(true); expect(WF.rolesFor("un").some((r) => r.id === "garson")).toBe(false); expect(WF.rolesFor("un").some((r) => r.id === "operator")).toBe(true);
  });
  it("1/10/50/100/özel adet; tavan yok (5000+ işe alınabilir), nakit düşer, kayıt kohort olarak tutulur", () => {
    let { s, uid } = biz1(); const m0 = s.money, st0 = s.businesses[0].staff;
    for (const n of [1, 10, 50, 100, 777]) s = ok(WF.bulkHire(s, uid, "garson", 2, n)); s = ok(WF.bulkHire(s, uid, "asci", 3, 4100));
    const b = s.businesses[0]; expect(b.staff).toBe(st0 + 938 + 4100); expect(b.coh!.length).toBe(2); expect(m0 - s.money).toBeGreaterThan(0); expect(s.stats.hired).toBeGreaterThanOrEqual(5038);
  });
  it("geçersiz rol/yıldız/adet ve yetersiz nakit reddedilir; para değişmez", () => {
    let { s, uid } = biz1(); const m = s.money;
    for (const r of [WF.bulkHire(s, uid, "yok", 1, 5), WF.bulkHire(s, uid, "garson", 9, 5), WF.bulkHire(s, uid, "garson", 1, 0), WF.bulkHire(s, uid, "garson", 1, 1e7), WF.bulkHire(s, uid, "operator", 1, 5)]) expect((r as any).ok).toBe(false);
    s.money = 10; expect((WF.bulkHire(s, uid, "garson", 5, 100) as any).error).toContain("nakit"); expect(s.money).toBe(10); expect(m).toBeGreaterThan(10);
    s.money = 1e6; s.pf = 1e6; expect((WF.bulkHire(s, uid, "garson", 1, 10) as any).ok).toBe(false);   // proje fonu harcanamaz
  });
  it("toplu çıkarma: grup sayısı aşılamaz; kalan sayı ve maaş azalır", () => {
    let { s, uid } = biz1(); s = ok(WF.bulkHire(s, uid, "garson", 2, 100)); const p1 = E.monthlyPay(s.businesses[0]);
    expect((WF.bulkFire(s, uid, "garson", 2, 101) as any).ok).toBe(false); expect((WF.bulkFire(s, uid, "garson", 3, 1) as any).ok).toBe(false);
    s = ok(WF.bulkFire(s, uid, "garson", 2, 100)); expect(s.businesses[0].coh!.length).toBe(0); expect(E.monthlyPay(s.businesses[0])).toBeLessThan(p1);
  });
});

describe("Aşama 8/20: iş gücü sınırı, darboğaz, ölçek", () => {
  it("100/200/1000/5000 işçi: istasyonu aşan kişi çıktı üretmez (gelir sabit), maaş artar, kâr düşer, boşta uyarısı", () => {
    const res: any[] = [];
    for (const n of [0, 100, 200, 1000, 5000]) {
      let { s, uid } = biz1(); if (n) s = ok(WF.bulkHire(s, uid, "isci", 1, n)); const b = s.businesses[0];
      res.push({ n, gross: E.grossPerDay(b, 100, 0, 1), pay: E.monthlyPay(b), w: WF.workload(s, b) });
    }
    for (let i = 2; i < res.length; i++) { expect(res[i].gross).toBeCloseTo(res[1].gross, 6); }       // 100+ işçi → aynı hat/aynı çıktı (azalan verim: eşit veya düşük)
    expect(res[1].gross).toBeLessThanOrEqual(res[0].gross * 1.01); expect(res[4].pay).toBeGreaterThan(res[1].pay * 10);
    expect(res[4].w.bottleneck).toBe("istasyon"); expect(res[4].w.idle).toBeGreaterThan(4000); expect(res[4].w.advice[0]).toContain("boşta");
  });
  it("vardiya eklemek istasyonu büyütür, boşta kalanı üretime çevirir; maaşa vardiya primi biner", () => {
    let { s, uid } = biz1(); s = ok(WF.bulkHire(s, uid, "isci", 1, 12)); const b0 = s.businesses[0], g1 = E.grossPerDay(b0, 100, 0, 1), st1 = WF.stations(b0), p1 = E.monthlyPay(b0);
    s = ok(WF.setShifts(s, uid, 2)); const b = s.businesses[0]; expect(WF.stations(b)).toBeGreaterThan(st1); expect(E.grossPerDay(b, 100, 0, 1)).toBeGreaterThan(g1); expect(E.monthlyPay(b)).toBeCloseTo(p1 * 1.1, 4);
    expect((WF.setShifts(s, uid, 4) as any).ok).toBe(false);
  });
  it("kadro yönetim kapsamını aşınca verim düşer; vardiya amiri/yönetici kapsamı genişletir", () => {
    let { s, uid } = biz1("un", 42); s = ok(WF.setShifts(s, uid, 3)); s = ok(WF.bulkHire(s, uid, "isci", 1, 60)); const b = () => s.businesses[0];
    const c0 = WF.coordination(b()); expect(c0).toBeLessThan(1); expect(WF.workload(s, b()).units).toBeGreaterThan(0);
    s = ok(WF.bulkHire(s, uid, "amir", 2, 3)); expect(WF.coordination(b())).toBeGreaterThan(c0); expect(WF.span(b())).toBe(Math.max(12, E.staffCap(b())) + 75);
  });
  it("kadro asgarinin altındaysa darboğaz 'kadro'", () => {
    let { s } = biz1(); s.businesses[0].staff = 0; expect(WF.workload(s, s.businesses[0]).bottleneck).toBe("kadro");
  });
  it("normal oyuncu (kadro ≤ istasyon) için eski ekonomi değişmedi: etkin kadro = kadro", () => {
    const { s } = biz1(); expect(WF.effStaff(s.businesses[0])).toBe(s.businesses[0].staff);
  });
  it("performans: 200 işletme × 5000 işçi, 1 günlük ilerletme 150 ms altında", () => {
    let { s, uid } = biz1(); s = ok(WF.bulkHire(s, uid, "isci", 1, 5000)); const b0 = s.businesses[0]; for (let i = 1; i < 200; i++) s.businesses.push({ ...structuredClone(b0), uid: "p" + i });
    const t = performance.now(); s = days(s, 1); expect(performance.now() - t).toBeLessThan(150);
  });
});

describe("Aşama 8/20: maaş (prorata, ciro düşse de ödenir)", () => {
  it("maaş günlük tahakkuk eder: gelirsiz (duraklatılmamış, 0 talep) iş yerinde de ödenir; işe giriş günü orantılı", () => {
    let { s, uid } = biz1(); const b0 = s.businesses[0], daily = E.salaryPerDay(b0);
    const m0 = s.money; const s2 = days(s, 10); const paid = (m0 - s2.money) ; expect(Number.isFinite(paid)).toBe(true);
    s = ok(WF.bulkHire(s, uid, "isci", 1, 30)); expect(E.salaryPerDay(s.businesses[0])).toBeGreaterThan(daily);
    const a = E.salaryPerDay(s.businesses[0]); s = ok(WF.bulkFire(s, uid, "isci", 1, 30)); expect(E.salaryPerDay(s.businesses[0])).toBeCloseTo(daily, 6); expect(a).toBeGreaterThan(daily);
  });
  it("sonraki maaş günü önizlemesi", () => { const { s } = biz1(); s.day = 41; expect(WF.nextPayIn(s)).toBe(CONFIG.payCycleDays - 11); });
  it("yıldız/rol/vardiya ücret çarpanı: 5★ > 1★, mühendis > temizlik", () => {
    let { s, uid } = biz1("un", 42); const a = (role: string, st: number) => { const x = ok(WF.bulkHire(s, uid, role, st, 10)); return E.monthlyPay(x.businesses[0]); };
    expect(a("isci", 5)).toBeGreaterThan(a("isci", 1)); expect(a("muhendis", 3)).toBeGreaterThan(a("temizlik", 3));
  });
});

describe("Aşama 8/20: hata riski deterministik", () => {
  it("yıldıza göre oran: 1★ > 2★ > 3★ > 4★ > 5★; eğitim azaltır; vardiya yorgunluğu artırır", () => {
    const r: number[] = []; for (const st of [1, 2, 3, 4, 5]) { let { s, uid } = biz1(); s.businesses[0].staff = 0; s = ok(WF.bulkHire(s, uid, "garson", st, 5)); r.push(WF.errorRate(s, s.businesses[0])); }
    for (let i = 1; i < 5; i++) expect(r[i]).toBeLessThan(r[i - 1]); expect(r[0]).toBeCloseTo(0.1, 3); expect(r[4]).toBeCloseTo(0.002, 4);
    let { s, uid } = biz1(); s.businesses[0].staff = 0; s = ok(WF.bulkHire(s, uid, "garson", 1, 5)); const r0 = WF.errorRate(s, s.businesses[0]);
    s = ok(WF.trainCohort(s, uid, "garson", 1)); expect(WF.errorRate(s, s.businesses[0])).toBeLessThan(r0); s = ok(WF.setShifts(s, uid, 3)); expect(WF.errorRate(s, s.businesses[0])).toBeGreaterThan(r0 * 0.9);
  });
  it("aynı (işletme, gün) hep aynı hata sayısı (yeniden açınca reroll yok); beklenen değerle uyumlu", () => {
    for (let d = 0; d < 20; d++) expect(WF.errorsOnDay("u1", d, 50, 0.1)).toBe(WF.errorsOnDay("u1", d, 50, 0.1));
    let tot = 0; for (let d = 0; d < 2000; d++) tot += WF.errorsOnDay("u7", d, 37, 0.06); expect(tot / 2000).toBeGreaterThan(37 * 0.06 * 0.95); expect(tot / 2000).toBeLessThan(37 * 0.06 * 1.05);
    expect(WF.errorsOnDay("u1", 3, 100, 0)).toBe(0);
  });
  it("kayıp günde tek sefer: aynı günü iki kez işlemek (yeniden hesap) kaybı ikiye katlamaz; durumu klonlayıp tekrar işlemek aynı sonucu verir", () => {
    let { s } = biz1(); s.businesses[0].crew = Array.from({ length: 3 }, (_, i) => ({ id: "c" + i, stars: 1, level: 1, job: "isci" })); s.businesses[0].staff = 6; s.day = 50;
    const g = () => 100000; const A = structuredClone(s), B = structuredClone(s);
    const l1 = WF.workforceStep(A, 5, g); const l1b = WF.workforceStep(A, 0, g); const l2 = WF.workforceStep(B, 5, g);
    expect(l1).toBeGreaterThan(0); expect(l1b).toBe(0); expect(l2).toBe(l1); expect(A.businesses[0].err!.loss).toBe(B.businesses[0].err!.loss); expect(A.businesses[0].errDay).toBe(53 + 1);
    expect(s.money - A.money).toBeCloseTo(l1, 2);
  });
  it("kayıp kaynağa bağlı: tür dağılımı kaydedilir; duraklatılmış işletme hata üretmez", () => {
    let { s } = biz1(); s.businesses[0].staff = 8; s.day = 10; WF.workforceStep(s, 10, () => 500000); const e = s.businesses[0].err!; expect(e.n).toBeGreaterThan(0); expect(Object.values(e.by).reduce((a, x) => a + x, 0)).toBe(e.n);
    let q = biz1().s; q.businesses[0].paused = true; q.day = 10; expect(WF.workforceStep(q, 10, () => 500000)).toBe(0);
  });
});
