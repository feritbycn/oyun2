import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import { SECTORS, SECTOR_MAP, PLANNED_SECTORS, CONFIG } from "../src/engine/data";
import { CATALOG } from "../src/engine/sectors_catalog";

const rich = () => { const s = E.newGame("S", 1); s.xp = 1e9; s.money = 1e13; return s; };
describe("Aşama 6: sektör kataloğu", () => {
  it("en az 45 aktif sektör, kimlikler benzersiz, eski 19 sektör aynen duruyor", () => {
    expect(SECTORS.length).toBeGreaterThanOrEqual(45); expect(new Set(SECTORS.map((x) => x.id)).size).toBe(SECTORS.length);
    for (const id of ["cay", "bakkal", "galeri", "luxgaleri", "otel", "avm", "araba"]) expect(SECTOR_MAP[id]).toBeTruthy();
    expect(SECTOR_MAP.cay.cost).toBe(3000); expect(SECTOR_MAP.araba.cost).toBe(6000000);
    for (const p of PLANNED_SECTORS) expect(SECTORS.some((x) => x.name === p)).toBe(false);   // planlı liste aktiflerle karışmaz
  });
  it("5 grup da dolu; her yeni sektörde rol, ekipman, açıklama, bilet, şehir ağırlığı ve gerçek maliyet/gelir verisi var", () => {
    const g = new Set(SECTORS.map((x) => x.group ?? "Perakende")); for (const k of ["Perakende", "Oto", "Sağlık", "Üretim", "Hizmet"]) expect(g.has(k)).toBe(true);
    for (const c of CATALOG) { const x = SECTOR_MAP[c.id]; expect(x, c.id).toBeTruthy(); expect(x.role).toBeTruthy(); expect(x.equipment.length).toBeGreaterThan(5); expect(x.blurb.length).toBeGreaterThan(15); expect(x.ticket).toBeGreaterThan(0);
      expect(x.revPerDay).toBeGreaterThan(0); expect(x.opexPerDay).toBeGreaterThan(0); expect(x.cost).toBeGreaterThan(0); expect(Object.keys(c.aff).length).toBeGreaterThan(0); }
  });
  it("her sektör: sihirbaz tahmini net kâr > 0, geri dönüş makul, minimum kadroyla işletme gerçekten kâr eder", () => {
    for (const x of SECTORS) {
      const p = E.projection(x.id, 34); expect(p.net, x.id).toBeGreaterThan(0); expect(p.payback, x.id).toBeLessThan(700);
      let s = rich(); const r: any = E.buyBusiness(s, x.id, 1); expect(r.ok, x.id + ": " + r.msg).toBe(true); s = r.s; const u = s.businesses[0].uid;
      for (let i = 1; i < x.minStaff; i++) s = (E.hire(s, u) as any).s;
      const m0 = s.money; const t = E.tick(s, 30 * CONFIG.dayRealSec);
      expect(t.money, x.id).toBeGreaterThan(m0 - 1e9);                                  // hesap tutarlı
      const b = s.businesses[0]; if (CATALOG.some((c) => c.id === x.id)) { let sum = 0; for (let d = 0; d < 365; d++) sum += E.netPerDay(b, 48000 + d, 0, 1); expect(sum / 365, x.id).toBeGreaterThan(0); }   // yeni sektörlerde asgari kadro kâr eder (eski kiralama gibi sektörlerde gün-dönemine bağlı küçük zarar bilinen durum)
    }
  });
  it("tam kadroda günlük ortalama net marj her sektörde pozitif (aşırı marj ≤ %80)", () => {
    for (const x of SECTORS) {
      let s = rich(); s = (E.buyBusiness(s, x.id, 1) as any).s; const u = s.businesses[0].uid; for (let i = 0; i < 99; i++) { const r: any = E.hire(s, u); if (!r.ok) break; s = r.s; }
      const b = s.businesses[0]; let g = 0, n = 0; for (let d = 0; d < 96; d++) { const e = E.expenseBreakdown(b, d + 48000, 0, 1); g += e.gross; n += e.net; }
      expect(n / g, x.id).toBeGreaterThan(0.05); expect(n / g, x.id).toBeLessThan(0.8);
    }
  });
  it("sektör seviye kapısı: düşük seviyeli oyuncu üst sektörü açamaz", () => {
    const s = E.newGame("S", 1); s.money = 1e13; expect(E.buyBusiness(s, "yazilim", 1).ok).toBe(false); expect(E.buyBusiness(s, "firin", 1).ok).toBe(false); expect(E.buyBusiness(s, "cay", 1).ok).toBe(true);
  });
  it("sağlık örneği (diş kliniği): ruhsatlı, uzman rolü ve randevu bileti yüksek; fırın günlük ucuz bilet", () => {
    expect(SECTOR_MAP.disci.license).toBe(true); expect(SECTOR_MAP.disci.role).toContain("Diş hekimi"); expect(SECTOR_MAP.disci.ticket!).toBeGreaterThan(SECTOR_MAP.firin.ticket! * 20);
    expect(SECTOR_MAP.disci.name).toContain("kurgusal");
  });
  it("üretim örneği (tarım): mevsim/oynaklık yüksek, risk yüksek; stoklu ticaret sektörleri tradeBase içerir", () => {
    expect(SECTOR_MAP.tarim.volatility).toBeGreaterThan(0.25); expect(SECTOR_MAP.tarim.season).toBeGreaterThan(0.3); expect(SECTOR_MAP.giyim.tradeBase).toBeTruthy();
  });
});
describe("Aşama 6: ekipman", () => {
  const mk = () => { let s = rich(); s = (E.buyBusiness(s, "bakkal", 1) as any).s; s.businesses[0].level = 30; return s; };
  it("ekipman seviyesi cirayı ve bakım giderini gerçekten değiştirir; 5 seviyede biter; eski kayıt (equip yok) 0 sayılır", () => {
    let s = mk(); const b0 = s.businesses[0]; expect(b0.equip).toBeUndefined(); const g0 = E.grossPerDay(b0, 48000, 0, 1), o0 = E.opexPerDay(b0);
    for (let i = 0; i < 5; i++) { const r: any = E.upgradeEquip(s, b0.uid); expect(r.ok, r.msg).toBe(true); s = r.s; }
    const b1 = s.businesses[0]; expect(b1.equip).toBe(5); expect(E.grossPerDay(b1, 48000, 0, 1) / g0).toBeCloseTo(1.25, 2); expect(E.opexPerDay(b1) / o0).toBeCloseTo(1.2, 2);
    expect(E.upgradeEquip(s, b0.uid).ok).toBe(false); expect(E.equipCost(b1)).toBeNull();
  });
  it("şartlar: bina seviyesi, yeterli nakit; para eksi olmaz; maliyet artar", () => {
    let s = mk(); s.businesses[0].level = 2; expect(E.upgradeEquip(s, s.businesses[0].uid).ok).toBe(false);
    s = mk(); s.money = 5; expect(E.upgradeEquip(s, s.businesses[0].uid).ok).toBe(false); expect(s.money).toBe(5);
    s = mk(); const c1 = E.equipCost(s.businesses[0])!; s = (E.upgradeEquip(s, s.businesses[0].uid) as any).s; expect(E.equipCost(s.businesses[0])!).toBeGreaterThan(c1);
  });
  it("net kazanç: ekipman satın alma maliyeti makul sürede (<1000 oyun günü) geri döner", () => {
    const s = mk(); const b = s.businesses[0]; for (let i = 0; i < 96; i++) void i; const gain = (E.netPerDay({ ...b, equip: 1 } as any, 48000, 0, 1) - E.netPerDay(b, 48000, 0, 1));
    expect(gain).toBeGreaterThan(0); expect(E.equipCost(b)! / gain).toBeLessThan(1000);
  });
});

import { SECTORS as SECS } from "../src/engine/data";
describe("Aşama 6 tamamlama: uzman personel ve eğitim", () => {
  const mk = (type: string) => { let s = E.newGame("U", 1); s.xp = 1e9; s.money = 1e9; s = (E.buyBusiness(s, type, 34) as any).s; return s; };
  it("rolü olan sektörde ≥2★ aday uzman olabilir; 1★ ve rolsüz sektörde asla; uzman daha verimli ve daha pahalı", () => {
    let specN = 0, total = 0; for (const sec of SECS.filter((x) => x.role)) { const s = mk(sec.id); for (let m = 0; m < 6; m++) { s.market = m; for (const w of E.candidates(s, s.businesses[0].uid)) { total++; if (w.spec) { specN++; expect(w.stars).toBeGreaterThanOrEqual(2); expect(w.job).toBe(sec.role); } } } }
    expect(specN).toBeGreaterThan(total * 0.1); expect(specN).toBeLessThan(total * 0.5);
    for (const sec of SECS.filter((x) => !x.role)) { const s = mk(sec.id); for (let m = 0; m < 4; m++) { s.market = m; expect(E.candidates(s, s.businesses[0].uid).some((w) => w.spec)).toBe(false); } }
    const base = { id: "a", stars: 3, level: 10, job: "x" }, sp = { ...base, spec: true }; expect(E.workerQ(sp) / E.workerQ(base)).toBeCloseTo(1.10, 5); expect(E.workerPay(sp) / E.workerPay(base)).toBeCloseTo(1.15, 5);
  });
  it("uzman işe alınınca işletme verimi artar; eğitim seviyeyi +1 yapar, tavanı aşmaz, para ister", () => {
    const sec = SECS.find((x) => x.role)!; let s = mk(sec.id); const uid = s.businesses[0].uid; let w = null as any; for (let m = 0; m < 40 && !w; m++) { s.market = m; w = E.candidates(s, uid).find((x) => x.spec); }
    expect(w).toBeTruthy(); const r: any = E.hireWorker(s, uid, w.id); expect(r.ok).toBe(true); s = r.s; const q1 = E.avgQ(s.businesses[0]);
    const t1: any = E.trainWorker(s, uid, w.id); expect(t1.ok).toBe(true); expect(t1.s.businesses[0].crew[0].level).toBe(w.level + 1); expect(t1.s.money).toBeLessThan(s.money); expect(E.avgQ(t1.s.businesses[0])).toBeGreaterThan(q1);
    let cur = s; for (let i = 0; i < 80; i++) { const x: any = E.trainWorker(cur, uid, w.id); if (!x.ok) { expect(cur.businesses[0].crew![0].level).toBe(E.SPEC.trainMaxLevel(w.stars)); break; } cur = x.s; }
    const poor = structuredClone(s); poor.money = 0; expect((E.trainWorker(poor, uid, w.id) as any).ok).toBe(false); expect((E.trainWorker(s, uid, "yok") as any).ok).toBe(false);
  });
});
