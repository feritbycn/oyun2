import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import * as E from "../src/engine/economy";
import * as ES from "../src/engine/estate";
import * as W from "../src/engine/wealth";
import { CONFIG } from "../src/engine/data";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
const rich = (m = 1e10) => { const s = E.newGame("E", 1); s.xp = 1e9; s.money = m; return s; };
const days = (s: GameState, d: number) => E.tick(s, d * CONFIG.dayRealSec);

describe("Aşama 14/20: ev kataloğu ve fiyatlar", () => {
  it("10 model, örnek fiyatlar şartnameyle aynı ve artan; yüksek model standart evden pahalı", () => {
    expect(ES.HOMES.map((h) => h.price)).toEqual([250e3, 500e3, 1e6, 2.5e6, 5e6, 10e6, 20e6, 40e6, 100e6, 500e6]); expect(ES.HOMES.length).toBe(10);
    for (let i = 1; i < 10; i++) expect(ES.HOMES[i].price).toBeGreaterThan(ES.HOMES[i - 1].price);
  });
  it("konum katsayıları: standart 1.0, merkezi 1.15, manzara 1.25, sahile yürüyüş 1.35, denize sıfır 1.60", () => {
    expect(ES.LOCS.map((l) => l.m)).toEqual([1, 1.15, 1.25, 1.35, 1.6]);
    const p = (loc: string, city = 34, pool = false) => (ES.homePrice("H04", loc, pool, city) as any).price;
    expect([p("std"), p("central"), p("view"), p("walk"), p("sea")]).toEqual([2.5e6, 2.875e6, 3.125e6, 3.375e6, 4e6]);
  });
  it("denize sıfır/yürüyüş yalnız kıyı şehrinde; iç şehirde reddedilir", () => {
    expect(ES.homePrice("H04", "sea", false, 6).ok).toBe(false); expect(ES.homePrice("H04", "walk", false, 6).ok).toBe(false); expect(ES.homePrice("H04", "sea", false, 35).ok).toBe(true);
    expect(ES.COASTAL.has(6)).toBe(false); expect(ES.COASTAL.has(34)).toBe(true);
  });
  it("sahil/havuz zaten fiyatta olan modelde ikinci kez çarpma yok; sahil modeli iç şehirde alınamaz; havuz eklenti yalnız uygun modelde", () => {
    for (const m of ["H07", "H09", "H10"]) { const a = ES.homePrice(m, "std", false, 34) as any, b = ES.homePrice(m, "sea", false, 34) as any; expect(a.price).toBe(ES.HOME_MAP[m].price); expect(b.price).toBe(ES.HOME_MAP[m].price); expect(ES.homePrice(m, "std", false, 6).ok).toBe(false); }
    expect(ES.homePrice("H08", "std", true, 34).ok).toBe(false); expect(ES.homePrice("H09", "std", true, 34).ok).toBe(false); expect(ES.homePrice("H01", "std", true, 34).ok).toBe(false);
    expect((ES.homePrice("H04", "std", true, 34) as any).price).toBe(2.5e6 * 1.25); expect((ES.homePrice("H06", "std", true, 34) as any).price).toBe(11e6);
    expect(ES.homePrice("HXX", "std", false, 34).ok).toBe(false); expect(ES.homePrice("H04", "mars", false, 34).ok).toBe(false);
  });
});

describe("Aşama 14/20: ev sahipliği, yükseltme, giderler, satış", () => {
  it("çok sayıda ev; ilk ev ikamet; ikamet değişir; yabancı id reddedilir", () => {
    let s = rich(); s = ok(ES.buyHome(s, "H02", 6, "std", false)); s = ok(ES.buyHome(s, "H03", 34, "central", false)); const e = ES.est(s); expect(e.homes.length).toBe(2); expect(e.res).toBe(e.homes[0].id);
    s = ok(ES.setResidence(s, e.homes[1].id)); expect(ES.est(s).res).toBe(e.homes[1].id); expect(ES.setResidence(s, 999).ok).toBe(false);
  });
  it("yükseltme maliyeti 0.08/0.16/0.28/0.45 × fiyat, süreli; bitince seviye artar; L5'te durur; model otomatik değişmez", () => {
    let s = rich(); s = ok(ES.buyHome(s, "H02", 6, "std", false)); const id = ES.est(s).homes[0].id; const costs: number[] = [];
    for (let l = 1; l < 5; l++) { const m0 = s.money; s = ok(ES.upgradeHome(s, id)); costs.push(m0 - s.money); expect(ES.upgradeHome(s, id).ok).toBe(false); s = days(s, ES.UPG_DAYS[l - 1] + 1); expect(ES.homeOf(ES.est(s), id)!.lvl).toBe(l + 1); }
    const cm = ES.cityM(6); expect(costs).toEqual([0.08, 0.16, 0.28, 0.45].map((x) => Math.round(500000 * cm * x)));   // Aşama 8: şehir fiyat endeksi dahil expect(ES.upgradeHome(s, id).ok).toBe(false); expect(ES.homeOf(ES.est(s), id)!.model).toBe("H02");
  });
  it("yükseltme sürerken satılamaz; minimum tutma süresi; satış tahmini değerin altında ve nakde net düşer", () => {
    let s = rich(); s = ok(ES.buyHome(s, "H03", 6, "std", false)); const h = ES.est(s).homes[0]; expect(ES.sellHome(s, h.id).ok).toBe(false);
    s = days(s, 9); const m0 = s.money, id = ES.est(s).homes[0].id, v = ES.homeValue(ES.est(s).homes[0]); s = ok(ES.sellHome(s, id)); const got = s.money - m0; expect(got).toBeLessThan(v); expect(got).toBeGreaterThan(v * 0.8); expect(ES.est(s).homes.length).toBe(0);
  });
  it("al-sat döngüsü zarar yazar (satış sonrası nakit < alıştaki nakit)", () => {
    let s = rich(); const m0 = s.money; for (let i = 0; i < 3; i++) { s = ok(ES.buyHome(s, "H03", 6, "std", false)); s = days(s, 9); s = ok(ES.sellHome(s, ES.est(s).homes[0].id)); s = days(s, 2); } expect(s.money).toBeLessThan(m0 - 3 * 1e5 * 0.5);
  });
  it("aylık giderler (vergi/aidat/temizlik/bakım/sigorta/enerji) 30 günde bir nakitten düşer; yetmezse borç; borç servetten düşer ve yeni alımı engeller", () => {
    let s = rich(2e7); s = ok(ES.buyHome(s, "H04", 6, "std", false)); const br = ES.homeBreakdown(ES.est(s).homes[0]); expect(br.tax + br.dues + br.clean + br.maint + br.insure + br.energy).toBe(br.total); expect(br.total).toBeGreaterThan(0);
    s = days(s, 31); expect(ES.est(s).paid).toBeGreaterThan(0); s.money = 0; s = days(s, 62); const e = ES.est(s); expect(e.arrears).toBeGreaterThan(0); expect(W.wealth(s).lines.find((l) => l.key === "arrears")!.value).toBeLessThan(0);
    expect(ES.buyCar(s, "bnc", 1).ok).toBe(false); s.money = 1e9; s = ok(ES.payArrears(s)); expect(ES.est(s).arrears).toBe(0);
  });
  it("gider adımı idempotent: aynı günde tekrar çağrı ikinci kez ödemez", () => {
    let s = rich(); s = ok(ES.buyHome(s, "H02", 6, "std", false)); s = days(s, 31); const p = ES.est(s).paid, m = s.money; ES.estateStep(s, 0); ES.estateStep(s, 0); expect(ES.est(s).paid).toBe(p); expect(s.money).toBe(m);
  });
});

describe("Aşama 14/20: araç koleksiyonu", () => {
  it("10 kurgusal aile × 4 kademe, fiyatlar baz × (1,1.5,2.4,4); 40 model adı özgün; gerçek marka adı yok", () => {
    expect(ES.FAMS.length).toBe(10); expect(ES.FAMS.map((f) => f.base)).toEqual([100e3, 250e3, 500e3, 1e6, 2.5e6, 5e6, 10e6, 25e6, 75e6, 250e6]); expect(ES.TIER_M).toEqual([1, 1.5, 2.4, 4]);
    const names = ES.FAMS.flatMap((f) => f.models); expect(new Set(names).size).toBe(40); for (const n of names) expect(/bmw|bugatti|ferrari|mercedes|audi|tesla|porsche|toyota|ford/i.test(n)).toBe(false);
    expect(ES.carPrice("zenovar", 4)).toBe(1e9); expect(ES.carPrice("bnc", 3)).toBe(240000);
  });
  it("40 araç + 10 ev PNG dosyası gerçekten var ve boş değil (sahte sayı yok)", () => {
    let n = 0; for (const f of ES.FAMS) for (let t = 1; t <= 4; t++) { const p = `public/${ES.carImg(f.id, t)}`; expect(existsSync(p), p).toBe(true); expect(readFileSync(p).length).toBeGreaterThan(2000); n++; }
    for (const h of ES.HOMES) { const p = `public/${h.img}`; expect(existsSync(p), p).toBe(true); n++; } expect(n).toBe(50);
    const hashes = new Set(ES.FAMS.flatMap((f) => [1, 2, 3, 4].map((t) => readFileSync(`public/${ES.carImg(f.id, t)}`).toString("base64").slice(-200)))); expect(hashes.size).toBe(40);
  });
  it("garaj kapasitesi evlerden gelir (1 açık otopark + ev garajları); dolunca alınamaz; çoklu marka", () => {
    let s = rich(); s = ok(ES.buyCar(s, "bnc", 1)); expect(ES.buyCar(s, "vernol", 1).ok).toBe(false); s = ok(ES.buyHome(s, "H02", 6, "std", false)); expect(ES.garageCap(ES.est(s))).toBe(2); s = ok(ES.buyCar(s, "vernol", 2)); expect(ES.est(s).cars.map((c) => c.fam)).toEqual(["bnc", "vernol"]);
    expect(ES.buyCar(s, "yok", 1).ok).toBe(false); expect(ES.buyCar(s, "bnc", 5).ok).toBe(false);
  });
  it("değer kaybı yaşla artar, taban %35; durum düşer, servis yeniler; satış tahminin altında; bekleme/soğuma", () => {
    let s = rich(); s = ok(ES.buyCar(s, "aurelis", 2)); const c0 = ES.est(s).cars[0], v0 = ES.carValue(c0, s.day); const old = { ...c0, since: s.day - 3000 }; expect(ES.carValue(old, s.day)).toBeGreaterThanOrEqual(c0.paid * 0.35 * 0.7 - 1); expect(ES.carValue({ ...c0, since: s.day - 90 }, s.day)).toBeLessThan(v0);
    expect(ES.sellCar(s, c0.id).ok).toBe(false); s = days(s, 40); const c = ES.est(s).cars[0]; expect(c.cond).toBeLessThan(100); const k = ES.serviceCost(c); expect(k).toBeGreaterThan(0); const m0 = s.money; s = ok(ES.serviceCar(s, c.id)); expect(m0 - s.money).toBe(k); expect(ES.est(s).cars[0].cond).toBe(100);
    const v = ES.carValue(ES.est(s).cars[0], s.day), m1 = s.money; s = ok(ES.sellCar(s, c.id)); expect(s.money - m1).toBeLessThan(v);
  });
  it("sistem yeniden satış soğuma: aynı gün iki satış yok", () => {
    let s = rich(); s = ok(ES.buyHome(s, "H03", 6, "std", false)); s = ok(ES.buyCar(s, "bnc", 1)); s = ok(ES.buyCar(s, "bnc", 1)); s = days(s, 9); const [a, b] = ES.est(s).cars; s = ok(ES.sellCar(s, a.id)); expect(ES.sellCar(s, b.id).ok).toBe(false); s = days(s, 2); expect(ES.sellCar(s, b.id).ok).toBe(true);
  });
  it("kademe yükseltme: fark + %3 işçilik; eski araç kimliği atomik olarak yenisiyle değişir; sayı artmaz; çift tahsilat yok", () => {
    let s = rich(); s = ok(ES.buyCar(s, "bnc", 1)); s = days(s, 5); const old = ES.est(s).cars[0], v = ES.carValue(old, s.day), np = ES.carPrice("bnc", 2), m0 = s.money; s = ok(ES.upgradeCar(s, old.id));
    expect(m0 - s.money).toBe(Math.round(Math.max(0, np - v) + np * 0.03)); const cars = ES.est(s).cars; expect(cars.length).toBe(1); expect(cars[0].id).not.toBe(old.id); expect(cars[0].tier).toBe(2); expect(ES.upgradeCar(s, old.id).ok).toBe(false);
    for (let i = 0; i < 2; i++) s = ok(ES.upgradeCar(s, ES.est(s).cars[0].id)); expect(ES.upgradeCar(s, ES.est(s).cars[0].id).ok).toBe(false);
  });
  it("üst kademe ve premium araç gideri ölçeklenir", () => {
    const c = (fam: string, tier: number) => ES.carUpkeep({ id: 1, fam, tier, since: 0, paid: ES.carPrice(fam, tier), cond: 100 }, 0).total; expect(c("bnc", 4)).toBeGreaterThan(c("bnc", 1)); expect(c("zenovar", 4)).toBeGreaterThan(c("marvex", 4));
  });
});

describe("Aşama 14/20: kredi/servet/prestij/profil", () => {
  it("kredi borcu varken kredi parası ev/araç alımında kullanılamaz; yalnız nakit − borç harcanabilir", () => {
    const s = rich(2e6); s.bank = { ...(s.bank as any), loans: [{ id: 1, type: "std", principal: 1.5e6, total: 1.8e6, n: 12, paidN: 0, inst: 1.5e5, left: 1.8e6, nextDue: 30, takenDay: 0, overdue: 0, lateFee: 0, lateMonths: 0, restr: 0, deferred: false, feeHalved: false, rate: 0.2 }], deposits: [] } as any;
    expect(ES.spendable(s)).toBeLessThan(6e5); expect(ES.buyHome(s, "H03", 6, "std", false).ok).toBe(false); expect(ES.buyCar(s, "arvena", 2).ok).toBe(false); expect(ES.buyCar(s, "bnc", 1).ok).toBe(true);
  });
  it("kilitli proje fonu/kefil emaneti ev-araç alımında kullanılamaz", () => { const s = rich(1e6); s.pf = 1e6; expect(ES.buyCar(s, "bnc", 1).ok).toBe(false); });
  it("net servet: ev/araç tahmini satış değeriyle bir kez sayılır (çift sayım yok); alış anında servet artmaz", () => {
    let s = rich(); const w0 = W.wealth(s).net; s = ok(ES.buyHome(s, "H05", 6, "std", false)); s = ok(ES.buyCar(s, "drakoni", 2)); const w = W.wealth(s); expect(w.net).toBeLessThan(w0); const e = ES.est(s);
    expect(w.lines.find((l) => l.key === "homes2")!.value).toBe(ES.homeResale(e.homes[0])); expect(w.lines.find((l) => l.key === "cars2")!.value).toBe(ES.carResale(e.cars[0], s.day)); expect(w.lines.find((l) => l.key === "homes")!.value).toBe(0);
  });
  it("profil varlıkları: yeni ev/araç görsel yoluyla listelenir; tekrarlı aynı kademe prestiji şişirmez; altın etkilemez", () => {
    let s = rich(); s = ok(ES.buyHome(s, "H03", 6, "std", false)); s = ok(ES.buyHome(s, "H03", 34, "std", false)); s = ok(ES.buyCar(s, "bnc", 1)); const a = W.assets(s); expect(a.homes.length).toBe(2); expect(a.homes[0].img).toBe("assets/houses/h03.png"); expect(a.vehicles[0].img).toBe("assets/cars/bnc_1.png");
    const p1 = W.prestigeScore(s).total; s.diamonds = 1e9; expect(W.prestigeScore(s).total).toBe(p1); const t = ok(ES.buyHome(s, "H03", 35, "std", false)); expect(W.prestigeScore(t).total).toBe(p1);
  });
  it("eski kayıt (est yok) sorunsuz; hediye/aktarım komutu yok", () => { const s = rich(); expect(() => { days(s, 40); W.wealth(s); ES.monthlyCost(s); }).not.toThrow(); expect(Object.keys(ES).filter((k) => /gift|hediye|transfer/i.test(k))).toEqual([]); });
});
