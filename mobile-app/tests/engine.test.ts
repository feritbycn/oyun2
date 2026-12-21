import { describe, expect, it } from "vitest";
import { SECTORS, CONFIG } from "../src/engine/data";
import * as E from "../src/engine/economy";

const T0 = 1_700_000_000_000;
function withBiz(type = "bakkal", staff = 1) {
  let s = E.newGame("Test", T0);
  let r = E.buyBusiness(s, type, 6); if (!r.ok) throw new Error(r.error); s = r.s; s.businesses[0].staff = 0;
  for (let i = 0; i < staff; i++) { const h = E.hire(s, s.businesses[0].uid); if (!h.ok) throw new Error(h.error); s = h.s; }
  return s;
}
describe("işletme satın alma", () => {
  it("nakit düşer, işletme eklenir", () => {
    const s = E.newGame("T", T0); const r = E.buyBusiness(s, "bakkal", 6);
    expect(r.ok && r.s.money).toBe(CONFIG.startCash - E.setupCost("bakkal", 6));
    expect(r.ok && r.s.businesses.length).toBe(1);
  });
  it("yetersiz nakit / seviye reddedilir", () => {
    const s = E.newGame("T", T0); s.money = 100;
    expect(E.buyBusiness(s, "bakkal", 6).ok).toBe(false);
    expect(E.buyBusiness(E.newGame("T", T0), "restoran", 6).ok).toBe(false);
  });
  it("aynı sektörde birden fazla işletme, özel isim", () => {
    let s = E.newGame("T", T0);
    s = (E.buyBusiness(s, "cay", 34, "Merkez Çay") as any).s; s = (E.buyBusiness(s, "cay", 34) as any).s;
    expect(s.businesses.map((b) => b.name)).toEqual(["Merkez Çay", "Çay Ocağı – İstanbul 2. Şube"]);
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
  it("5 gerçek dakika = 1 oyun günü; net gelir otomatik kasaya akar, birikim yok", () => {
    let s = withBiz(); const m0 = s.money; s = E.tick(s, CONFIG.dayRealSec);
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
    for (let i = 0; i < 8; i++) s = (E.upgrade(s, uid) as any).s;
    s.businesses[0].level = 40;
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
  it("gelir ×2 süresince kazanç artar ama %25 marj sınırı korunur (ciro büyür, marj büyümez) ve süre dolunca biter", () => {
    const base = withBiz("bakkal", 1);
    const b = E.adBoost(base, T0); expect(b.ok).toBe(true); if (!b.ok) return;
    const a = E.tick(structuredClone(base), CONFIG.dayRealSec), c = E.tick(b.s, CONFIG.dayRealSec);
    expect(c.money - base.money).toBeGreaterThan((a.money - base.money) * 1.15);       // Aşama 4: marj tavanı yüzünden iki katı DEĞİL
    expect(c.money - base.money).toBeLessThan((a.money - base.money) * 2.1);
    let s = b.s; for (let i = 0; i < 12; i++) s = E.tick(s, CONFIG.dayRealSec);
    expect(E.adStatus(s, T0 + 1).boostLeftSec).toBe(0);
  });
  it("işletmesizken ×2 verilmez", () => { expect(E.adBoost(E.newGame("T", T0), T0).ok).toBe(false); });
});
describe("maaş", () => {
  it("maaş ayda bir ödenir; para yetmezse borç birikir ve servet negatife düşmez", () => {
    let s = withBiz(); s.money = 0; s.businesses[0].staff = 16; // gelir < maaş yükü
    for (let i = 0; i < 31; i++) s = E.tick(s, CONFIG.dayRealSec);
    expect(s.money).toBeGreaterThanOrEqual(0);
    expect(s.unpaid).toBeGreaterThan(0);
    expect(s.unpaid).toBeLessThanOrEqual(E.payroll(s) * 2 + 1);
  });
  it("maaş ödenince kasadan düşer", () => {
    let s = withBiz(); s.money = 50_000;
    for (let i = 0; i < 30; i++) s = E.tick(s, CONFIG.dayRealSec);
    expect(s.unpaid).toBe(0);
    expect(s.ledger.reduce((a, d) => a + d.salary, 0)).toBeCloseTo(E.wageOf(s.businesses[0]), 4);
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

import { CITIES, CITY_MAP, cityFx, competitionMult } from "../src/engine/cities";
import { GEO } from "../src/engine/geo";
import { tl } from "../src/engine/format";
describe("başlangıç ekonomisi", () => {
  it("ilk işletmede 1 personel ücretsiz gelir, ikincide gelmez; maaş normal işler", () => {
    let s = E.newGame("T", T0); const m0 = s.money; s = (E.buyBusiness(s, "cay", 6) as any).s;
    expect(s.businesses[0].staff).toBe(1); expect(s.money).toBe(m0 - E.setupCost("cay", 6)); expect(E.salaryPerDay(s.businesses[0])).toBeGreaterThan(0);
    s = (E.buyBusiness(s, "cay", 6) as any).s; expect(s.businesses[1].staff).toBe(0);
  });
  it("kuruluş öncesi tahmin: toplam sermaye = kuruluş + işe alım + ilk maaş", () => {
    const p = E.projection("cay", 34); expect(p.minCapital).toBeCloseTo(p.setup + p.hire + p.firstMonthSalary, 5); expect(p.net).toBeGreaterThan(0);
  });
});
describe("il sistemi", () => {
  it("81 il, 81 harita yolu, plaka 1–81, her ilin sınırı var", () => {
    expect(CITIES.length).toBe(81); expect(GEO.length).toBe(81);
    expect(new Set(CITIES.map((c) => c.id)).size).toBe(81);
    expect(CITY_MAP[34].name).toBe("İstanbul"); expect(CITY_MAP[69].name).toBe("Bayburt"); expect(CITY_MAP[6].name).toBe("Ankara");
    expect(GEO.every((g) => g.d.length > 40 && g.cx > 0 && g.cy > 0)).toBe(true);
  });
  it("hiçbir il uç değerde değil: tüm sektörlerde çarpanlar makul aralıkta", () => {
    for (const c of CITIES) for (const x of SECTORS) { const f = cityFx(c.id, x.id); expect(f.rev).toBeGreaterThan(0.55); expect(f.rev).toBeLessThan(2.1); expect(f.setup).toBeGreaterThan(0.7); expect(f.setup).toBeLessThan(1.55); }
  });
  it("İstanbul daha pahalı ama günlük net kâr her ilde pozitif (çay ocağı, 1 personel)", () => {
    const net = (city: number) => { let s = E.newGame("T", T0); s = (E.buyBusiness(s, "cay", city) as any).s; return E.netPerDay(s.businesses[0], 0); };
    expect(E.setupCost("cay", 34)).toBeGreaterThan(E.setupCost("cay", 69) * 1.5);
    for (const c of CITIES) expect(net(c.id)).toBeGreaterThan(0);
    expect(net(34)).toBeGreaterThan(net(69));
  });
  it("turizm ili otelci/kafe için, sanayi ili tamir için avantajlı", () => {
    expect(cityFx(7, "kafe").rev).toBeGreaterThan(cityFx(69, "kafe").rev);
    expect(cityFx(41, "tamir").rev / CITY_MAP[41].customer).toBeGreaterThan(cityFx(7, "tamir").rev / CITY_MAP[7].customer);
  });
  it("il seçmeden işletme kurulamaz; aynı ilde sınırsız aynı tür şube, farklı ilde ayrı gelir", () => {
    const s0 = E.newGame("T", T0); expect(E.buyBusiness(s0, "cay", 0).ok).toBe(false); expect(E.buyBusiness(s0, "cay", 99).ok).toBe(false);
    let s = s0; s.money = 1e9; s.xp = 1e6;
    for (let i = 0; i < 30; i++) s = (E.buyBusiness(s, "cay", 34) as any).s;
    s = (E.buyBusiness(s, "cay", 6) as any).s;
    expect(s.businesses.filter((b) => b.city === 34).length).toBe(30);
    expect(s.businesses[29].name).toBe("Çay Ocağı – İstanbul 30. Şube");
    expect(E.cityStats(s, 34).count).toBe(30); expect(E.cityStats(s, 6).count).toBe(1);
    const cm = E.compMap(s);
    expect(E.grossPerDay(s.businesses[0], 0, 0, E.compOf(cm, s.businesses[0]))).not.toBeCloseTo(E.grossPerDay(s.businesses[30], 0, 0, E.compOf(cm, s.businesses[30])), 0);
  });
  it("rekabet kârı azaltır ama en fazla %40 (zarara sokmaz)", () => {
    expect(competitionMult(1, 1.4)).toBe(1); expect(competitionMult(10, 1)).toBeLessThan(1); expect(competitionMult(100000, 1.4)).toBe(0.6);
  });
  it("her şubenin gelir/gideri ayrı; bir şubenin yükseltmesi diğerine yansımaz", () => {
    let s = E.newGame("T", T0); s.money = 1e7; s = (E.buyBusiness(s, "cay", 34) as any).s; s = (E.buyBusiness(s, "cay", 34) as any).s;
    const [a, b] = s.businesses.map((x) => x.uid); const g1 = E.grossPerDay(s.businesses[1], 0);
    s = (E.upgrade(s, a) as any).s;
    expect(s.businesses[0].level).toBe(2); expect(s.businesses[1].level).toBe(1); expect(E.grossPerDay(s.businesses[1], 0)).toBe(g1); void b;
  });
  it("eski kayıtta ilsiz işletme tek seferlik ücretsiz il seçer, parası korunur", () => {
    let s = E.newGame("T", T0); s = (E.buyBusiness(s, "cay", 6) as any).s; s.businesses[0].city = undefined; const m = s.money;
    expect(E.cityless(s).length).toBe(1);
    const r = E.assignCity(s, s.businesses[0].uid, 35); expect(r.ok).toBe(true); if (!r.ok) return;
    expect(r.s.money).toBe(m); expect(r.s.businesses[0].city).toBe(35); expect(E.assignCity(r.s, r.s.businesses[0].uid, 6).ok).toBe(false);
  });
  it("faaliyet durdurma: gelir durur, bakım gideri sürer; yeniden başlatılır", () => {
    let s = E.newGame("T", T0); s = (E.buyBusiness(s, "cay", 6) as any).s; s = (E.setPaused(s, s.businesses[0].uid, true) as any).s;
    expect(E.grossPerDay(s.businesses[0], 0)).toBe(0); const m = s.money; s = E.tick(s, CONFIG.dayRealSec); expect(s.money).toBeLessThan(m);
    s = (E.setPaused(s, s.businesses[0].uid, false) as any).s; expect(E.grossPerDay(s.businesses[0], 0)).toBeGreaterThan(0);
  });
  it("büyük paralar okunabilir biçimde gösterilir", () => {
    expect(tl(1250)).toBe("1.250 TL"); expect(tl(1.25e6)).toBe("1,25 Milyon TL"); expect(tl(1.25e9)).toBe("1,25 Milyar TL"); expect(tl(1.25e12)).toBe("1,25 Trilyon TL"); expect(tl(1.25e15)).toBe("1,25 Katrilyon TL");
  });
  it("binlerce işletmede ilerleme hızlı (toplu hesap)", () => {
    let s = E.newGame("T", T0); s.money = 1e12; s.xp = 1e6;
    s = (E.buyBusiness(s, "cay", 1) as any).s; const proto = s.businesses[0];
    s.businesses = Array.from({ length: 3000 }, (_, i) => ({ ...structuredClone(proto), uid: `b${i}`, city: 1 + (i % 81) }));
    const t0 = performance.now(); s = E.tick(s, CONFIG.dayRealSec); expect(performance.now() - t0).toBeLessThan(1500);
    expect(s.businesses.length).toBe(3000);
  });
});
describe("personel piyasası", () => {
  it("10 aday, 1–5 yıldız, farklı seviye; yıldız/seviye arttıkça işe alma ve maaş artar", () => {
    const s = withBiz("cay", 0), uid = s.businesses[0].uid, c = E.candidates(s, uid);
    expect(c.length).toBe(10); expect(new Set(c.map((w) => w.stars)).size).toBe(5); expect(Math.max(...c.map((w) => w.level))).toBeGreaterThan(Math.min(...c.map((w) => w.level)) + 10);
    const b = s.businesses[0], lo = c.find((w) => w.stars === 1)!, hi = c.find((w) => w.stars === 5)!;
    expect(E.hireFee(b, hi)).toBeGreaterThan(E.hireFee(b, lo) * 2); expect(E.workerMonthly(b, hi)).toBeGreaterThan(E.workerMonthly(b, lo) * 2);
    expect(E.candidates(s, uid)).toEqual(c);                       // aynı sayaç = aynı adaylar
    const r = E.refreshMarket(s); expect(r.ok && E.candidates(r.s, uid)[0].id).not.toBe(c[0].id);
  });
  it("yüksek yıldızlı personel geliri artırır ve maaşı da artırır; işe alınan aday listeden çıkar", () => {
    let s = withBiz("cay", 0); s.money = 1e6; const uid = s.businesses[0].uid; const c = E.candidates(s, uid);
    const lo = c.find((w) => w.stars === 1)!, hi = c.find((w) => w.stars === 5)!;
    const a = (E.hireWorker(s, uid, lo.id) as any).s, b = (E.hireWorker(s, uid, hi.id) as any).s;
    expect(E.grossPerDay(b.businesses[0], 0)).toBeGreaterThan(E.grossPerDay(a.businesses[0], 0));
    expect(E.salaryPerDay(b.businesses[0])).toBeGreaterThan(E.salaryPerDay(a.businesses[0]));
    expect(E.candidates(a, uid).some((w) => w.id === lo.id)).toBe(false);
    expect(a.money).toBe(s.money - E.hireFee(s.businesses[0], lo));
  });
  it("çıkarma: seçilen kişi gider, kapasite ve para kontrolü", () => {
    let s = withBiz("cay", 0); s.money = 1e6; const uid = s.businesses[0].uid; const c = E.candidates(s, uid);
    s = (E.hireWorker(s, uid, c[0].id) as any).s; s = (E.hireWorker(s, uid, c[5].id) as any).s;
    expect(s.businesses[0].staff).toBe(2); expect(E.hireWorker(s, uid, c[9].id).ok).toBe(false); // kapasite 2
    s = (E.fire(s, uid, c[0].id) as any).s; expect(s.businesses[0].staff).toBe(1); expect(s.businesses[0].crew!.map((w) => w.id)).toEqual([c[5].id]);
    expect(E.fire(s, uid, "yok").ok).toBe(false);
    const poor = withBiz("cay", 0); poor.money = 10; expect(E.hireWorker(poor, poor.businesses[0].uid, E.candidates(poor, poor.businesses[0].uid)[9].id).ok).toBe(false);
  });
});

describe("mağaza ve profil", () => {
  it("altın ile satın alma: gelir ×2, malzeme paketi (gider azalır), nakit paketi; yetersiz altın reddedilir", () => {
    const base = withBiz("bakkal", 1);
    const b = E.buyShop(base, "boost30"); expect(b.ok).toBe(true); if (!b.ok) return; expect(b.s.diamonds).toBe(base.diamonds - 10);
    const a1 = E.tick(structuredClone(base), CONFIG.dayRealSec), b1 = E.tick(b.s, CONFIG.dayRealSec);
    expect(b1.money - base.money).toBeGreaterThan((a1.money - base.money) * 1.15);
    const c = E.buyShop(base, "supply30"); expect(c.ok).toBe(true); if (!c.ok) return;
    expect(E.tick(c.s, CONFIG.dayRealSec).money).toBeGreaterThan(a1.money - 0.5);       // Aşama 4: gider düşüşü marjı %25 üstüne çıkaramaz (fark dengeleme katkısına gider)
    const m = E.buyShop(base, "cash"); expect(m.ok && m.s.money).toBeGreaterThanOrEqual(base.money + 5000);
    const poor = structuredClone(base); poor.diamonds = 1; expect(E.buyShop(poor, "boost30").ok).toBe(false);
    expect(E.buyShop(E.newGame("T", T0), "boost30").ok).toBe(false);
  });
  it("reklamla altın kazanılır, günlük hak paylaşılır", () => {
    const s = withBiz(); const r = E.adGold(s, T0); expect(r.ok && r.s.diamonds).toBe(s.diamonds + E.AD_GOLD);
  });
  it("ad değiştirme altın ister, geçersiz adı reddeder, aynı adı reddeder", () => {
    const s = E.newGame("Ferit", T0); const r = E.renamePlayer(s, "Yeni Patron"); expect(r.ok && r.s.name).toBe("Yeni Patron"); expect(r.ok && r.s.diamonds).toBe(s.diamonds - E.RENAME_COST);
    expect(E.renamePlayer(s, "a").ok).toBe(false); expect(E.renamePlayer(s, "<b>x</b>").ok).toBe(false); expect(E.renamePlayer(s, "Ferit").ok).toBe(false);
    const poor = E.newGame("Ferit", T0); poor.diamonds = 5; expect(E.renamePlayer(poor, "Baska Ad").ok).toBe(false);
  });
  it("oynama süresi tick ile birikir", () => { let s = E.newGame("T", T0); s = E.tick(s, 30); s = E.tick(s, 30); expect(s.playSec).toBe(60); });
});

describe("genişletilmiş sektörler", () => {
  it("her sektör makul geri dönüşle kârlı; fiyat listeleri var; sınır değerleri tutarlı", async () => {
    const { SECTORS, priceList } = await import("../src/engine/data");
    expect(SECTORS.length).toBeGreaterThanOrEqual(45);
    for (const x of SECTORS) {
      const p = E.projection(x.id, 34);
      expect(p.net, x.id).toBeGreaterThan(0);
      expect(x.cost / p.net, x.id).toBeLessThan(600);   // hedefler 45–450 gün
    }
    expect(priceList("luxgaleri", "x")!.every((c) => c.price >= 3_000_000)).toBe(true);
    expect(priceList("araba", "BNC")![0].name).toContain("BNC");
    expect(priceList("bakkal", "x")).toBeNull();
  });
  it("kayıt eski sürümden yeni sektörlerle bozulmadan yüklenir", () => {
    const s0 = E.newGame("T", T0); s0.xp = 1e9; s0.money = 1e9; const rr = E.buyBusiness(s0, "galeri", 6); if (!rr.ok) throw new Error(rr.error); const j = JSON.parse(JSON.stringify(rr.s)); delete j.playSec; delete j.created;
    expect(E.migrate(j).businesses[0].type).toBe("galeri");
  });
});

describe("günlük ödül", () => {
  it("altın ve nakit uygular; işletmesiz bile en az 500 TL/gün", () => {
    const s = E.newGame("T", T0), r = E.applyDaily(s, { gold: 5, cashDays: 4 });
    expect(r.diamonds).toBe(s.diamonds + 5); expect(r.money).toBeGreaterThanOrEqual(s.money + 2000);
    expect(E.dailyCash(withBiz(), 10)).toBeGreaterThan(E.dailyCash(s, 10) - 1);
  });
});
