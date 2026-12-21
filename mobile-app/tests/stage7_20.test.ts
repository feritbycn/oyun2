import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as PR from "../src/engine/production";
import * as SU from "../src/engine/supply";
import { CONFIG, SECTORS, SECTOR_MAP } from "../src/engine/data";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
function world(types: [string, number][], lvl = 12) {
  let s = E.newGame("Z", 1); s.xp = 1e9; s.money = 1e9; const uids: string[] = [];
  for (const [t, city] of types) { s = ok(E.buyBusiness(s, t, city)); const b = s.businesses[s.businesses.length - 1]; b.level = lvl; uids.push(b.uid); for (let i = 0; i < 20; i++) { const r: any = E.hire(s, b.uid); if (!r.ok) break; s = r.s; } }
  return { s, uids };
}
const days = (s: GameState, d: number) => E.tick(s, d * CONFIG.dayRealSec);
const SPEC = ["kofte", "restoran", "kafe", "firin", "market", "kasap", "manav", "balik", "dondurma", "fastfood", "lokanta", "tekstil", "butik", "ayakkabi", "mobilya", "elektronik", "telefon", "beyazesya", "galeri", "tamir", "lastik", "yikama", "akaryakit", "sarj", "eczane", "disci", "klinik", "berber", "spor", "otel", "pansiyon", "turizm", "insaat", "enerji", "tarim", "sera", "hayvancilik", "un", "gidafab", "mobfab", "otoparca", "ambalaj", "elekfab", "depo", "lojistik", "kargo", "b2b", "yazilim", "holding"];

describe("Aşama 7/20: sektör kataloğu", () => {
  it("şartnamedeki sektörlerin hepsi var; ≥45; kimlik benzersiz; eski sektörler silinmedi", () => {
    expect(SECTORS.length).toBeGreaterThanOrEqual(45); expect(new Set(SECTORS.map((x) => x.id)).size).toBe(SECTORS.length);
    for (const id of SPEC) expect(SECTOR_MAP[id], id).toBeTruthy();
    for (const id of ["cay", "bakkal", "avm", "luxgaleri"]) expect(SECTOR_MAP[id]).toBeTruthy();
  });
  it("yeni sektörler oynanabilir: asgari kadroda net kâr pozitif, rol/kapasite farklı, hepsi için ekipman modeli var", () => {
    const roles = new Set<string>();
    for (const id of ["kofte", "balik", "dondurma", "lokanta", "butik", "beyazesya", "pansiyon", "mobfab", "otoparca", "ambalaj", "elekfab", "depo", "kargo", "b2b", "holding"]) {
      const d = SECTOR_MAP[id] as any; expect(d.revPerDay).toBeGreaterThan(0); expect(d.opexPerDay).toBeGreaterThan(0); roles.add(d.role); expect(SU.modelsFor(id).length, id).toBeGreaterThan(0);
      const p = E.projection(id, 34); expect(p.net, id).toBeGreaterThan(0);
    }
    expect(roles.size).toBeGreaterThan(10);
  });
  it("her sektörde ekipman seçeneği var; üretim sektörleri sanayi, mutfak sektörleri mutfak ekipmanı alır", () => {
    for (const x of SECTORS) expect(SU.modelsFor(x.id).length, x.id).toBeGreaterThan(0);
    expect(SU.modelsFor("restoran").some((m) => m.id === "firin1")).toBe(true); expect(SU.modelsFor("un").some((m) => m.id === "hat1")).toBe(true);
    expect(SU.modelsFor("giyim").some((m) => m.id === "firin1")).toBe(false);
  });
  it("yeni tarifler: girdi/çıktı tanımlı, sektörleri var", () => {
    for (const id of ["r_furn", "r_pack", "r_elec", "r_oparca"]) { const r = PR.RECIPE_MAP[id]; expect(r).toBeTruthy(); expect(SECTOR_MAP[r.sector]).toBeTruthy(); }
  });
});

describe("Aşama 7/20: tedarikçi, gecikme, kalite", () => {
  it("standart tedarikçi anında depoya girer, nakit sipariş anında düşer; mamul sipariş edilemez", () => {
    let { s, uids } = world([["firin", 1]]); const m0 = s.money;
    s = ok(SU.orderGoods(s, uids[0], "flour", 100, "std")); expect(PR.invCount(s.businesses[0], "flour")).toBe(100); expect(m0 - s.money).toBeCloseTo(100 * Math.round(PR.spot("flour", s.day) * 1.05 * 100) / 100, 5);
    expect((SU.orderGoods(s, uids[0], "bread", 5, "std") as any).ok).toBe(false); expect((SU.orderGoods(s, uids[0], "flour", 5, "yok") as any).ok).toBe(false);
  });
  it("ucuz tedarikçi gecikmeli: ödeme hemen, stok sonra; yoldaki sipariş depo kapasitesini ayırır", () => {
    let { s, uids } = world([["firin", 1]]); const b = () => s.businesses[0], m0 = s.money;
    s = ok(SU.orderGoods(s, uids[0], "flour", 100, "ucuz")); expect(PR.invCount(b(), "flour")).toBe(0); expect(SU.inbound(b())).toBe(100); expect(s.money).toBeLessThan(m0);
    const cap = PR.warehouseCap(b()); expect((SU.orderGoods(s, uids[0], "flour", cap, "std") as any).error).toContain("kapasitesi");
    s = days(s, 4); expect(PR.invCount(b(), "flour")).toBe(100); expect(SU.inbound(b())).toBe(0); expect(b().inv!.flour[0].q).toBe("C");
  });
  it("yetersiz nakit ve proje fonu: serbest nakitten fazlası sipariş edilemez", () => {
    let { s, uids } = world([["firin", 1]]); s.money = 1000; s.pf = 900;
    expect((SU.orderGoods(s, uids[0], "flour", 100, "std") as any).error).toContain("serbest nakit"); expect(s.money).toBe(1000);
  });
  it("kalite derecesi verimi etkiler: A > B > C (aynı girdi, aynı tarif)", () => {
    const out: number[] = [];
    for (const sup of ["prem", "std", "ucuz"]) {
      let { s, uids } = world([["firin", 1]]); const b = () => s.businesses[0];
      s = ok(SU.orderGoods(s, uids[0], "flour", 40, sup)); s = days(s, 4); s = ok(PR.buyGoods(s, uids[0], "energy", 40)); s = ok(PR.startJob(s, uids[0], "r_bread", 1)); s = days(s, 2);
      out.push(PR.invCount(b(), "bread"));
    }
    expect(out[0]).toBeGreaterThan(out[1]); expect(out[1]).toBeGreaterThan(out[2]);
  });
});

describe("Aşama 7/20: otomatik sipariş, uyarılar, bozulma", () => {
  it("eşik altına düşünce otomatik sipariş verir; nakit yoksa uyarı kaydeder, stok negatife düşmez", () => {
    let { s, uids } = world([["firin", 1]]); const b = () => s.businesses[0];
    s = ok(SU.setReorder(s, uids[0], "flour", 50, 200, "std")); s = days(s, 1); expect(PR.invCount(b(), "flour")).toBe(200);
    s.money = 0; b().inv = {}; s = days(s, 1); expect(PR.invCount(b(), "flour")).toBe(0); expect(SU.alerts(s, b()).some((a) => a.kind === "reorder")).toBe(true);
    s.money = 1e9; s = days(s, 1); expect(PR.invCount(b(), "flour")).toBeGreaterThan(0); expect(SU.alerts(s, b()).some((a) => a.kind === "reorder")).toBe(false);
  });
  it("eşik/miktar sınırları ve kapatma", () => {
    let { s, uids } = world([["firin", 1]]); expect((SU.setReorder(s, uids[0], "flour", 1e9, 5, "std") as any).ok).toBe(false); expect((SU.setReorder(s, uids[0], "bread", 5, 5, "std") as any).ok).toBe(false);
    s = ok(SU.setReorder(s, uids[0], "flour", 10, 10, "std")); s = ok(SU.setReorder(s, uids[0], "flour", 0, 0, "std")); expect(s.businesses[0].reorder!.flour).toBeUndefined();
  });
  it("eksik malzeme uyarısı ve stok görünümü (rezerve, birim maliyet, yaş)", () => {
    let { s, uids } = world([["firin", 1]]); const b = () => s.businesses[0];
    expect(SU.alerts(s, b()).some((a) => a.kind === "missing" && a.text.includes("Un"))).toBe(true);
    s = ok(SU.orderGoods(s, uids[0], "flour", 100, "std")); s = ok(PR.buyGoods(s, uids[0], "energy", 40)); s = ok(PR.startJob(s, uids[0], "r_bread", 1));
    const v = SU.stockView(s, b()).find((x) => x.pid === "flour")!; expect(v.n).toBe(60); expect(v.unit).toBeGreaterThan(0);
  });
  it("bozulan stok ayrı fire kaydına yazılır (waste), kâr/COGS'a karışmaz; negatif stok yok", () => {
    let { s, uids } = world([["firin", 1]]); const b = () => s.businesses[0];
    s = ok(SU.orderGoods(s, uids[0], "milk", 50, "std") as any);
    s = days(s, 5); expect(b().waste!.n).toBeCloseTo(50, 5); expect(b().waste!.value).toBeGreaterThan(0); expect(PR.invCount(b(), "milk")).toBe(0);
  });
});

describe("Aşama 7/20: ekipman", () => {
  it("alım tek sefer capex; sektöre uygun olmayan/seviye yetmeyen/nakit yetmeyen reddedilir", () => {
    let { s, uids } = world([["firin", 1]], 12); const m0 = s.money;
    s = ok(SU.buyEquip(s, uids[0], "firin2")); expect(m0 - s.money).toBe(SU.EQ_MAP.firin2.price); expect(s.businesses[0].eq!.length).toBe(1);
    expect((SU.buyEquip(s, uids[0], "hat1") as any).ok).toBe(false);
    const low = world([["firin", 1]], 5); expect((SU.buyEquip(low.s, low.uids[0], "firin3") as any).error).toContain("seviyesi");
    const poor = world([["firin", 1]], 12); poor.s.money = 100; expect((SU.buyEquip(poor.s, poor.uids[0], "firin1") as any).error).toContain("nakit");
  });
  it("günlük bakım+enerji gideri nakitten düşer ve gelir tablosuna (opex) yazılır; ayrıca amortisman gideri yok", () => {
    let { s, uids } = world([["firin", 1]], 12); s = ok(SU.buyEquip(s, uids[0], "firin2")); s.businesses[0].paused = false;
    const m = SU.EQ_MAP.firin2, before = s.money; const L0 = (s.ledger ?? []).reduce((a, d) => a + d.opex, 0);
    const s2 = days(s, 10); const e = s2.businesses[0].eq![0]; expect(e.spent).toBeGreaterThan(m.maint * 9); expect(e.spent).toBeLessThan((m.maint + m.energy * 8) * 11);
    expect(SU.bookValue(s2, e)).toBeLessThan(m.price); expect(SU.bookValue(s2, e)).toBeGreaterThan(m.price * 0.95);   // doğrusal defter değeri
    expect((s2.ledger ?? []).reduce((a, d) => a + d.opex, 0)).toBeGreaterThan(L0);
  });
  it("ekipman üretimi etkiler: ek yuva ve hız (durmuşsa etki yok)", () => {
    let { s, uids } = world([["un", 1]], 42); const b = () => s.businesses[0];
    const base = PR.slots(b(), s); s = ok(SU.buyEquip(s, uids[0], "hat2")); expect(PR.slots(b(), s)).toBe(base + 2); expect(SU.eqSpeed(s, b())).toBeCloseTo(1.15, 5);
    s = ok(PR.buyGoods(s, uids[0], "wheat", 100)); s = ok(PR.buyGoods(s, uids[0], "energy", 10)); s = ok(PR.startJob(s, uids[0], "r_flour", 1)); expect(b().jobs![0].end - s.day).toBeCloseTo(0.5 / 1.15, 5);
    b().eq![0].down = s.day + 5; expect(PR.slots(b(), s)).toBe(base); expect(SU.eqSpeed(s, b())).toBe(1);
  });
  it("kötü durumdaki ekipman zamanla arızalanır (duruş) ve genel bakım durumu %100 yapar; ömür dolunca bakım canlandırmaz", () => {
    let { s, uids } = world([["firin", 1]], 12); s = ok(SU.buyEquip(s, uids[0], "firin1")); let broke = 0;
    for (let i = 0; i < 400 && broke === 0; i++) { s = days(s, 1); if (s.businesses[0].eq![0].down > s.day) broke++; s.money = Math.max(s.money, 1e8); }
    expect(broke).toBeGreaterThan(0); expect(SU.alerts(s, s.businesses[0]).some((a) => a.kind === "broken")).toBe(true);
    s = ok(SU.overhaulEquip(s, uids[0], s.businesses[0].eq![0].id)); expect(s.businesses[0].eq![0].cond).toBe(100);
    s.businesses[0].eq![0].cond = 0; expect((SU.overhaulEquip(s, uids[0], s.businesses[0].eq![0].id) as any).error).toContain("değiştirilmeli");
  });
  it("satış: defter değerinin %40'ı; ekipman listesinden düşer", () => {
    let { s, uids } = world([["firin", 1]], 12); s = ok(SU.buyEquip(s, uids[0], "firin1")); const m0 = s.money, id = s.businesses[0].eq![0].id;
    s = ok(SU.sellEquip(s, uids[0], id)); expect(s.money - m0).toBeCloseTo(SU.EQ_MAP.firin1.price * 0.4, 0); expect(s.businesses[0].eq!.length).toBe(0);
  });
});

describe("Aşama 7/20: değişmezler (rastgele işlem dizisi)", () => {
  it("stok hiçbir zaman negatif olmaz, nakit NaN olmaz, partiler pozitif", () => {
    let { s, uids } = world([["firin", 1], ["un", 1]], 42); let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const cmds = [(u: string) => SU.orderGoods(s, u, rnd() < 0.5 ? "flour" : "wheat", Math.ceil(rnd() * 300), ["std", "ucuz", "prem"][Math.floor(rnd() * 3)]), (u: string) => PR.startJob(s, u, rnd() < 0.5 ? "r_bread" : "r_flour", Math.ceil(rnd() * 3)), (u: string) => PR.sellGoods(s, u, rnd() < 0.5 ? "bread" : "flour", Math.ceil(rnd() * 50)), (u: string) => SU.buyEquip(s, u, ["firin1", "hat1"][Math.floor(rnd() * 2)]), (u: string) => PR.buyGoods(s, u, "energy", Math.ceil(rnd() * 100))];
    for (let i = 0; i < 300; i++) { const u = uids[Math.floor(rnd() * 2)], r: any = cmds[Math.floor(rnd() * cmds.length)](u); if (r.ok) s = r.s; if (i % 5 === 0) s = days(s, 1);
      for (const b of s.businesses) for (const ls of Object.values(b.inv ?? {})) for (const l of ls) { expect(l.n).toBeGreaterThan(0); expect(l.cost).toBeGreaterThanOrEqual(0); }
      expect(Number.isFinite(s.money)).toBe(true); expect(s.money).toBeGreaterThanOrEqual(-1e-6); }
  });
});
