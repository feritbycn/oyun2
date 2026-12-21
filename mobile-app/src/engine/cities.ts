import { GEO } from "./geo";
import { CATALOG } from "./sectors_catalog";

/**
 * Oyun içi SİMÜLASYON değerleri: gerçek ekonomik veri değildir.
 * Katsayılar 0.6–1.5 aralığında tutulur; hiçbir il tamamen değersiz ya da kesin en iyi değildir.
 */
export interface City {
  id: number; name: string; region: string;
  size: number;           // 0..1 nüfus/ölçek
  pop: number;            // nüfus yoğunluğu (0..1)
  trade: number; tourism: number; industry: number; agri: number;  // potansiyeller 0..1
  customer: number;       // müşteri potansiyeli çarpanı
  setup: number;          // kuruluş maliyeti çarpanı
  rent: number;           // kira çarpanı
  wage: number;           // personel maaş katsayısı
  maint: number;          // bakım gideri çarpanı
  logistics: number;      // lojistik maliyet çarpanı
  competition: number;    // rekabet yoğunluğu (0.5..1.5)
  demand: number;         // ürün/hizmet talebi çarpanı
  growth: number;         // yıllık ekonomik büyüme (0..0.05)
}

const REG: Record<string, number[]> = {
  Marmara: [34, 16, 41, 59, 54, 10, 17, 22, 39, 11, 77, 81],
  Ege: [35, 9, 45, 48, 20, 64, 3, 43, 15],
  Akdeniz: [7, 33, 1, 31, 80, 46, 32, 79],
  "İç Anadolu": [6, 42, 38, 26, 68, 70, 71, 40, 50, 51, 66, 58, 18],
  Karadeniz: [55, 61, 52, 53, 28, 29, 69, 8, 60, 5, 19, 37, 57, 74, 78, 67, 14],
  "Doğu Anadolu": [25, 24, 44, 23, 12, 62, 49, 13, 65, 4, 36, 75, 76, 30],
  "Güneydoğu": [27, 63, 21, 47, 72, 73, 56, 2],
};
const regionOf = (id: number) => Object.entries(REG).find(([, ids]) => ids.includes(id))?.[0] ?? "Anadolu";
const SIZE: Record<number, number> = { 34: 1, 6: 0.8, 35: 0.78, 16: 0.66, 7: 0.6, 1: 0.56, 42: 0.55, 27: 0.55, 33: 0.5, 21: 0.5, 63: 0.5, 38: 0.46, 41: 0.5, 45: 0.4, 10: 0.38, 9: 0.36, 48: 0.36, 31: 0.45, 26: 0.4, 55: 0.4, 25: 0.35, 61: 0.35, 59: 0.35, 54: 0.35, 20: 0.33, 58: 0.3, 44: 0.36, 46: 0.38, 47: 0.33, 65: 0.33, 2: 0.3, 19: 0.28, 3: 0.28, 43: 0.26, 52: 0.3, 60: 0.26, 37: 0.2, 69: 0.04, 62: 0.05, 75: 0.06, 79: 0.07, 29: 0.07, 13: 0.14, 12: 0.1, 8: 0.1, 15: 0.14, 11: 0.1, 18: 0.1, 68: 0.16, 70: 0.12, 71: 0.14, 40: 0.14, 56: 0.14, 73: 0.14, 72: 0.2, 30: 0.12, 36: 0.14, 76: 0.1, 57: 0.12, 74: 0.1, 78: 0.12, 77: 0.12, 81: 0.2, 80: 0.2 };
const TOUR: Record<number, number> = { 7: 0.95, 48: 0.95, 34: 0.9, 35: 0.8, 9: 0.8, 50: 0.85, 61: 0.7, 17: 0.65, 31: 0.55, 33: 0.6, 10: 0.55, 20: 0.6, 53: 0.55, 55: 0.4, 8: 0.5, 67: 0.35, 77: 0.55, 54: 0.5, 6: 0.5 };
const IND: Record<number, number> = { 41: 0.95, 16: 0.9, 34: 0.85, 35: 0.8, 6: 0.75, 59: 0.75, 54: 0.7, 27: 0.85, 38: 0.8, 42: 0.75, 26: 0.7, 33: 0.7, 1: 0.7, 45: 0.7, 81: 0.65, 77: 0.6, 11: 0.6, 20: 0.65, 3: 0.5, 43: 0.5, 63: 0.45, 21: 0.4, 67: 0.65, 78: 0.6, 31: 0.6, 80: 0.5 };
const AGR: Record<number, number> = { 42: 0.95, 63: 0.9, 1: 0.9, 33: 0.8, 31: 0.75, 45: 0.85, 35: 0.7, 9: 0.85, 7: 0.7, 21: 0.65, 47: 0.7, 17: 0.65, 10: 0.7, 2: 0.6, 66: 0.65, 68: 0.7, 40: 0.6, 20: 0.6, 3: 0.65, 27: 0.55, 60: 0.6, 19: 0.6, 55: 0.55, 52: 0.6, 37: 0.5, 25: 0.45, 36: 0.45, 65: 0.4, 38: 0.45, 70: 0.6, 51: 0.6, 50: 0.5, 46: 0.55, 80: 0.6 };
const TRD: Record<number, number> = { 34: 1, 6: 0.85, 35: 0.85, 16: 0.8, 27: 0.8, 38: 0.75, 42: 0.75, 7: 0.75, 33: 0.75, 1: 0.7, 55: 0.7, 61: 0.65, 25: 0.65, 21: 0.65, 41: 0.7, 59: 0.6, 63: 0.6, 31: 0.6, 45: 0.55, 26: 0.55, 9: 0.55, 58: 0.5, 44: 0.5, 46: 0.5, 65: 0.5, 54: 0.55, 20: 0.55, 10: 0.5, 48: 0.55, 17: 0.45 };

const h = (id: number, k: number) => { const x = Math.sin(id * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const CITIES: City[] = GEO.map((g) => {
  const id = g.id, size = SIZE[id] ?? 0.12 + h(id, 1) * 0.14;
  const pot = (m: Record<number, number>, k: number) => m[id] ?? 0.25 + h(id, k) * 0.2;
  const east = REG["Doğu Anadolu"].includes(id) || REG["Güneydoğu"].includes(id) ? 1 : 0;
  const trade = pot(TRD, 2), tourism = pot(TOUR, 3), industry = pot(IND, 4), agri = pot(AGR, 5);
  return {
    id, name: g.name, region: regionOf(id), size,
    pop: clamp(0.15 + size * 0.85, 0, 1), trade, tourism, industry, agri,
    customer: +(0.76 + 0.54 * size + 0.06 * trade).toFixed(3),
    setup: +(0.72 + 0.78 * size).toFixed(3),
    rent: +(0.6 + 0.95 * size).toFixed(3),
    wage: +(0.84 + 0.36 * size + 0.04 * trade).toFixed(3),
    maint: +(0.9 + 0.2 * size).toFixed(3),
    logistics: +(0.92 + 0.14 * east + 0.1 * (1 - trade) + 0.06 * h(id, 6)).toFixed(3),
    competition: +(0.55 + 0.85 * size).toFixed(3),
    demand: +(0.95 + 0.1 * h(id, 7) + 0.06 * trade).toFixed(3),
    growth: +(0.01 + 0.03 * h(id, 8)).toFixed(3),
  };
});
export const CITY_MAP: Record<number, City> = Object.fromEntries(CITIES.map((c) => [c.id, c]));
export const plateStr = (id: number) => String(id).padStart(2, "0");

/** Sektörün hangi il potansiyellerinden ne kadar etkilendiği. */
export const AFFINITY: Record<string, Partial<Record<"trade" | "tourism" | "industry" | "agri", number>>> = {
  cay: { trade: 0.25, tourism: 0.2 }, manav: { agri: 0.5, trade: 0.15 }, bakkal: { trade: 0.3 }, aksesuar: { trade: 0.5 },
  yikama: { industry: 0.25, trade: 0.2 }, eticaret: { trade: 0.4, industry: 0.2 }, kafe: { tourism: 0.45, trade: 0.2 },
  tamir: { industry: 0.5 }, restoran: { tourism: 0.45, trade: 0.2 }, market: { trade: 0.3, agri: 0.2 },
  telefon: { trade: 0.5, tourism: 0.1 }, fastfood: { trade: 0.35, tourism: 0.2 }, galeri: { trade: 0.4, industry: 0.2 }, kiralama: { tourism: 0.55, trade: 0.15 }, akaryakit: { trade: 0.25, industry: 0.3 },
  luxgaleri: { trade: 0.5, tourism: 0.2 }, otel: { tourism: 0.65, trade: 0.1 }, avm: { trade: 0.5, tourism: 0.15 }, araba: { industry: 0.6, trade: 0.15 },
};
for (const c of CATALOG) AFFINITY[c.id] = c.aff;
/** Lojistiğe duyarlı sektörler: gider payının bir kısmı lojistik katsayısıyla çarpılır. */
const LOGI = new Set(["manav", "market", "eticaret", "bakkal", "fastfood", "araba", "akaryakit"]);

export interface CityFx { rev: number; setup: number; opex: number; wage: number; comp: number; growth: number }
const NEUTRAL: CityFx = { rev: 1, setup: 1, opex: 1, wage: 1, comp: 1, growth: 0 };
/** Şehir + sektör için gelir/gider çarpanları (oyun ekonomisini gerçekten etkiler). */
export function cityFx(cityId: number, sector: string): CityFx {
  const c = CITY_MAP[cityId]; if (!c) return NEUTRAL;
  const aff = AFFINITY[sector] ?? {};
  let f = 1; for (const [k, w] of Object.entries(aff)) f += (w as number) * ((c as any)[k] - 0.4);
  const rev = clamp(f, 0.8, 1.4) * c.customer * c.demand;
  const logi = LOGI.has(sector) ? 0.25 : 0.08;
  const opex = (0.6 * c.rent + 0.4 * c.maint) * (1 - logi) + c.logistics * logi;
  return { rev, setup: c.setup, opex, wage: c.wage, comp: c.competition, growth: c.growth };
}
/** Aynı ilde aynı sektörden n şube: müşteri paylaşımı. Sert değil: en fazla %40 düşer. */
export const competitionMult = (n: number, comp: number) => Math.max(0.6, 1 / (1 + 0.03 * Math.max(0, n - 1) * comp));
