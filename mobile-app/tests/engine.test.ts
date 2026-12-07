import { describe, expect, it } from "vitest";
import { SECTORS, CONFIG } from "../src/engine/data";
import * as E from "../src/engine/economy";

const T0 = 1_700_000_000_000;
function withBiz(type = "bakkal", staff = 1) {
  let s = E.newGame("Test", T0);
  let r = E.buyBusiness(s, type); if (!r.ok) throw new Error(r.error); s = r.s;
  for (let i = 0; i < staff; i++) { const h = E.hire(s, s.businesses[0].uid); if (!h.ok) throw new Error(h.error); s = h.s; }
  return s;
}
describe("işletme satın alma", () => {
  it("nakit düşer, işletme eklenir", () => {
    const s = E.newGame("T", T0); const r = E.buyBusiness(s, "bakkal");
    expect(r.ok && r.s.money).toBe(CONFIG.startCash - 4000);
    expect(r.ok && r.s.businesses.length).toBe(1);
  });
  it("yetersiz nakit / seviye reddedilir", () => {
    const s = E.newGame("T", T0); s.money = 100;
    expect(E.buyBusiness(s, "bakkal").ok).toBe(false);
    expect(E.buyBusiness(E.newGame("T", T0), "restoran").ok).toBe(false);
  });
  it("aynı sektörde birden fazla işletme, özel isim", () => {
    let s = E.newGame("T", T0);
    s = (E.buyBusiness(s, "cay", "Merkez Çay") as any).s; s = (E.buyBusiness(s, "cay") as any).s;
    expect(s.businesses.map((b) => b.name)).toEqual(["Merkez Çay", "Çay Ocağı 2"]);
  });
  it("her sektörün ilk gün kârı pozitif ve sektörler farklı", () => {
    const paybacks = SECTORS.map((x) => E.paybackDays(x));
    expect(paybacks.every((p) => isFinite(p) && p > 0)).toBe(true);
    expect(new Set(paybacks).size).toBeGreaterThan(5);
  });
});
describe("personel ve verimlilik", () => {
  it("personelsiz işletme çok yavaş, yeterli personelle tam hız", () => {
    const a = withBiz("bakkal", 0), b = withBiz("bakkal", 1);
    expect(E.grossPerDay(a.businesses[0], 0)).toBeLessThan(E.grossPerDay(b.businesses[0], 0) * 0.5);
  });
  it("personel kapasitesi aşılamaz", () => {
    let s = withBiz("bakkal", 0); s.money = 1e6;
    const cap = E.staffCap(s.businesses[0]);
    for (let i = 0; i < cap; i++) s = (E.hire(s, s.businesses[0].uid) as any).s;
    expect(E.hire(s, s.businesses[0].uid).ok).toBe(false);
  });
});
describe("zaman, otomatik gelir", () => {
  it("1 gerçek dakika = 1 oyun günü; net gelir otomatik kasaya akar, birikim yok", () => {
    let s = withBiz(); const m0 = s.money; s = E.tick(s, 60);
    expect(s.day).toBeCloseTo(1, 5);
    expect(s.businesses[0].pending).toBe(0);
    const exp = E.grossPerDay(withBiz().businesses[0], 0) - E.opexPerDay(withBiz().businesses[0]);
    expect(s.money - m0).toBeGreaterThan(0);
    expect(s.money - m0).toBeLessThanOrEqual(exp * 1.6 + 1);
    expect(s.businesses[0].totalEarned).toBeCloseTo(s.money - m0, 5);
  });
  it("eski kayıttaki birikmiş gelir kasaya taşınır", () => {
    const s = withBiz(); s.businesses[0].pending = 500; const m0 = s.money;
    const n = E.migrate(s); expect(n.money).toBe(m0 + 500); expect(n.businesses[0].pending).toBe(0);
  });
  it("personel arttıkça karşılanan müşteri ve gelir artar, kapasiteyi aşmaz", () => {
    let s = withBiz("cay", 1); s.money = 1e6; const uid = s.businesses[0].uid;
    const served1 = E.servedPerDay(s.businesses[0], 0), g1 = E.grossPerDay(s.businesses[0], 0);
    s = (E.hire(s, uid) as any).s;
    expect(E.servedPerDay(s.businesses[0], 0)).toBeGreaterThan(served1);
    expect(E.grossPerDay(s.businesses[0], 0)).toBeGreaterThan(g1);
    expect(E.servedPerDay(s.businesses[0], 0)).toBeLessThanOrEqual(E.capacityPerDay(s.businesses[0], 0) + 1e-9);
  });
  it("seviye yükselince kapasite ve kat sayısı büyür (1 katla başlar)", () => {
    let s = withBiz("cay", 1); s.money = 1e9; const uid = s.businesses[0].uid;
    expect(E.floorsOf(1, 1)).toBe(1);
    const cap1 = E.capacityPerDay(s.businesses[0], 0);
    for (let i = 0; i < 20; i++) s = (E.upgrade(s, uid) as any).s;
    expect(E.capacityPerDay(s.businesses[0], 0)).toBeGreaterThan(cap1 * 2);
    expect(E.floorsOf(s.businesses[0].level, 1)).toBeGreaterThan(1);
    expect(E.floorsOf(100, 5)).toBeLessThanOrEqual(8);
  });
});
describe("reklam ödülleri", () => {
  it("nakit ödül verilir, günlük hak ve bekleme süresi uygulanır", () => {
    let s = withBiz(); let now = T0; const m0 = s.money;
    const r = E.adReward(s, now); expect(r.ok).toBe(true); if (!r.ok) return;
    expect(r.s.money).toBeGreaterThan(m0); s = r.s;
    expect(E.adReward(s, now + 1000).ok).toBe(false);           // bekleme
    for (let i = 1; i < E.AD.dailyLimit; i++) { now += E.AD.cooldownSec * 1000 + 1; const k = E.adReward(s, now); expect(k.ok).toBe(true); s = (k as any).s; }
    now += E.AD.cooldownSec * 1000 + 1;
    expect(E.adReward(s, now).ok).toBe(false);                  // günlük hak bitti
    expect(E.adReward(s, now + 24 * 3600_000).ok).toBe(true);   // ertesi gün yenilenir
  });
  it("gelir ×2 süresince kazanç iki katı olur ve süre dolunca biter", () => {
    const base = withBiz("bakkal", 1);
    const b = E.adBoost(base, T0); expect(b.ok).toBe(true); if (!b.ok) return;
    const a = E.tick(structuredClone(base), 60), c = E.tick(b.s, 60);
    expect(c.money - base.money).toBeGreaterThan((a.money - base.money) * 1.9);
    expect(c.money - base.money).toBeLessThan((a.money - base.money) * 2.6);
    let s = b.s; for (let i = 0; i < 12; i++) s = E.tick(s, 60);
    expect(E.adStatus(s, T0 + 1).boostLeftSec).toBe(0);
  });
  it("işletmesizken ×2 verilmez", () => { expect(E.adBoost(E.newGame("T", T0), T0).ok).toBe(false); });
});
describe("maaş", () => {
  it("maaş ayda bir ödenir; para yetmezse borç birikir ve servet negatife düşmez", () => {
    let s = withBiz(); s.money = 0; s.businesses[0].staff = 6; // gelir < maaş yükü
    for (let i = 0; i < 31; i++) s = E.tick(s, 60);
    expect(s.money).toBeGreaterThanOrEqual(0);
    expect(s.unpaid).toBeGreaterThan(0);
    expect(s.unpaid).toBeLessThanOrEqual(CONFIG.workerSalary * 6 * 2);
  });
  it("maaş ödenince kasadan düşer", () => {
    let s = withBiz(); s.money = 50_000;
    for (let i = 0; i < 30; i++) s = E.tick(s, 60);
    expect(s.unpaid).toBe(0);
    expect(s.ledger.reduce((a, d) => a + d.salary, 0)).toBe(CONFIG.workerSalary);
  });
});
describe("geliştirme ve yıldız", () => {
  it("seviye yükseltme ciroyu artırır ve parayı düşürür", () => {
    const s = withBiz(); const b = s.businesses[0];
    const r = E.upgrade(s, b.uid); expect(r.ok).toBe(true);
    if (r.ok) { expect(E.grossPerDay(r.s.businesses[0], 0)).toBeGreaterThan(E.grossPerDay(b, 0)); expect(r.s.money).toBeLessThan(s.money); }
  });
  it("yıldız yükseltme yalnızca para değil şart ister", () => {
    let s = withBiz(); s.money = 1e9;
    expect(E.upgradeStar(s, s.businesses[0].uid).ok).toBe(false);
    s.businesses[0].level = 15; s.businesses[0].staff = 2;
    expect(E.upgradeStar(s, s.businesses[0].uid).ok).toBe(true);
  });
});
describe("servet, lig, çevrimdışı", () => {
  it("net servet nakit + işletme değeri; satış servet kaybettirmez", () => {
    const s = withBiz(); const w = E.netWorth(s); const r = E.sell(s, s.businesses[0].uid);
    expect(r.ok && E.netWorth(r.s)).toBe(w);
  });
  it("15 lig ve eşikler", () => {
    expect(E.leagueOf(0).name).toBe("Çaylak"); expect(E.leagueOf(10_000).name).toBe("Çırak");
    expect(E.leagueOf(99_999).name).toBe("Tüccar"); expect(E.leagueOf(2e12).name).toBe("Efsane");
  });
  it("çevrimdışı kazanç 8 saatle sınırlı, net hesaplanır, kasa eksiye düşmez", () => {
    const s = withBiz(); const day = 86_400_000;
    const { s: n, report } = E.applyOffline(s, T0 + 3 * day);
    expect(report!.seconds).toBe(8 * 3600);
    expect(report!.net).toBeCloseTo(report!.revenue - report!.opex - report!.salary, 3);
    expect(n.money).toBeGreaterThanOrEqual(0);
  });
  it("saat geri alınırsa kazanç yok", () => {
    const s = withBiz(); const { report } = E.applyOffline(s, T0 - 10 * 3600_000);
    expect(report).toBeNull();
  });
  it("reklamla ikiye katlama yalnızca bir kez", () => {
    const s = withBiz(); const { s: n, report } = E.applyOffline(s, T0 + 2 * 3600_000);
    const d = E.doubleOffline(n, report!); expect(d.ok).toBe(true);
    if (d.ok) expect(E.doubleOffline(d.s.s, d.s.r).ok).toBe(false);
  });
});
describe("görevler", () => {
  it("görev tamamlanır ve ödül bir kez alınır", () => {
    const s = withBiz(); expect(s.tasks.find((t) => t.id === "buy1")!.done).toBe(true);
    const c = E.claimTask(s, "buy1"); expect(c.ok).toBe(true);
    if (c.ok) expect(E.claimTask(c.s, "buy1").ok).toBe(false);
  });
});
