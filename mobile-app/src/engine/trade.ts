// Stoklu ticaret: toptan alım, hemen satış, online pazar. Telefon mağazası ve araç galerilerinde.
// Marka adları kurgusaldır; gerçek markalarla ilgisi yoktur.
import { CAR_CATALOG, SECTOR_MAP } from "./data";
import * as E from "./economy";
import { bump } from "./xp";
import type { Business, GameState } from "./types";

export interface Item { id: string; name: string; sub: string; base: number; seed: number }
const PHONES: [string, string, number][] = [
  ["iFon 17 Pro Max", "Amiral gemisi", 98_000], ["iFon 17", "Üst sınıf", 62_000], ["Samsang Galaksi S26 Ultra", "Amiral gemisi", 78_000],
  ["Hawei Pura 70", "Üst sınıf", 45_000], ["Oppa Find X9", "Üst sınıf", 38_000], ["Xiaomo 15T", "Orta-üst", 31_000],
  ["Nothink Phone 3", "Orta-üst", 24_000], ["Samsang Galaksi A56", "Orta", 22_000], ["Realma GT 7", "Orta", 19_000],
  ["Redmo Note 14", "Giriş", 11_500], ["Vivu Y200", "Giriş", 9_800], ["Tecnu Spark 30", "Giriş", 6_500],
];
const mk = (id: string, name: string, sub: string, base: number, i: number): Item => ({ id, name, sub, base, seed: i * 1.7 + 0.9 });
export const ITEMS: Record<string, Item[]> = {
  telefon: PHONES.map(([n, s, p], i) => mk("p" + i, n, s, p, i)),
  galeri: CAR_CATALOG.filter((c) => c.tier === "Ekonomik" || c.tier === "Orta").map((c, i) => mk("c" + i, `${c.brand} ${c.model}`, c.tier, c.price, i)),
  luxgaleri: CAR_CATALOG.filter((c) => c.tier === "Lüks" || c.tier === "Süper lüks").map((c, i) => mk("l" + i, `${c.brand} ${c.model}`, c.tier, c.price, i + 20)),
};
export const hasTrade = (type: string) => !!ITEMS[type];
export const WHOLESALE = 0.9, COMMISSION = 0.06, PREMIUM = 0.05;
const itemOf = (b: Business, id: string) => ITEMS[b.type]?.find((x) => x.id === id);
/** Piyasa değeri: ±%10 dalgalanır (deterministik: gün ve ürün). */
export const marketPrice = (it: Item, day: number) => Math.round(it.base * (1 + 0.07 * Math.sin(day / 11 + it.seed) + 0.03 * Math.sin(day / 3.7 + it.seed * 2)) / 10) * 10;
export const wholesalePrice = (it: Item, day: number) => Math.round(marketPrice(it, day) * WHOLESALE / 10) * 10;
export const trend = (it: Item, day: number) => marketPrice(it, day + 1) - marketPrice(it, day - 1);
export const stockCap = (b: Business) => 100 + 10 * b.level;
export const stockCount = (b: Business) => Object.values(b.stock ?? {}).reduce((a, x) => a + x.n, 0) + (b.lst ?? []).reduce((a, l) => a + l.qty, 0);
/** Alıcı talebi: fiyat piyasanın üstüne çıktıkça düşer, altında artar. */
export const demandCurve = (r: number) => Math.max(0, Math.min(1.5, 1 - (r - 1) * 6));
/** Mağazanın günlük [hemen satış, online] alıcı bütçesi (TL). Seviye/yıldız/şehirle karekök ölçeklenir. */
export function tradeBudget(s: GameState, b: Business): [number, number] {
  const sec = SECTOR_MAP[b.type]; if (!sec.tradeBase || b.paused) return [0, 0];
  const g = E.grossPerDay(b, s.day, s.unpaid, E.compOf(E.compMap(s), b)), k = Math.sqrt(Math.max(0.2, g / sec.revPerDay));
  return [sec.tradeBase[0] * k, sec.tradeBase[1] * k];
}
export const poolOf = (s: GameState, b: Business) => b.pool ?? tradeBudget(s, b)[0] * 1.5;

type R = E.Result; const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const fmt = (n: number) => Math.round(n).toLocaleString("tr-TR") + " TL";
function target(s: GameState, uid: string, id: string) {
  const n = structuredClone(s), b = n.businesses.find((x) => x.uid === uid), it = b && itemOf(b, id);
  return { n, b, it };
}
export function buyStock(s: GameState, uid: string, id: string, qty: number): R {
  const { n, b, it } = target(s, uid, id); if (!b || !it) return fail("Ürün bulunamadı");
  const q = Math.floor(qty); if (q < 1) return fail("Adet gir");
  if (b.paused) return fail("Faaliyet durdurulmuş");
  if (stockCount(b) + q > stockCap(b)) return fail(`Depo kapasitesi ${stockCap(b)} adet (şu an ${stockCount(b)})`);
  const unit = wholesalePrice(it, s.day), cost = unit * q; if (cost > n.money) return fail(`Yetersiz nakit: ${fmt(cost)} gerekir`);
  n.money -= cost; b.stock = b.stock ?? {}; const st = b.stock[id] ?? { n: 0, cost: 0 };
  b.stock[id] = { n: st.n + q, cost: (st.cost * st.n + cost) / (st.n + q) };
  return { ok: true, s: n, msg: `${q} adet ${it.name} alındı (${fmt(cost)})` };
}
/** Hemen sat: nakit anında gelir. premium=true → piyasanın %5 üstü; alıcı bütçesinin yalnızca %60'ı bu fiyata razı. */
export function instantSell(s: GameState, uid: string, id: string, qty: number, premium: boolean): R {
  const { n, b, it } = target(s, uid, id); if (!b || !it) return fail("Ürün bulunamadı");
  const have = b.stock?.[id]?.n ?? 0, q = Math.floor(qty); if (q < 1 || q > have) return fail("Yetersiz stok");
  const price = Math.round(marketPrice(it, s.day) * (premium ? 1 + PREMIUM : 1)), pool = poolOf(n, b) * (premium ? 0.6 : 1);
  const room = Math.floor(pool / price); if (room < 1) return fail("Bugünkü alıcı bütçesi doldu; online pazarı kullan ya da yarın dene");
  const sell = Math.min(q, room), income = sell * price, profit = income - sell * b.stock![id].cost;
  b.pool = Math.max(0, poolOf(n, b) - income); b.stock![id].n -= sell; if (b.stock![id].n <= 0) delete b.stock![id];
  n.money += income; b.totalEarned += profit; bump(n, "sell", sell);
  return { ok: true, s: n, msg: `${sell} adet satıldı: +${fmt(income)} (kâr ${fmt(profit)})${sell < q ? ` · alıcı bütçesi ${sell} adetle sınırladı` : ""}` };
}
export function listOnline(s: GameState, uid: string, id: string, qty: number, ratio: number): R {
  const { n, b, it } = target(s, uid, id); if (!b || !it) return fail("Ürün bulunamadı");
  const have = b.stock?.[id]?.n ?? 0, q = Math.floor(qty); if (q < 1 || q > have) return fail("Yetersiz stok");
  if (ratio < 0.8 || ratio > 1.3) return fail("Fiyat piyasanın %80–130'u arasında olmalı");
  const cost = b.stock![id].cost; b.stock![id].n -= q; if (b.stock![id].n <= 0) delete b.stock![id];
  b.lid = (b.lid ?? 0) + 1; b.lst = b.lst ?? [];
  b.lst.push({ id: b.lid, item: id, qty: q, price: ratio, acc: 0, sold: 0, cost });
  return { ok: true, s: n, msg: `${q} adet online pazara konuldu (%${Math.round(ratio * 100)})` };
}
export function cancelListing(s: GameState, uid: string, lid: number): R {
  const n = structuredClone(s), b = n.businesses.find((x) => x.uid === uid), l = b?.lst?.find((x) => x.id === lid); if (!b || !l) return fail("İlan yok");
  b.stock = b.stock ?? {}; const st = b.stock[l.item] ?? { n: 0, cost: l.cost };
  b.stock[l.item] = { n: st.n + l.qty, cost: (st.cost * st.n + l.cost * l.qty) / (st.n + l.qty) }; b.lst = b.lst!.filter((x) => x !== l);
  return { ok: true, s: n, msg: "İlan kaldırıldı; ürünler depoya döndü" };
}
/** Online ilan fiyatı = o günün piyasa değeri × oran (piyasa oynadıkça ilan fiyatı da oynar). */
export const listingPrice = (b: Business, l: { item: string; price: number }, day: number) => Math.round(marketPrice(itemOf(b, l.item)!, day) * l.price / 10) * 10;
/** Oyun günü ilerledikçe: hemen-satış bütçesi dolar, online ilanlar satılır. Dönen: kasaya giren net tutar. */
export function tradeStep(s: GameState, b: Business, dt: number): number {
  if (!hasTrade(b.type) || b.paused) return 0;
  const [bi, bo] = tradeBudget(s, b);
  b.pool = Math.min(bi * 1.5, (b.pool ?? bi * 1.5) + bi * dt);
  const ls = b.lst ?? []; if (!ls.length) return 0;
  let income = 0, profit = 0, sold = 0; const budget = (bo * dt) / ls.length;
  for (const l of ls) {
    const price = listingPrice(b, l, s.day);
    l.acc += (budget * demandCurve(l.price)) / price;               // l.price = piyasaya oran
    const whole = Math.min(l.qty, Math.floor(l.acc));
    if (whole > 0) { const net = whole * price * (1 - COMMISSION); l.acc -= whole; l.qty -= whole; l.sold += whole; sold += whole; income += net; profit += net - whole * l.cost; }
  }
  b.lst = ls.filter((l) => l.qty > 0); b.totalEarned += profit; if (sold) bump(s, "sell", sold);
  return income;
}
/** Net servete yansıyan stok değeri: alış maliyeti (piyasa şişmesiyle sıralama manipülasyonu olmasın). */
export const stockValue = (b: Business) => Object.values(b.stock ?? {}).reduce((a, x) => a + x.n * x.cost, 0) + (b.lst ?? []).reduce((a, l) => a + l.qty * l.cost, 0);
