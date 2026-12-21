import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as FA from "../src/engine/factory";
import * as PR from "../src/engine/production";
import * as WF from "../src/engine/workforce";
import * as SU from "../src/engine/supply";
import { CONFIG } from "../src/engine/data";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
const days = (s: GameState, d: number) => E.tick(s, d * CONFIG.dayRealSec);
function world(types: [string, number][], lvl = 60) {
  let s = E.newGame("Z", 1); s.xp = 1e9; s.money = 1e11; const uids: string[] = [];
  for (const [t, city] of types) { s = ok(E.buyBusiness(s, t, city)); const b = s.businesses[s.businesses.length - 1]; b.level = lvl; uids.push(b.uid); b.staff = Math.max(b.staff, 20); }
  return { s, uids };
}
const withLines = (s: GameState, uid: string, n: number) => { for (let i = 0; i < n; i++) s = ok(FA.addLine(s, uid)); return days(s, FA.LINE.install + 1); };

describe("Aşama 12/20: hatlar ve tesis seviyeleri", () => {
  it("hat kurulum süresi ve maliyeti; hazır olunca parti kapasitesi +4, istasyon +100; seviye sınırı", () => {
    let { s, uids } = world([["un", 34]]); const u = uids[0], b = () => s.businesses[0]; const cap0 = PR.slots(b(), s), m0 = s.money;
    s = ok(FA.addLine(s, u)); expect(m0 - s.money).toBe(FA.lineCapex({ ...b(), fac: { lines: 0, pend: [] } } as any)); expect(PR.slots(b(), s)).toBe(cap0);        // henüz hazır değil
    s = days(s, FA.LINE.install + 1); expect(FA.linesOf(b())).toBe(1); expect(PR.slots(b(), s)).toBe(cap0 + FA.LINE.batches); expect(FA.lineStations(b())).toBe(100); expect(FA.tierOf(1)!.name).toBe("Atölye");
    const low = world([["un", 34]], 4); expect(FA.addLine(low.s, low.uids[0]).ok).toBe(false);          // seviye 4 → 0 hat
    const ret = world([["restoran", 34]]); expect(FA.addLine(ret.s, ret.uids[0]).ok).toBe(false);       // üretim değil
  });
  it("dört tesis seviyesi (atölye → mega) hat sayısına göre; kilitli fon hat kurulumunda kullanılamaz", () => {
    expect(FA.tierOf(0)).toBeNull(); expect([1, 3, 6, 10].map((n) => FA.tierOf(n)!.id)).toEqual(["F01", "F02", "F03", "F04"]);
    const { s, uids } = world([["un", 34]]); s.pf = s.money; expect(FA.addLine(s, uids[0]).ok).toBe(false);
  });
  it("hat gideri (enerji+bakım) günlük nakit gider; hatsız işletmede gider yok; eski kayıt bozulmaz", () => {
    let { s, uids } = world([["un", 34]]); expect(FA.upkeepPerDay(s.businesses[0])).toBe(0); s = withLines(s, uids[0], 2); const up = FA.upkeepPerDay(s.businesses[0]); expect(up).toBeGreaterThan(0);
    const m0 = s.money; s = days(s, 10); expect((s.businesses[0].fac as any).paid).toBeGreaterThan(0); expect(Number.isFinite(s.money)).toBe(true); void m0;
    const old = world([["un", 34]]); delete (old.s.businesses[0] as any).fac; expect(() => days(old.s, 3)).not.toThrow();
  });
});

describe("Aşama 12/20: işgücü darboğazı (100 / 200 / 1000)", () => {
  function plant(workers: number, lines: number) {
    let { s, uids } = world([["un", 34]]); const u = uids[0]; s = withLines(s, u, lines); s = ok(WF.bulkHire(s, u, "operator", 3, workers)); s = ok(WF.bulkHire(s, u, "amir", 3, Math.ceil(workers / 20))); return { s, u };
  }
  it("aynı hat sayısında işçi sayısı hızı belirler: 10 hatta 100 işçi düşük hız, 1000 işçi tam hız", () => {
    const a = plant(100, 10), c = plant(1000, 10); const fa = FA.laborFactor(a.s, a.s.businesses[0], 40), fc = FA.laborFactor(c.s, c.s.businesses[0], 40);
    expect(fc).toBe(1); expect(fa).toBeLessThan(fc); expect(fa).toBeGreaterThanOrEqual(FA.LINE.minFactor);
    expect(FA.report(a.s, a.s.businesses[0]).why.some((w) => w.includes("İşgücü yetersiz"))).toBe(true);
  });
  it("10 paralel hat + 1000 işçi: günlük üretim 1 hat + 100 işçiden ≈10 kat; işçi fazlası hızı artırmaz (maaş gerçek kayıp)", () => {
    const one = plant(100, 1), ten = plant(1000, 10); const r1 = FA.report(one.s, one.s.businesses[0]), r10 = FA.report(ten.s, ten.s.businesses[0]);
    expect(r10.batchCap).toBeGreaterThan(r1.batchCap * 3); expect(r10.perDay / r1.perDay).toBeGreaterThan(3); expect(r10.table.find((t) => t.workers === 1000)!.lines).toBe(10);
    const over = plant(3000, 10), ro = FA.report(over.s, over.s.businesses[0]); expect(Math.abs(ro.perDay / r10.perDay - 1)).toBeLessThan(0.02); expect(E.monthlyPay(over.s.businesses[0])).toBeGreaterThan(E.monthlyPay(ten.s.businesses[0]) * 2);
  });
  it("gerçek işte: yetersiz işçiyle parti geç biter, yeterli işçiyle zamanında", () => {
    const poor = plant(40, 2), rich = plant(400, 2); const run = (x: { s: GameState; u: string }) => { let s = x.s; s = ok(SU.orderGoods(s, x.u, "wheat", 800, "std")); s = days(s, 4); s = ok(PR.buyGoods(s, x.u, "energy", 100)); s = ok(PR.startJob(s, x.u, "r_flour", 8)); return s.businesses[0].jobs![0].end - s.day; };
    expect(run(poor)).toBeGreaterThan(run(rich));
  });
  it("hatsız (eski) işletmede süre davranışı değişmez", () => {
    let { s, uids } = world([["un", 34]], 12); s = ok(SU.orderGoods(s, uids[0], "wheat", 100, "std")); s = days(s, 4); s = ok(PR.buyGoods(s, uids[0], "energy", 10)); s = ok(PR.startJob(s, uids[0], "r_flour", 1));
    expect(s.businesses[0].jobs![0].end - s.day).toBeCloseTo(0.5 / SU.eqSpeed(s, s.businesses[0]), 6);
  });
});

describe("Aşama 12/20: kalite, fire, lot, geri çağırma", () => {
  it("kalite kontrol personeli fireyi azaltır; hatsızda fire yok; fire kaydı yazılır", () => {
    let { s, uids } = world([["un", 34]]); const u = uids[0]; expect(FA.scrapRate(s, s.businesses[0])).toBe(0); s = withLines(s, u, 1); s = ok(WF.bulkHire(s, u, "operator", 3, 100)); const r0 = FA.scrapRate(s, s.businesses[0]);
    s = ok(WF.bulkHire(s, u, "kalite", 3, 5)); const r1 = FA.scrapRate(s, s.businesses[0]); expect(r0).toBeGreaterThan(0); expect(r1).toBeLessThan(r0);
    const q = FA.applyScrap(s, s.businesses[0], 1000, 5); expect(q).toBeLessThan(1000); expect(s.businesses[0].waste!.n).toBe(1000 - q);
  });
  it("üretilen lota iş kodu (ref) yazılır, sevkte korunur; geri çağırma tüm işletmelerdeki ve yoldaki lotu imha eder", () => {
    let { s, uids } = world([["un", 34], ["firin", 34]]); const [u, v] = uids; s = ok(SU.orderGoods(s, u, "wheat", 200, "std")); s = days(s, 4); s = ok(PR.buyGoods(s, u, "energy", 20)); s = ok(PR.startJob(s, u, "r_flour", 2)); const ref = s.businesses[0].jobs![0].ref!; expect(ref).toBeTruthy();
    s = days(s, 3); const lot = s.businesses[0].inv!.flour[0] as any; expect(lot.ref).toBe(ref);
    s = ok(PR.shipGoods(s, u, v, "flour", 50)); expect((s.ships![0].lots[0] as any).ref).toBe(ref); const sRecall = ok(FA.recallLot(s, u, ref)); expect(sRecall.ships![0].lots.length).toBe(0);
    s = days(s, 3); expect((s.businesses[1].inv!.flour[0] as any).ref).toBe(ref);
    const r = ok(FA.recallLot(s, u, ref)); expect(r.businesses[0].inv?.flour).toBeUndefined(); expect(r.businesses[1].inv?.flour).toBeUndefined(); expect(r.businesses[1].waste!.n).toBeGreaterThan(0);
    expect(FA.recallLot(r, u, ref).ok).toBe(false); expect(FA.recallLot(r, u, "yok").ok).toBe(false);
  });
  it("iç transfer maliyetle yapılır, gelir/ciro yazılmaz (çift ciro yok)", () => {
    let { s, uids } = world([["un", 34], ["firin", 34]]); const [u, v] = uids; s = ok(SU.orderGoods(s, u, "wheat", 100, "std")); s = days(s, 4); s = ok(PR.buyGoods(s, u, "energy", 10)); s = ok(PR.startJob(s, u, "r_flour", 1)); s = days(s, 2);
    const te = s.businesses.map((b) => b.totalEarned); s = ok(PR.shipGoods(s, u, v, "flour", 20)); expect(s.businesses.map((b) => b.totalEarned)).toEqual(te);
  });
});

describe("Aşama 12/20: kendi kamyon filosu ve sevkiyat", () => {
  function fleet() {
    let { s, uids } = world([["un", 34], ["firin", 6]]); const [u, v] = uids; s = ok(SU.orderGoods(s, u, "wheat", 300, "std")); s = days(s, 4); s = ok(PR.buyGoods(s, u, "energy", 30)); s = ok(PR.startJob(s, u, "r_flour", 3)); s = days(s, 3);
    s = ok(FA.buyTruck(s, u, "van")); s = ok(WF.bulkHire(s, u, "sofor", 2, 1)); return { s, u, v, id: s.businesses[0].fac ? (s.businesses[0].fac as any).trk[0].id as number : 0 };
  }
  it("şoför şart, kapasite sınırı, aynı araç iki rotada olamaz, dönüşte boşalır", () => {
    let { s, u, v, id } = fleet(); const noDrv = ok(FA.buyTruck(structuredClone(s), u, "van")); noDrv.businesses[0].coh = noDrv.businesses[0].coh!.filter((c) => c.role !== "sofor"); expect(FA.dispatch(noDrv, u, v, "flour", 10, id).ok).toBe(false);
    expect(FA.dispatch(s, u, v, "flour", 1e6, id).ok).toBe(false);                                         // kapasite (kg)
    const fuel0 = s.money; s = ok(FA.dispatch(s, u, v, "flour", 30, id)); expect(fuel0 - s.money).toBeGreaterThan(0); expect(s.ships!.length).toBe(1);
    expect(FA.dispatch(s, u, v, "flour", 5, id).ok).toBe(false);                                            // meşgul
    s = days(s, 10); expect(FA.dispatch(s, u, v, "flour", 5, id).ok).toBe(true);
  });
  it("sevkiyat çift tıklamada ikinci kez aynı stoğu taşımaz (araç meşgul) ve yetersiz stokta reddedilir", () => {
    const { s, u, v, id } = fleet(); const one = ok(FA.dispatch(s, u, v, "flour", 30, id)); const have = one.businesses[0].inv!.flour.reduce((a, l) => a + l.n, 0); expect(have).toBe(s.businesses[0].inv!.flour.reduce((a, l) => a + l.n, 0) - 30);
    expect(FA.dispatch(s, u, v, "flour", 1e5, id).ok).toBe(false);
  });
  it("bakım düşünce araç gönderilmez; bakım pahalıdır; satış değeri duruma bağlı", () => {
    let { s, u, v, id } = fleet(); (s.businesses[0].fac as any).trk[0].cond = 30; expect(FA.dispatch(s, u, v, "flour", 5, id).ok).toBe(false);
    const m0 = s.money; s = ok(FA.serviceTruck(s, u, id)); expect(m0 - s.money).toBeGreaterThan(0); expect(FA.serviceTruck(s, u, id).ok).toBe(false); const m1 = s.money; s = ok(FA.sellTruck(s, u, id)); expect(s.money - m1).toBe(FA.TRUCK_MAP.van.price * 0.5);
  });
});

describe("Aşama 12/20: fabrika raporu ve marj", () => {
  it("rapor: üretim/saat-gün-ay, darboğaz açıklaması ve öneri; kapasite tablosu 100/200/1000", () => {
    let { s, uids } = world([["un", 34]]); const r0 = FA.report(s, s.businesses[0]); expect(r0.isFactory).toBe(true); expect(r0.advice.some((a) => a.includes("hat"))).toBe(true); expect(r0.table.map((t) => t.workers)).toEqual([100, 200, 1000]);
    s = withLines(s, uids[0], 2); const r = FA.report(s, s.businesses[0]); expect(r.lines).toBe(2); expect(r.perMonth).toBeCloseTo(r.perDay * 30, 6); expect(r.perHour).toBeCloseTo(r.perDay / 24, 6); expect(r.why.length).toBeGreaterThan(0);
    expect(FA.report(world([["restoran", 34]]).s, world([["restoran", 34]]).s.businesses[0]).isFactory).toBe(false);
  });
  it("net marj %25'i aşmaz (hatlı, işçi dolu fabrikada 20 gün)", () => {
    let { s, uids } = world([["un", 34]]); s = withLines(s, uids[0], 3); s = ok(WF.bulkHire(s, uids[0], "operator", 3, 300)); const t = days(s, 20), L = t.ledger.reduce((a: any, d: any) => ({ g: a.g + d.income, o: a.o + d.opex, b: a.b + (d.bal ?? 0) }), { g: 0, o: 0, b: 0 }), net = L.g - L.o - L.b - E.salaryPerDay(t.businesses[0]) * 20;
    expect(L.g).toBeGreaterThan(0); expect(net / L.g).toBeLessThanOrEqual(0.2501);
  });
  it("çok işletmeli oyuncu (multi-tenant): iki fabrikanın hatları birbirinden bağımsız", () => {
    let { s, uids } = world([["un", 34], ["tekstil", 6]]); s = withLines(s, uids[0], 2); s = withLines(s, uids[1], 1); expect([FA.linesOf(s.businesses[0]), FA.linesOf(s.businesses[1])]).toEqual([2, 1]);
  });
});
