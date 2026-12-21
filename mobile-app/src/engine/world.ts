import { CITY_MAP, type City } from "./cities";
import type { GameState } from "./types";

/**
 * Aşama 5: ülkeler. Tüm katsayılar OYUN DENGESİ değerleridir; gerçek ekonomik veri/tavsiye değildir.
 * Baz para her yerde oyun TL'sidir; yerel para yalnız GÖSTERİM içindir (sabit, sanal kur).
 * Sınır geometrisi YOKTUR: lisanslı vektör sınır verisi eklenmedi → ülke/şehir seçimi liste/arama ile yapılır (docs/ASAMA5_DUNYA.md).
 */
export interface Country {
  id: string; iso: string; name: string; ccy: string;
  enabled: boolean;                     // veri hazır değilse false → oynanabilir gösterilmez
  minLevel: number; minBiz: number; entryFee: number;  // yatırım şartı (TL)
  customer: number; tax: number; wage: number; rent: number; logistics: number; setup: number;
  tourism: number; agri: number; industry: number;
  cities: [name: string, size: number][];
}
const C = (id: string, iso: string, name: string, ccy: string, o: Partial<Country> & { cities: [string, number][] }): Country => ({
  id, iso, name, ccy, enabled: true, minLevel: 20, minBiz: 3, entryFee: 5e6, customer: 1, tax: 1, wage: 1, rent: 1, logistics: 1, setup: 1.4, tourism: 0.5, agri: 0.4, industry: 0.5, ...o,
});
export const COUNTRIES: Country[] = [
  { ...C("TR", "TR", "Türkiye", "TRY", { cities: [], minLevel: 1, minBiz: 0, entryFee: 0, setup: 1 }) },
  C("DE", "DE", "Almanya", "EUR", { minLevel: 25, customer: 1.2, wage: 1.35, rent: 1.15, tax: 1.2, industry: 0.9, cities: [["Berlin", 0.9], ["Hamburg", 0.7], ["Münih", 0.75], ["Köln", 0.55], ["Frankfurt", 0.6], ["Stuttgart", 0.45], ["Düsseldorf", 0.45]] }),
  C("GB", "GB", "Birleşik Krallık", "GBP", { minLevel: 25, customer: 1.2, wage: 1.35, rent: 1.4, tax: 1.1, tourism: 0.7, cities: [["Londra", 1], ["Manchester", 0.55], ["Birmingham", 0.55], ["Edinburgh", 0.4], ["Glasgow", 0.4], ["Liverpool", 0.4]] }),
  C("US", "US", "ABD", "USD", { minLevel: 30, entryFee: 1e7, customer: 1.35, wage: 1.5, rent: 1.45, tax: 1, logistics: 1.15, cities: [["New York", 1], ["Los Angeles", 0.9], ["Chicago", 0.7], ["Houston", 0.65], ["Miami", 0.55], ["San Francisco", 0.6], ["Seattle", 0.5]] }),
  C("AE", "AE", "Birleşik Arap Emirlikleri", "AED", { minLevel: 30, customer: 1.25, wage: 0.9, rent: 1.3, tax: 0.5, tourism: 0.9, cities: [["Dubai", 0.9], ["Abu Dabi", 0.7], ["Şarja", 0.45], ["Ajman", 0.25], ["Reasülhayme", 0.2]] }),
  C("CN", "CN", "Çin", "CNY", { minLevel: 35, entryFee: 8e6, customer: 1.1, wage: 0.8, rent: 0.9, tax: 0.9, industry: 0.95, cities: [["Şanghay", 1], ["Pekin", 0.95], ["Guangzhou", 0.75], ["Şenzen", 0.8], ["Çengdu", 0.6], ["Hangzhou", 0.55]] }),
  C("JP", "JP", "Japonya", "JPY", { minLevel: 35, entryFee: 8e6, customer: 1.25, wage: 1.3, rent: 1.3, tax: 1, cities: [["Tokyo", 1], ["Osaka", 0.75], ["Yokohama", 0.6], ["Nagoya", 0.5], ["Sapporo", 0.4], ["Fukuoka", 0.4]] }),
  C("FR", "FR", "Fransa", "EUR", { minLevel: 25, customer: 1.15, wage: 1.25, rent: 1.2, tax: 1.25, tourism: 0.85, cities: [["Paris", 1], ["Marsilya", 0.55], ["Lyon", 0.5], ["Toulouse", 0.4], ["Nice", 0.35], ["Bordeaux", 0.35]] }),
  C("NL", "NL", "Hollanda", "EUR", { minLevel: 25, customer: 1.15, wage: 1.3, rent: 1.25, tax: 1.1, logistics: 0.8, cities: [["Amsterdam", 0.8], ["Rotterdam", 0.7], ["Lahey", 0.5], ["Utrecht", 0.4], ["Eindhoven", 0.35]] }),
  C("SA", "SA", "Suudi Arabistan", "SAR", { minLevel: 30, customer: 1.1, wage: 0.9, rent: 0.95, tax: 0.5, cities: [["Riyad", 0.9], ["Cidde", 0.75], ["Mekke", 0.6], ["Medine", 0.5], ["Demmam", 0.4]] }),
  C("IT", "IT", "İtalya", "EUR", { minLevel: 25, customer: 1.1, wage: 1.15, rent: 1.1, tax: 1.3, tourism: 0.9, cities: [["Roma", 0.85], ["Milano", 0.85], ["Napoli", 0.55], ["Torino", 0.45], ["Floransa", 0.4]] }),
  C("ES", "ES", "İspanya", "EUR", { minLevel: 25, customer: 1.05, wage: 1.05, rent: 1.0, tax: 1.1, tourism: 0.95, cities: [["Madrid", 0.9], ["Barselona", 0.85], ["Valensiya", 0.5], ["Sevilla", 0.4], ["Malaga", 0.35]] }),
  C("CA", "CA", "Kanada", "CAD", { minLevel: 30, entryFee: 1e7, customer: 1.25, wage: 1.35, rent: 1.2, tax: 1.0, logistics: 1.1, cities: [["Toronto", 0.9], ["Montreal", 0.7], ["Vancouver", 0.7], ["Calgary", 0.5], ["Ottawa", 0.5], ["Edmonton", 0.4]] }),
  C("AZ", "AZ", "Azerbaycan", "AZN", { minLevel: 20, entryFee: 2e6, customer: 0.95, wage: 0.8, rent: 0.8, tax: 0.8, cities: [["Bakü", 0.9], ["Gence", 0.4], ["Sumqayıt", 0.3], ["Nahçıvan", 0.2]] }),
  C("KR", "KR", "Güney Kore", "KRW", { minLevel: 35, entryFee: 8e6, customer: 1.2, wage: 1.15, rent: 1.2, tax: 1, cities: [["Seul", 1], ["Busan", 0.6], ["Incheon", 0.5], ["Daegu", 0.4]] }),
  C("IN", "IN", "Hindistan", "INR", { minLevel: 35, customer: 1.0, wage: 0.65, rent: 0.7, tax: 0.9, agri: 0.7, cities: [["Mumbai", 1], ["Delhi", 1], ["Bengaluru", 0.7], ["Chennai", 0.55], ["Kalküta", 0.6]] }),
];
export const COUNTRY_MAP: Record<string, Country> = Object.fromEntries(COUNTRIES.map((c) => [c.id, c]));

/** Yabancı şehir kimliği: (ülke sırası)*1000 + şehir sırası (1..). Türkiye 1..81 (plaka) korunur. */
export const FOREIGN_BASE = 1000;
export const cityIdOf = (cid: string, i: number) => COUNTRIES.findIndex((c) => c.id === cid) * FOREIGN_BASE + i + 1;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export function buildForeignCities(): City[] {
  const out: City[] = [];
  for (const ct of COUNTRIES) ct.cities.forEach(([name, size], i) => {
    out.push({
      id: cityIdOf(ct.id, i), name, region: ct.name, size, pop: clamp(0.15 + size * 0.85, 0, 1),
      trade: clamp(0.35 + size * 0.5, 0, 1), tourism: ct.tourism, industry: ct.industry, agri: ct.agri,
      customer: +(ct.customer * (0.76 + 0.54 * size)).toFixed(3), setup: +(ct.setup * (0.72 + 0.78 * size)).toFixed(3),
      rent: +(ct.rent * (0.6 + 0.95 * size)).toFixed(3), wage: +(ct.wage * (0.84 + 0.36 * size)).toFixed(3),
      maint: +(0.9 + 0.2 * size).toFixed(3), logistics: +(ct.logistics * 1.05).toFixed(3),
      competition: +(0.55 + 0.85 * size).toFixed(3), demand: 1, growth: 0.02,
    });
  });
  return out;
}
for (const c of buildForeignCities()) CITY_MAP[c.id] = c;

export const countryOfCity = (id: number): Country => id < FOREIGN_BASE ? COUNTRY_MAP.TR : COUNTRIES[Math.floor((id - 1) / FOREIGN_BASE)];
export const isForeign = (id: number) => id >= FOREIGN_BASE;
export const ownedIn = (s: GameState, cid: string) => s.businesses.filter((b) => b.city && countryOfCity(b.city).id === cid).length;

/** Ülkeye ilk yatırım şartları: seviye, işletme sayısı, yeterli likidite (giriş bedelinin 2 katı nakit). Sonraki işletmelerde aranmaz. */
export function entryCheck(s: GameState, level: number, cid: string): { ok: boolean; reasons: string[] } {
  const c = COUNTRY_MAP[cid]; const r: string[] = [];
  if (!c || !c.enabled) return { ok: false, reasons: ["Bu ülke henüz oynanabilir değil"] };
  if (c.id === "TR" || ownedIn(s, cid) > 0) return { ok: true, reasons: [] };
  if (level < c.minLevel) r.push(`Seviye ${c.minLevel} gerekli`);
  if (s.businesses.length < c.minBiz) r.push(`En az ${c.minBiz} işletme gerekli`);
  if (s.money < c.entryFee * 2) r.push(`Likidite: kasada en az ${c.entryFee * 2} TL olmalı`);
  return { ok: r.length === 0, reasons: r };
}

/** Sanal sabit gösterim kurları: 1 birim yerel para = kaç oyun TL'si. Gerçek kur DEĞİLDİR; bakiyeyi/sıralamayı etkilemez. */
export const DISPLAY_RATES: Record<string, { rate: number; sym: string }> = {
  TRY: { rate: 1, sym: "₺" }, USD: { rate: 40, sym: "$" }, EUR: { rate: 44, sym: "€" }, GBP: { rate: 52, sym: "£" }, JPY: { rate: 0.27, sym: "¥" },
  AED: { rate: 11, sym: "AED " }, CNY: { rate: 5.6, sym: "CN¥" }, SAR: { rate: 10.7, sym: "SAR " }, AZN: { rate: 23.5, sym: "₼" }, CAD: { rate: 29, sym: "C$" }, KRW: { rate: 0.03, sym: "₩" }, INR: { rate: 0.48, sym: "₹" },
};
export function toLocal(tlAmount: number, ccy: string): number { const r = DISPLAY_RATES[ccy]; return r ? tlAmount / r.rate : tlAmount; }
export function fmtLocal(tlAmount: number, ccy: string): string {
  const r = DISPLAY_RATES[ccy]; if (!r) return String(tlAmount);
  return `≈ ${r.sym}${toLocal(tlAmount, ccy).toLocaleString("tr-TR", { maximumFractionDigits: 0 })}`;
}
