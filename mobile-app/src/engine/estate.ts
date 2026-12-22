/**
 * 20 aşama / Aşama 14: kişisel evler (H01–H10), araç koleksiyonu (10 kurgusal aile × 4 kademe), aylık giderler, değer kaybı, yükseltme, satış.
 * Kişiseldir (işletme mekânı değildir). Yalnız oyun içi sanal varlıktır; gerçek para/altın puan avantajı yok. Kredi paraları buraya harcanamaz. Hediye/aktarım yok.
 * Fiyatlar örnek başlangıç TL'dir; görseller oyun içi şablondur, gerçek dünyadaki bir modeli/markayı temsil etmez.
 */
import type { GameState } from "./types";
import { debtOf } from "./bank";

type R = { ok: true; s: GameState; msg?: string } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const money = (n: number) => Math.round(n * 100) / 100;
export const MONTH = 30;
export const freeCash = (s: GameState) => Math.max(0, s.money - Math.min(s.money, (s.pf ?? 0) + (s.gesc ?? 0)));
/** Kredi parasıyla alım kapalı: harcanabilir tutar = serbest nakit − mevcut banka borcu (borç varken kredi nakdi bu kalemlere gidemez). */
export const spendable = (s: GameState) => Math.max(0, freeCash(s) - debtOf(s));

import { CITY_MAP } from "./cities";
// ---------- evler ----------
export interface HomeModel { id: string; name: string; price: number; garage: number; beds: number; sea: boolean; pool: boolean; tags: string[]; upkeep: number; img: string }
const H = (id: string, name: string, price: number, garage: number, beds: number, sea: boolean, pool: boolean, tags: string[]): HomeModel => ({ id, name, price, garage, beds, sea, pool, tags, upkeep: 0.0035 + 0.0003 * Number(id.slice(1)), img: `assets/houses/h${id.slice(1)}.png` });
export const HOMES: HomeModel[] = [
  H("H01", "Stüdyo apartman", 250_000, 0, 1, false, false, []), H("H02", "2+1 apartman", 500_000, 1, 2, false, false, []), H("H03", "Lüks rezidans", 1_000_000, 2, 3, false, false, ["lüks"]),
  H("H04", "Bahçeli müstakil", 2_500_000, 3, 4, false, false, ["bahçe"]), H("H05", "Modern dubleks", 5_000_000, 4, 4, false, false, ["dubleks"]), H("H06", "Lüks penthouse", 10_000_000, 4, 5, false, false, ["teras", "manzara"]),
  H("H07", "Sahil yazlığı", 20_000_000, 5, 5, true, false, ["sahil"]), H("H08", "Havuzlu villa", 40_000_000, 8, 6, false, true, ["havuz"]),
  H("H09", "Denize sıfır malikâne", 100_000_000, 12, 8, true, true, ["deniz", "sahil", "havuz"]), H("H10", "Üst lüks sahil estate", 500_000_000, 20, 12, true, true, ["deniz", "sahil", "havuz", "özel plaj"]),
];
export const HOME_MAP: Record<string, HomeModel> = Object.fromEntries(HOMES.map((h) => [h.id, h]));
/** Konum katsayıları (oyun örnekleri). Denize sıfır/yürüyüş yalnız kıyı şehirlerinde; H07/H09/H10 fiyatı sahili zaten içerir → ikinci kez çarpılmaz. */
export const LOCS = [{ id: "std", name: "Standart", m: 1 }, { id: "central", name: "Merkezi", m: 1.15 }, { id: "view", name: "Manzaralı", m: 1.25 }, { id: "walk", name: "Sahile yürüme mesafesi", m: 1.35 }, { id: "sea", name: "Denize sıfır", m: 1.6 }] as const;
export const COASTAL = new Set([1, 7, 8, 9, 10, 17, 28, 31, 33, 34, 35, 37, 39, 41, 48, 52, 53, 54, 55, 57, 59, 61, 67, 74, 77, 81]);
/** Havuz eklentisi yalnız havuzu fiyata dahil olmayan modellerde: H04 +25%, H05 +20%, H06 +10% (teras havuzu). */
export const POOL_ADD: Record<string, number> = { H04: 0.25, H05: 0.2, H06: 0.1 };
/** Şehir fiyat endeksi (oyun içi simülasyon): liste fiyatları en büyük şehir (İstanbul=1,00) içindir; küçük şehirlerde ev ucuzlar (0,75–1,00). Ülke: oyun şu an yalnız Türkiye'dir, ülke çarpanı 1. */
export const COUNTRY_M: Record<string, number> = { TR: 1 };
export const cityM = (city: number) => { const sz = CITY_MAP[city]?.size; return sz === undefined ? 1 : Math.round((0.75 + 0.25 * sz) * 1000) / 1000; };
export function homePrice(model: string, loc: string, pool: boolean, city: number): { ok: true; price: number; locM: number; poolM: number; cityM: number } | { ok: false; error: string } {
  const m = HOME_MAP[model], l = LOCS.find((x) => x.id === loc); if (!m) return fail("Model bulunamadı"); if (!l) return fail("Geçersiz konum");
  const included = m.sea; let locM = l.m;
  if ((loc === "walk" || loc === "sea") && !COASTAL.has(city)) return fail("Bu şehir kıyıda değil: sahil/deniz konumu seçilemez");
  if (included) { if (loc !== "std" && loc !== "central" && loc !== "view" && loc !== "walk" && loc !== "sea") return fail("Geçersiz konum"); locM = 1; if (!COASTAL.has(city)) return fail(`${m.name} yalnız kıyı şehirlerinde bulunur`); }
  let poolM = 1; if (pool) { if (m.pool) return fail("Bu modelde havuz zaten dahil"); const a = POOL_ADD[model]; if (!a) return fail("Bu modele havuz eklenemez"); poolM = 1 + a; }
  const cm = cityM(city) * COUNTRY_M.TR; return { ok: true, price: Math.round(m.price * locM * poolM * cm), locM, poolM, cityM: cm };
}
export interface Home { id: number; model: string; city: number; loc: string; pool: boolean; lvl: number; since: number; paid: number; invest: number; up?: { to: number; until: number }; arrears?: number; yp?: number }
export const UPG = [0.08, 0.16, 0.28, 0.45], UPG_DAYS = [3, 7, 14, 30], LVL_NAMES = ["Temel", "İç dekor", "Peyzaj + güvenlik", "Akıllı ev", "Terasa/garaj ve premium"], UPG_VALUE = 0.6, UPG_UPKEEP = 0.1;
export interface Gar { lvl: number; packs: number; up?: { lvl?: number; pack?: boolean; until: number } }
export interface EState { homes: Home[]; cars: Car[]; seq: number; res?: number; lastSale?: number; day?: number; arrears: number; paid: number; gar?: Gar; favCar?: number; favHome?: number; owed?: Owed[]; log?: LogRow[]; lseq?: number; ym?: number }
/** Gider borcu kaydı (FIFO ödenir). */
export interface Owed { a: number; d: number; what: string }
/** Ödeme geçmişi: her tahsilat/borç satırı kalıcıdır (sınırlı: son 400). st: ödendi | borç. */
export interface LogRow { n: number; d: number; k: "home" | "car" | "garage"; ref: number; what: string; a: number; st: "ödendi" | "borç"; per: "aylık" | "yıllık"; c?: string; b?: number; af?: number }
export const est = (s: GameState): EState => ((s as any).est as EState) ?? { homes: [], cars: [], seq: 0, arrears: 0, paid: 0 };
const mut = (n: GameState): EState => ((n as any).est = (n as any).est ?? { homes: [], cars: [], seq: 0, arrears: 0, paid: 0 });
export const homeOf = (e: EState, id: number) => e.homes.find((h) => h.id === id);
export const upgCost = (h: Home) => h.lvl >= 5 ? 0 : Math.round(h.paid * UPG[h.lvl - 1]);
/** Ev değeri (tahmini): ödenen fiyat × yıllık değer kaybı yok (gayrimenkul) + yükseltme harcamalarının %60'ı. */
export const homeValue = (h: Home) => Math.round(h.paid + h.invest * UPG_VALUE);
export const homeUpkeep = (h: Home) => Math.round(homeValue(h) * HOME_MAP[h.model].upkeep * (1 + UPG_UPKEEP * (h.lvl - 1)));
export const homeBreakdown = (h: Home) => { const u = homeUpkeep(h); return { tax: Math.round(u * 0.22), dues: Math.round(u * 0.18), clean: Math.round(u * 0.12), maint: Math.round(u * 0.22), insure: Math.round(u * 0.14), energy: u - Math.round(u * 0.22) - Math.round(u * 0.18) - Math.round(u * 0.12) - Math.round(u * 0.22) - Math.round(u * 0.14), total: u }; };
export const SELL_FEE = 0.03, SELL_HAIRCUT = 0.1, MIN_HOLD = 7, SALE_COOLDOWN = 1;
/** Satış için kalan bekleme (oyun günü): elde tutma süresi ve satışlar arası bekleme; 0 → satılabilir. Önizleme ve sunucu aynı kuralı kullanır. */
export function saleWait(s: GameState, x: Home | Car): { days: number; why: string } { const e = est(s), hold = Math.max(0, MIN_HOLD - (s.day - x.since)), cd = e.lastSale !== undefined ? Math.max(0, SALE_COOLDOWN - (s.day - e.lastSale)) : 0, up = (x as Home).up ? 1 : 0; const d = Math.max(hold, cd); return { days: Math.ceil(d * 10) / 10, why: hold >= cd && hold > 0 ? `en az ${MIN_HOLD} gün elde tutulmalı` : cd > 0 ? "satışlar arası bekleme" : up ? "yükseltme sürerken satılamaz" : "" }; }
export const homeResale = (h: Home) => Math.round(homeValue(h) * (1 - SELL_HAIRCUT));

// ---------- araçlar ----------
export interface Fam { id: string; name: string; kind: string; base: number; models: [string, string, string, string]; tags: string[] }
export const FAMS: Fam[] = [
  { id: "bnc", name: "BNC", kind: "Sedan", base: 100_000, models: ["BNC S1", "BNC S2", "BNC S3", "BNC S4"], tags: ["sedan"] },
  { id: "vernol", name: "VERNOL", kind: "SUV", base: 250_000, models: ["VERNOL X1", "VERNOL X2", "VERNOL X3", "VERNOL X4"], tags: ["suv"] },
  { id: "arvena", name: "ARVENA", kind: "Coupe/Sport", base: 500_000, models: ["ARVENA C1", "ARVENA C2", "ARVENA C3", "ARVENA C4"], tags: ["spor"] },
  { id: "korvax", name: "KORVAX", kind: "4x4", base: 1_000_000, models: ["KORVAX T1", "KORVAX T2", "KORVAX T3", "KORVAX T4"], tags: ["4x4", "arazi"] },
  { id: "noveliq", name: "NOVELIQ", kind: "Elektrikli", base: 2_500_000, models: ["NOVELIQ E1", "NOVELIQ E2", "NOVELIQ E3", "NOVELIQ E4"], tags: ["elektrikli"] },
  { id: "aurelis", name: "AURELIS", kind: "Lüks sedan/limuzin", base: 5_000_000, models: ["AURELIS L1", "AURELIS L2", "AURELIS L3", "AURELIS L4"], tags: ["lüks"] },
  { id: "drakoni", name: "DRAKONI", kind: "Roadster/süper", base: 10_000_000, models: ["DRAKONI R1", "DRAKONI R2", "DRAKONI R3", "DRAKONI R4"], tags: ["roadster", "süper"] },
  { id: "marvex", name: "MARVEX", kind: "Muscle GT", base: 25_000_000, models: ["MARVEX G1", "MARVEX G2", "MARVEX G3", "MARVEX G4"], tags: ["muscle", "gt"] },
  { id: "solvanti", name: "SOLVANTI", kind: "Klasik GT", base: 75_000_000, models: ["SOLVANTI K1", "SOLVANTI K2", "SOLVANTI K3", "SOLVANTI K4"], tags: ["klasik", "gt"] },
  { id: "zenovar", name: "ZENOVAR", kind: "Hypercar", base: 250_000_000, models: ["ZENOVAR H1", "ZENOVAR H2", "ZENOVAR H3", "ZENOVAR H4"], tags: ["hypercar"] },
];
export const FAM_MAP: Record<string, Fam> = Object.fromEntries(FAMS.map((f) => [f.id, f]));
export const TIER_M = [1, 1.5, 2.4, 4], TIER_NAMES = ["Temel", "Plus", "Pro", "Amiral gemisi"];
export const carPrice = (fam: string, tier: number) => Math.round(FAM_MAP[fam].base * TIER_M[tier - 1]);
export const carImg = (fam: string, tier: number) => `assets/cars/${fam}_${tier}.png`;
export interface Car { id: number; fam: string; tier: number; since: number; paid: number; cond: number; home?: number; yp?: number }
/** Bağımsız garaj/otopark (Aşama 1/10): ev satın almadan genişletilir; evlerden gelen kapasiteye EKLENİR. Üst sınır yok: 6. seviyeden sonra sınırsız ek paket. */
export interface GarLvl { lvl: number; name: string; cap: number; price: number; days: number }
export const GARAGES: GarLvl[] = [
  { lvl: 1, name: "Başlangıç garajı", cap: 1, price: 0, days: 0 }, { lvl: 2, name: "Geniş garaj", cap: 4, price: 250_000, days: 2 }, { lvl: 3, name: "Özel otopark", cap: 10, price: 1_000_000, days: 5 },
  { lvl: 4, name: "Katlı otopark", cap: 25, price: 5_000_000, days: 10 }, { lvl: 5, name: "Koleksiyon merkezi", cap: 50, price: 25_000_000, days: 20 }, { lvl: 6, name: "Araç kompleksi", cap: 100, price: 100_000_000, days: 40 },
];
/** 100 araçtan sonra ek kapasite paketi: +25 araç; fiyat her pakette %5 artar (sınır yok). */
export const PACK = { cap: 25, base: 35_000_000, growth: 1.05, days: 10 };
export const garOf = (e: EState): Gar => e.gar ?? { lvl: 1, packs: 0 };
export const packPrice = (packs: number) => Math.round(PACK.base * Math.pow(PACK.growth, packs));
/** Evin garaj kapasitesi: model + yükseltme (her 2 seviyede +1: seviye 3 → +1, seviye 5 → +2). */
export const homeGarage = (h: Home) => HOME_MAP[h.model].garage + Math.floor((h.lvl - 1) / 2);
export const garageBase = (e: EState) => { const g = garOf(e); return GARAGES[g.lvl - 1].cap + g.packs * PACK.cap; };
export const garageCap = (e: EState) => garageBase(e) + e.homes.reduce((a, h) => a + homeGarage(h), 0);
export const garageBreakdown = (e: EState) => ({ garage: GARAGES[garOf(e).lvl - 1].cap, packs: garOf(e).packs * PACK.cap, homes: e.homes.reduce((a, h) => a + homeGarage(h), 0), total: garageCap(e), used: e.cars.length });
/** Bir sonraki adım: seviye (1→6) veya ek paket. Yükseltme sürerken yenisi başlatılamaz. */
export function nextGarage(e: EState): { kind: "level" | "pack"; to: number; cap: number; add: number; price: number; days: number; name: string; building?: boolean } {
  const g = garOf(e), building = !!g.up; if (g.lvl < GARAGES.length) { const n = GARAGES[g.lvl]; return { kind: "level", to: n.lvl, cap: n.cap + g.packs * PACK.cap, add: n.cap - GARAGES[g.lvl - 1].cap, price: n.price, days: n.days, name: n.name, building }; }
  return { kind: "pack", to: g.packs + 1, cap: garageBase(e) + PACK.cap, add: PACK.cap, price: packPrice(g.packs), days: PACK.days, name: `Ek kapasite paketi #${g.packs + 1}`, building };
}
/** Garaj aylık işletme gideri (elektrik %30, güvenlik %30, bakım %25, işletme %15). Seviye fiyatının/ek paket fiyatlarının %0,4'ü; kullanılan araç sayısı arttıkça yüzde 0–25 ek (doluluk). */
export function garageUpkeep(e: EState) {
  const g = garOf(e); let base = GARAGES[g.lvl - 1].price; for (let i = 0; i < g.packs; i++) base += packPrice(i); const occ = Math.min(1, e.cars.length / Math.max(1, garageCap(e))), tot = Math.round(base * 0.004 * (1 + 0.25 * occ));
  const el = Math.round(tot * 0.3), sec = Math.round(tot * 0.3), mt = Math.round(tot * 0.25); return { elektrik: el, guvenlik: sec, bakim: mt, isletme: tot - el - sec - mt, total: tot };
}
export const DEP_MONTHLY = 0.012, DEP_FLOOR = 0.35, COND_LOSS = 1.5;
/** Tahmini değer: yaşa bağlı azalan değer kaybı (aylık %1.2'den, taban %35) × durum çarpanı (0.7–1.0). Servis durumu yeniler. */
export function carValue(c: Car, day: number): number { const months = Math.max(0, (day - c.since) / MONTH), age = Math.max(DEP_FLOOR, Math.pow(1 - DEP_MONTHLY, months)); return Math.round(c.paid * age * (0.7 + 0.3 * c.cond / 100)); }
export const carResale = (c: Car, day: number) => Math.round(carValue(c, day) * (1 - SELL_HAIRCUT));
export const FAM_UPKEEP_SCALE = (fam: string) => 1 + 0.06 * FAMS.findIndex((f) => f.id === fam);
export const carUpkeep = (c: Car, day: number) => { const v = carValue(c, day), k = FAM_UPKEEP_SCALE(c.fam); const maint = Math.round(v * 0.004 * k), insure = Math.round(v * 0.0025 * k), tax = Math.round(c.paid * 0.001), garage = Math.round(c.paid * 0.0005 * k); return { maint, insure, tax, garage, total: maint + insure + tax + garage }; };
export const serviceCost = (c: Car) => Math.round(c.paid * 0.005 * (100 - c.cond) / 10);

// ---------- komutlar ----------
export function buyHome(s: GameState, model: string, city: number, loc: string, pool: boolean): R {
  const p = homePrice(model, loc, pool, city); if (!p.ok) return fail(p.error); if (e0(s).arrears > 0) return fail("Önce ev/araç giderleri borcunu öde"); if (p.price > spendable(s)) return fail(spendable(s) < p.price && freeCash(s) >= p.price ? "Kredi borcun var: kredi parası ev/araç alımında kullanılamaz" : "Yetersiz serbest nakit");
  const n = structuredClone(s), e = mut(n); e.seq += 1; e.homes.push({ id: e.seq, model, city, loc, pool, lvl: 1, since: n.day, paid: p.price, invest: 0, yp: n.day }); if (e.res === undefined) e.res = e.seq;
  n.money = money(n.money - p.price); return { ok: true, s: n, msg: `${HOME_MAP[model].name} satın alındı` };
}
const e0 = (s: GameState) => est(s);
export function setResidence(s: GameState, id: number): R { if (!homeOf(est(s), id)) return fail("Ev bulunamadı"); const n = structuredClone(s); mut(n).res = id; return { ok: true, s: n, msg: "İkamet edilen ev değişti" }; }
export function upgradeHome(s: GameState, id: number): R {
  const h0 = homeOf(est(s), id); if (!h0) return fail("Ev bulunamadı"); if (h0.up) return fail("Yükseltme sürüyor"); if (h0.lvl >= 5) return fail("En üst seviye"); if (e0(s).arrears > 0) return fail("Önce giderleri öde");
  const c = upgCost(h0); if (c > spendable(s)) return fail("Yetersiz serbest nakit (kredi parası kullanılamaz)"); const n = structuredClone(s), h = homeOf(mut(n), id)!; n.money = money(n.money - c); h.invest += c; h.up = { to: h.lvl + 1, until: n.day + UPG_DAYS[h.lvl - 1] };
  return { ok: true, s: n, msg: `${LVL_NAMES[h.lvl]} yükseltmesi başladı (${UPG_DAYS[h0.lvl - 1]} gün)` };
}
export function sellHome(s: GameState, id: number): R {
  const e = est(s), h0 = homeOf(e, id); if (!h0) return fail("Ev bulunamadı"); if (h0.up) return fail("Yükseltme sürerken satılamaz"); if (s.day - h0.since < MIN_HOLD) return fail(`En az ${MIN_HOLD} gün elde tutulmalı`);
  if (e.lastSale !== undefined && s.day - e.lastSale < SALE_COOLDOWN) return fail("Satış bekleme süresi dolmadı"); const need = e.cars.length > garageCap({ ...e, homes: e.homes.filter((h) => h.id !== id) }) ? true : false; if (need) return fail("Satınca garaj kapasitesi araçlara yetmez: önce araç sat");
  const n = structuredClone(s), en = mut(n), net = saleNet(h0, "home", s.day).net; en.homes = en.homes.filter((h) => h.id !== id); if (en.res === id) en.res = en.homes[0]?.id; if (en.favHome === id) delete en.favHome; en.lastSale = n.day; n.money = money(n.money + net);
  return { ok: true, s: n, msg: `Ev satıldı: ${net.toLocaleString("tr-TR")} TL (tahmini değerin altında, harç dahil)` };
}
/** Garaj genişletme: bir sonraki seviye/paket. Ev gerekmez. Borç varken yapılamaz; kredi/teminat fonları kullanılamaz; yükseltme süresi boyunca kapasite eski kalır. */
export function upgradeGarage(s: GameState): R {
  const e = est(s), nx = nextGarage(e); if (nx.building) return fail("Garaj yükseltmesi sürüyor"); if (e.arrears > 0) return fail("Önce ev/araç/garaj giderleri borcunu öde"); if (nx.price > spendable(s)) return fail(freeCash(s) >= nx.price ? "Kredi borcun var: kredi parası kullanılamaz" : "Yetersiz serbest nakit");
  const n = structuredClone(s), en = mut(n), g = (en.gar = en.gar ?? { lvl: 1, packs: 0 }); n.money = money(n.money - nx.price); if (nx.days <= 0) { g.lvl = nx.to; } else g.up = nx.kind === "level" ? { lvl: nx.to, until: n.day + nx.days } : { pack: true, until: n.day + nx.days };
  return { ok: true, s: n, msg: `${nx.name} satın alındı${nx.days > 0 ? ` (${nx.days} oyun günü sonra hazır)` : ""}` };
}
export function buyCar(s: GameState, fam: string, tier: number): R {
  const f = FAM_MAP[fam]; if (!f || !(tier >= 1 && tier <= 4)) return fail("Model bulunamadı"); const e = est(s); if (e.arrears > 0) return fail("Önce ev/araç giderleri borcunu öde"); if (e.cars.length >= garageCap(e)) return fail(`Garaj dolu (${garageCap(e)} araç): garajı genişlet`);
  const p = carPrice(fam, tier); if (p > spendable(s)) return fail(freeCash(s) >= p ? "Kredi borcun var: kredi parası ev/araç alımında kullanılamaz" : "Yetersiz serbest nakit");
  const n = structuredClone(s), en = mut(n); en.seq += 1; en.cars.push({ id: en.seq, fam, tier, since: n.day, paid: p, cond: 100, yp: n.day }); n.money = money(n.money - p); return { ok: true, s: n, msg: `${f.models[tier - 1]} garaja girdi` };
}
export const BULK_MAX = 100;
/** Toplu alım (aynı model, N adet). Hepsi ya da hiçbiri: garaj yeri, serbest nakit ve borç kontrolü toplam üzerinden yapılır; her araç ayrı kimlik/alım tarihi/durum kaydı alır. Tekrar alım prestij/sıralama puanı vermez (prestij benzersiz modele göre sayılır). */
export function buyCars(s: GameState, fam: string, tier: number, qty: number): R {
  const f = FAM_MAP[fam]; if (!f || !(tier >= 1 && tier <= 4)) return fail("Model bulunamadı"); if (!Number.isInteger(qty) || qty < 1 || qty > BULK_MAX) return fail(`Adet 1–${BULK_MAX} arasında olmalı`);
  const e = est(s); if (e.arrears > 0) return fail("Önce ev/araç/garaj giderleri borcunu öde"); const free = garageCap(e) - e.cars.length;
  if (qty > free) return fail(free <= 0 ? `Garaj dolu (${garageCap(e)} araç): garajı genişlet` : `Garajda ${free} boş yer var, ${qty} araç sığmaz: garajı genişlet veya adedi azalt`);
  const p = carPrice(fam, tier), total = money(p * qty); if (total > spendable(s)) return fail(freeCash(s) >= total ? "Kredi borcun var: kredi parası ev/araç alımında kullanılamaz" : "Yetersiz serbest nakit");
  const n = structuredClone(s), en = mut(n); for (let i = 0; i < qty; i++) { en.seq += 1; en.cars.push({ id: en.seq, fam, tier, since: n.day, paid: p, cond: 100, yp: n.day }); } n.money = money(n.money - total);
  return { ok: true, s: n, msg: `${qty} × ${f.models[tier - 1]} garaja girdi (${total.toLocaleString("tr-TR")} TL)` };
}
/** Profil vitrininde gösterilecek favori araç (id=0 → kaldır). Yalnız kendi aracın olabilir. */
export function setFavCar(s: GameState, id: number): R {
  const e = est(s); if (id !== 0 && !e.cars.some((c) => c.id === id)) return fail("Araç bulunamadı"); const n = structuredClone(s), en = mut(n); if (id === 0) delete en.favCar; else en.favCar = id; return { ok: true, s: n, msg: id ? "Favori araç seçildi" : "Favori kaldırıldı" };
}
/** Vitrin evi (id=0 → kaldır; ikamet evi varsayılan vitrin olur). */
export function setFavHome(s: GameState, id: number): R {
  const e = est(s); if (id !== 0 && !e.homes.some((h) => h.id === id)) return fail("Ev bulunamadı"); const n = structuredClone(s), en = mut(n); if (id === 0) delete en.favHome; else en.favHome = id; return { ok: true, s: n, msg: id ? "Vitrin evi seçildi" : "Vitrin evi kaldırıldı" };
}
export interface CarFilter { fam?: string; tier?: number; minPrice?: number; maxPrice?: number; minCond?: number; maxCond?: number; fav?: boolean; sort?: "value" | "cond" | "since" | "name" }
export interface CarGroup { key: string; fam: string; tier: number; n: number; ids: number[]; totalValue: number; avgCond: number; minCond: number }
/** Filtre + sıralama (değer = tahmini piyasa değeri). */
export function filterCars(e: EState, day: number, f: CarFilter = {}): Car[] {
  const r = e.cars.filter((c) => (!f.fam || c.fam === f.fam) && (!f.tier || c.tier === f.tier) && (f.minPrice === undefined || carValue(c, day) >= f.minPrice) && (f.maxPrice === undefined || carValue(c, day) <= f.maxPrice) && (f.minCond === undefined || c.cond >= f.minCond) && (f.maxCond === undefined || c.cond <= f.maxCond) && (!f.fav || c.id === e.favCar));
  const k = f.sort ?? "value"; return r.sort((a, b) => (k === "value" ? carValue(b, day) - carValue(a, day) : k === "cond" ? a.cond - b.cond : k === "since" ? a.since - b.since : FAM_MAP[a.fam].name.localeCompare(FAM_MAP[b.fam].name, "tr") || a.tier - b.tier) || a.id - b.id);
}
/** Aynı marka-model-kademe gruplaması (20 adet BNC S4 tek satırda, ayrıntıda tek tek). */
export function groupCars(cars: Car[], day: number): CarGroup[] {
  const m = new Map<string, CarGroup>(); for (const c of cars) { const k = `${c.fam}${c.tier}`, g = m.get(k) ?? { key: k, fam: c.fam, tier: c.tier, n: 0, ids: [], totalValue: 0, avgCond: 0, minCond: 100 }; g.n++; g.ids.push(c.id); g.totalValue += carValue(c, day); g.avgCond += c.cond; g.minCond = Math.min(g.minCond, c.cond); m.set(k, g); }
  return [...m.values()].map((g) => ({ ...g, avgCond: Math.round(g.avgCond / g.n), totalValue: Math.round(g.totalValue) })).sort((a, b) => b.totalValue - a.totalValue);
}
export function serviceCar(s: GameState, id: number): R { const c = est(s).cars.find((x) => x.id === id); if (!c) return fail("Araç bulunamadı"); const k = serviceCost(c); if (k <= 0) return fail("Bakım gerekmiyor"); if (k > freeCash(s)) return fail("Yetersiz serbest nakit"); const n = structuredClone(s); mut(n).cars.find((x) => x.id === id)!.cond = 100; n.money = money(n.money - k); return { ok: true, s: n, msg: "Servis yapıldı" }; }
/** Aynı ailede kademe yükseltme: maliyet = yeni fiyat − eski aracın tahmini değeri + %3 işçilik. Eski araç kimliği atomik olarak yenisiyle değişir (çift tahsilat/çoğalma yok). */
export function upgradeCar(s: GameState, id: number): R {
  const e = est(s), c = e.cars.find((x) => x.id === id); if (!c) return fail("Araç bulunamadı"); if (c.tier >= 4) return fail("En üst kademe"); if (e.arrears > 0) return fail("Önce giderleri öde");
  const np = carPrice(c.fam, c.tier + 1), cost = Math.round(Math.max(0, np - carValue(c, s.day)) + np * 0.03); if (cost > spendable(s)) return fail("Yetersiz serbest nakit (kredi parası kullanılamaz)");
  const n = structuredClone(s), en = mut(n); en.seq += 1; en.cars = en.cars.filter((x) => x.id !== id); en.cars.push({ id: en.seq, fam: c.fam, tier: c.tier + 1, since: n.day, paid: np, cond: 100, yp: c.yp ?? c.since }); if (en.favCar === id) en.favCar = en.seq; n.money = money(n.money - cost);
  return { ok: true, s: n, msg: `${FAM_MAP[c.fam].models[c.tier]} modeline geçildi (${cost.toLocaleString("tr-TR")} TL)` };
}
export function sellCar(s: GameState, id: number): R {
  const e = est(s), c = e.cars.find((x) => x.id === id); if (!c) return fail("Araç bulunamadı"); if (s.day - c.since < MIN_HOLD) return fail(`En az ${MIN_HOLD} gün elde tutulmalı`); if (e.lastSale !== undefined && s.day - e.lastSale < SALE_COOLDOWN) return fail("Satış bekleme süresi dolmadı");
  const n = structuredClone(s), en = mut(n), net = saleNet(c, "car", n.day).net; en.cars = en.cars.filter((x) => x.id !== id); if (en.favCar === id) delete en.favCar; en.lastSale = n.day; n.money = money(n.money + net);
  return { ok: true, s: n, msg: `Araç satıldı: ${net.toLocaleString("tr-TR")} TL` };
}
export const payArrears = (s: GameState): R => {
  const e = est(s); if (e.arrears <= 0) return fail("Borç yok"); const p = Math.min(e.arrears, freeCash(s)); if (p <= 0) return fail("Yetersiz serbest nakit (kredi/teminat parası kullanılamaz)");
  const n = structuredClone(s), en = mut(n); en.arrears = money(e.arrears - p); n.money = money(n.money - p); let left = p; const ow = en.owed ?? [];
  while (left > 0.004 && ow.length) { const o = ow[0]; const k = Math.min(o.a, left); o.a = money(o.a - k); left = money(left - k); if (o.a <= 0.004) ow.shift(); } if (en.arrears <= 0.004) { en.arrears = 0; en.owed = []; } else en.owed = ow; en.paid = money(en.paid + p);
  logRow(en, { d: Math.floor(n.day), k: "home", ref: 0, what: "Gider borcu ödemesi", a: money(p), st: "ödendi", per: "aylık", c: "debt_pay", b: money(s.money), af: money(n.money) });
  return { ok: true, s: n, msg: `${p.toLocaleString("tr-TR")} TL ödendi` };
};


// ---------- Aşama 5/10: aylık / yıllık zorunlu giderler ----------
export const YEAR = 360, INFLATION = 0.03, LOG_MAX = 400;
/** Gider enflasyonu: her tam oyun yılında %3 (aylık ve yıllık kalemlerin hepsine uygulanır). */
export const inflation = (day: number) => Math.pow(1 + INFLATION, Math.floor(Math.max(0, day) / YEAR));
export interface CostLine { k: string; label: string; a: number }
export interface Costs { monthly: CostLine[]; yearly: CostLine[]; m: number; y: number; annual: number }
const line = (k: string, label: string, a: number): CostLine => ({ k, label, a: Math.round(a) });
const pack = (monthly: CostLine[], yearly: CostLine[]): Costs => { const m = monthly.reduce((a, x) => a + x.a, 0), y = yearly.reduce((a, x) => a + x.a, 0); return { monthly, yearly, m, y, annual: m * 12 + y }; };
/** Ev: yıllık = emlak vergisi + konut sigortası; aylık = aidat, temizlik, elektrik/su/doğalgaz, bakım, güvenlik, havuz/bahçe. Değer, seviye, model (büyüklük/konum) ve enflasyonla artar; lüks pahalıdır. Eski toplam (aylık eşdeğer) korunur: ay×12 = yıl. */
export function homeCosts(h: Home, day: number): Costs {
  const u = homeUpkeep(h) * inflation(day), mt = u * 0.22;
  return pack([line("dues", "Aidat", u * 0.18), line("clean", "Temizlik", u * 0.12), line("energy", "Elektrik / su / doğalgaz", u * 0.12), line("maint", "Bakım", mt * 0.6), line("sec", "Güvenlik", mt * 0.25), line("garden", h.pool ? "Havuz bakımı" : "Bahçe / ortak alan", mt * 0.15)],
    [line("tax", "Emlak vergisi", u * 0.22 * 12), line("insure", "Konut sigortası", u * 0.14 * 12)]);
}
/** Araç: yıllık = trafik sigortası + kasko + taşıt vergisi; aylık = bakım + garaj/otopark payı. */
export function carCosts(c: Car, day: number): Costs {
  const b = carUpkeep(c, day), f = inflation(day);
  return pack([line("maint", "Bakım", b.maint * f), line("garage", "Garaj / otopark payı", b.garage * f)], [line("traffic", "Trafik sigortası", b.insure * 0.4 * 12 * f), line("kasko", "Kasko", b.insure * 0.6 * 12 * f), line("tax", "Taşıt vergisi (MTV)", b.tax * 12 * f)]);
}
/** Satışta birikmiş (henüz tahsil edilmemiş) yıllık gider: satıcı, elde tuttuğu süre için öder; böylece al-sat ile yıllık gider kaçırılamaz. */
export function accruedYearly(x: Home | Car, kind: "home" | "car", day: number): number { const c = kind === "home" ? homeCosts(x as Home, day) : carCosts(x as Car, day), yp = x.yp ?? x.since; return Math.round(c.y * Math.min(1, Math.max(0, (day - yp) / YEAR))); }
/** Satış önizlemesi ve sunucu sonucu AYNI fonksiyondan gelir: net = tahmini satış değeri − harç − birikmiş yıllık gider. */
export function saleNet(x: Home | Car, kind: "home" | "car", day: number) { const v = kind === "home" ? homeResale(x as Home) : carResale(x as Car, day), fee = Math.min(v * SELL_FEE, kind === "home" ? 5_000_000 : 2_000_000), acc = accruedYearly(x, kind, day); return { value: v, fee: money(fee), accrued: acc, net: money(Math.max(0, v - fee - acc)) }; }
export function yearlyCost(s: GameState): number { const e = est(s); return e.homes.reduce((a, h) => a + homeCosts(h, s.day).y, 0) + e.cars.reduce((a, c) => a + carCosts(c, s.day).y, 0); }
export interface Due { day: number; kind: "aylık" | "yıllık"; what: string; ref: number; a: number }
/** Ödeme takvimi (önümüzdeki `horizon` oyun günü): aylık gider her 30. günde, yıllık kalemler her varlığın yıl dönümünde. */
export function dueCalendar(s: GameState, horizon = 360): Due[] {
  const e = est(s), out: Due[] = [], d0 = Math.floor(s.day), mTot = e.homes.reduce((a, h) => a + homeCosts(h, s.day).m, 0) + e.cars.reduce((a, c) => a + carCosts(c, s.day).m, 0) + garageUpkeep(e).total;
  if (e.homes.length || e.cars.length || e.gar) for (let m = (Math.floor(d0 / MONTH) + 1) * MONTH; m <= d0 + horizon; m += MONTH) out.push({ day: m, kind: "aylık", what: "Aylık ev/araç/garaj giderleri", ref: 0, a: mTot });
  const yr = (x: Home | Car, kind: "home" | "car") => { const c = kind === "home" ? homeCosts(x as Home, s.day) : carCosts(x as Car, s.day); const nm = kind === "home" ? HOME_MAP[(x as Home).model].name : FAM_MAP[(x as Car).fam].models[(x as Car).tier - 1]; for (let d = (x.yp ?? d0) + YEAR; d <= d0 + horizon; d += YEAR) if (d >= d0) out.push({ day: d, kind: "yıllık", what: `${nm}: ${c.yearly.map((l) => l.label.toLowerCase()).join(", ")}`, ref: x.id, a: c.y }); };
  e.homes.forEach((h) => yr(h, "home")); e.cars.forEach((c) => yr(c, "car")); return out.sort((a, b) => a.day - b.day);
}
function addDebt(e: EState, a: number, d: number, what: string) { if (a <= 0) return; (e.owed = e.owed ?? []).push({ a: money(a), d, what }); }
function logRow(e: EState, r: Omit<LogRow, "n">) { e.lseq = (e.lseq ?? 0) + 1; (e.log = e.log ?? []).push({ n: e.lseq, ...r }); if (e.log.length > LOG_MAX) e.log.splice(0, e.log.length - LOG_MAX); }

/** Önizleme: alımdan sonra toplam aylık gider ve kalan nakit (arayüz onayı). */
export function monthlyCost(s: GameState): number { const e = est(s); return e.homes.reduce((a, h) => a + homeCosts(h, s.day).m, 0) + e.cars.reduce((a, c) => a + carCosts(c, s.day).m, 0) + garageUpkeep(e).total; }

/** Günlük adım: biten yükseltmeler uygulanır, araç durumu aşınır; her 30 günde bir aylık gider nakitten ödenir, ödenemeyen kısım borç (arrears) olur ve net servetten düşer. Gün başına bir kez (idempotent). */
/** Aşama 9: çevrimdışı GELİR sınırı (8 sa) ile ZORUNLU GİDER takvimi ayrıdır. Gelir sınırın ötesinde birikmez; ama ev/araç/garaj giderleri (aylık+yıllık) geçen gerçek süre boyunca (en çok 30 gerçek gün) işlenir, nakit yetmezse borca yazılır ve ödeme geçmişi korunur. Gün sayacı yalnız bu gider takvimi için ilerler; işletme geliri/maaşı eklenmez. */
export const COST_CATCHUP_MAX_SEC = 30 * 86400;
export function costCatchUp(n: GameState, extraSec: number, dayRealSec: number): number {
  const e = (n as any).est as EState | undefined; if (!e || (!e.homes.length && !e.cars.length && !e.arrears && !e.gar) || !(extraSec > 0)) return 0;
  const dt = Math.min(extraSec, COST_CATCHUP_MAX_SEC) / dayRealSec; estateStep(n, dt); n.day += dt; return dt;
}
export function estateStep(s: GameState, dt: number): number {
  const e = (s as any).est as EState | undefined; if (!e || (!e.homes.length && !e.cars.length && !e.arrears && !e.gar)) return 0; if (e.gar?.up && e.gar.up.until <= s.day + dt) { if (e.gar.up.pack) e.gar.packs += 1; else if (e.gar.up.lvl) e.gar.lvl = e.gar.up.lvl; delete e.gar.up; }
  const end = Math.floor(s.day + dt) - 1, last = e.day ?? Math.floor(s.day) - 1; if (end <= last) return 0; const days = Math.min(end - last, 400); e.day = end; let paid = 0;
  for (const h of e.homes) if (h.up && h.up.until <= s.day + dt) { h.lvl = h.up.to; delete h.up; }
  for (const c of e.cars) c.cond = Math.max(10, c.cond - COND_LOSS * days / MONTH);
  const m0 = Math.floor(last / MONTH), m1 = Math.floor(end / MONTH), months = Math.max(0, m1 - m0), pay = (what: string, a: number, k: LogRow["k"], ref: number, per: LogRow["per"], c = "") => {
    if (a <= 0) return; const b0 = s.money, got = Math.min(a, freeCash(s)); s.money = money(s.money - got); paid += got; e.paid = money(e.paid + got);
    if (got > 0) logRow(e, { d: end, k, ref, what, a: money(got), st: "ödendi", per, c, b: money(b0), af: money(s.money) }); if (a - got > 0.004) { const rest = money(a - got); e.arrears = money(e.arrears + rest); addDebt(e, rest, end, what); logRow(e, { d: end, k, ref, what, a: rest, st: "borç", per, c, b: money(s.money), af: money(s.money) }); }
  };
  // Eski kayıtlar: yıllık kalemler daha önce aylık eşdeğer olarak ödendi → yıl dönümü bugünden başlar (çift tahsilat/kayıp yok).
  for (const x of e.homes) if (x.yp === undefined) x.yp = Math.max(x.since, Math.min(Math.floor(s.day), end));
  for (const x of e.cars) if (x.yp === undefined) x.yp = Math.max(x.since, Math.min(Math.floor(s.day), end));
  if (months > 0) { const mm = Math.min(months, 12); for (const h of e.homes) pay(`${HOME_MAP[h.model].name}: aylık giderler`, homeCosts(h, end).m * mm, "home", h.id, "aylık", "home_monthly"); for (const c of e.cars) pay(`${FAM_MAP[c.fam].models[c.tier - 1]}: aylık giderler`, carCosts(c, end).m * mm, "car", c.id, "aylık", "car_monthly"); const gu = garageUpkeep(e).total * mm; pay("Garaj işletme giderleri", gu, "garage", 0, "aylık", "garage"); }
  for (const h of e.homes) { let n = 0; while ((h.yp as number) + YEAR <= end && n++ < 5) { h.yp = (h.yp as number) + YEAR; const c = homeCosts(h, h.yp); for (const l of c.yearly) pay(`${HOME_MAP[h.model].name}: ${l.label}`, l.a, "home", h.id, "yıllık", `home_${l.k}`); } }
  for (const c of e.cars) { let n = 0; while ((c.yp as number) + YEAR <= end && n++ < 5) { c.yp = (c.yp as number) + YEAR; const k = carCosts(c, c.yp); for (const l of k.yearly) pay(`${FAM_MAP[c.fam].models[c.tier - 1]}: ${l.label}`, l.a, "car", c.id, "yıllık", `car_${l.k}`); } }
  return paid;
}
