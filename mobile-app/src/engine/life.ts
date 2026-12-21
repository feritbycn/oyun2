// Aşama 10: dinamik olaylar, tamamen SANAL borsa, gayrimenkul, lüks yaşam, rozet/prestij.
// Her şey oyun parasıdır; gerçek para/kaldıraç/açığa satış yok. Fiyat ve olaylar OYUN GÜNÜNÜN deterministik fonksiyonudur
// (oyuncu işlemi fiyatı etkilemez → kendi hissesini manipüle ederek para üretmek mümkün değildir).
import { AFFINITY, CITY_MAP, plateStr } from "./cities";
import { SECTOR_MAP } from "./data";
import type { GameState } from "./types";
import { ECON } from "./xp";

type R = { ok: true; s: GameState; msg?: string } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const r2 = (x: number) => Math.round(x * 100) / 100;
const fmt = (n: number) => Math.round(n).toLocaleString("tr-TR") + " TL";
/** Deterministik [0,1) üreteç (tamsayı karması). */
const hash = (a: number, b = 0) => { let h = (a * 374761393 + b * 668265263 + 1274126177) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ───────────────────────── 1) OLAYLAR ─────────────────────────
export const EVENT_CAP = 0.15;       // tek bir sektöre uygulanan toplam olay etkisi |%15|'i aşamaz (admin tavanı)
export interface EventKind { id: string; name: string; text: string; key: "trade" | "tourism" | "industry" | "agri" | "all"; lo: number; hi: number; minCity?: number }
export const EVENT_KINDS: EventKind[] = [
  { id: "turizm", name: "Turizm sezonu", text: "Turizm bölgelerinde yoğun sezon: turizme duyarlı işletmelerin geliri artar.", key: "tourism", lo: 0.08, hi: 0.15, minCity: 0.55 },
  { id: "bayram", name: "Bayram alışverişi", text: "Bayram öncesi harcamalar artıyor: ticaret ağırlıklı sektörlerde talep yükselir.", key: "trade", lo: 0.07, hi: 0.12 },
  { id: "trend", name: "Ürün trendi / yeni model", text: "Yeni model çıktı: ticaret sektörlerinde ilgi artıyor.", key: "trade", lo: 0.05, hi: 0.10 },
  { id: "enerji", name: "Yakıt/enerji fiyatı artışı", text: "Enerji maliyeti yükseldi: sanayi sektörlerinin geliri düşer.", key: "industry", lo: -0.10, hi: -0.05 },
  { id: "faiz", name: "Kredi faiz kampanyası", text: "Bankalar kampanya yaptı: yatırım ve ticaret canlanır.", key: "all", lo: 0.05, hi: 0.08 },
  { id: "arz", name: "Arz sıkıntısı", text: "Hammadde arzı daraldı: tarım ve sanayi gelirleri düşer.", key: "agri", lo: -0.12, hi: -0.06 },
  { id: "lojistik", name: "Lojistik talep artışı", text: "Taşımacılık talebi arttı: sanayi ve ticaret sektörleri kazanır.", key: "industry", lo: 0.06, hi: 0.12 },
  { id: "fuar", name: "Bölgesel ticaret fuarı", text: "Fuar ayında ticaret sektörlerinde hareketlilik.", key: "trade", lo: 0.06, hi: 0.12 },
  { id: "durgunluk", name: "Piyasa durgunluğu", text: "Genel talep zayıf: tüm sektörlerde hafif düşüş.", key: "all", lo: -0.08, hi: -0.05 },
];
export interface GameEvent { id: string; kind: string; name: string; text: string; key: EventKind["key"]; effect: number; start: number; end: number; lane: number }
const SLOT = 30, LANES = 2;
/** Belirli slotun olayı: 2 şerit; her slotta başlangıç ofseti 0–9, süre 10–20 gün (slot içinde biter). */
function slotEvent(k: number, lane: number): GameEvent {
  const kind = EVENT_KINDS[Math.floor(hash(k, 11 + lane) * EVENT_KINDS.length)];
  const start = k * SLOT + Math.floor(hash(k, 31 + lane) * 10), dur = 10 + Math.floor(hash(k, 51 + lane) * 11);
  const effect = r2(kind.lo + (kind.hi - kind.lo) * hash(k, 71 + lane));
  return { id: `${kind.id}-${k}-${lane}`, kind: kind.id, name: kind.name, text: kind.text, key: kind.key, effect, start, end: start + dur, lane };
}
export const activeEvents = (day: number): GameEvent[] => {
  const k = Math.floor(day / SLOT), out: GameEvent[] = [];
  for (let l = 0; l < LANES; l++) { const e = slotEvent(k, l); if (day >= e.start && day < e.end) out.push(e); }
  return out;
};
/** Oyuncu önceden plan yapsın: önümüzdeki `horizon` günde başlayacak/süren olaylar. */
export function upcomingEvents(day: number, horizon = 60): GameEvent[] {
  const out: GameEvent[] = [];
  for (let k = Math.floor(day / SLOT); k <= Math.floor((day + horizon) / SLOT); k++) for (let l = 0; l < LANES; l++) { const e = slotEvent(k, l); if (e.end > day && e.start < day + horizon) out.push(e); }
  return out.sort((a, b) => a.start - b.start);
}
const affOf = (type: string, key: string) => key === "all" ? 1 : Math.min(1, Math.max(0, (AFFINITY[type] as any)?.[key] ?? 0) / 0.5);
/** Bir işletmenin gelir çarpanı: tüm aktif olayların etkisi toplanır, ±EVENT_CAP ile sınırlanır (sınırsız birleşme yok). */
export function eventMult(day: number, type: string, city: number): number {
  let tot = 0;
  for (const e of activeEvents(day)) {
    if (ECON.eventOff.includes(e.kind)) continue;
    const kind = EVENT_KINDS.find((x) => x.id === e.kind)!;
    if (kind.minCity !== undefined && (CITY_MAP[city]?.tourism ?? 0) < kind.minCity) continue;      // bölgesel filtre
    tot += e.effect * affOf(type, e.key);
  }
  return 1 + Math.max(-EVENT_CAP, Math.min(EVENT_CAP, tot * ECON.eventScale));
}

// ───────────────────────── 2) SANAL BORSA ─────────────────────────
export interface Co { id: string; name: string; sector: string; base: number; vol: number; key: EventKind["key"]; div: number; ph: number }
/** Özgün KURGUSAL şirketler (gerçek şirketlerle ilgisi yoktur). div: günlük temettü oranı (banka faizinden düşük). */
export const COMPANIES: Co[] = [
  { id: "ANKR", name: "Anadolu Kuruyemiş A.Ş.", sector: "Gıda", base: 120, vol: 0.10, key: "agri", div: 0.0003, ph: 1.3 },
  { id: "BOGZ", name: "Boğaz Turizm Holding", sector: "Turizm", base: 340, vol: 0.14, key: "tourism", div: 0.0002, ph: 2.1 },
  { id: "DEMR", name: "Demirkapı Makina", sector: "Sanayi", base: 85, vol: 0.12, key: "industry", div: 0.0003, ph: 0.4 },
  { id: "ESEN", name: "Esen Enerji Dağıtım", sector: "Enerji", base: 210, vol: 0.09, key: "industry", div: 0.0004, ph: 3.3 },
  { id: "KRVN", name: "Karavan Lojistik", sector: "Lojistik", base: 150, vol: 0.13, key: "industry", div: 0.0002, ph: 4.6 },
  { id: "MAVI", name: "Mavi Perakende Zinciri", sector: "Perakende", base: 60, vol: 0.11, key: "trade", div: 0.0003, ph: 5.2 },
  { id: "TARM", name: "Toprak Tarım Ürünleri", sector: "Tarım", base: 45, vol: 0.12, key: "agri", div: 0.0003, ph: 0.9 },
  { id: "YILD", name: "Yıldız Teknoloji Yazılım", sector: "Teknoloji", base: 480, vol: 0.18, key: "all", div: 0.0001, ph: 2.8 },
];
export const COMPANY_MAP: Record<string, Co> = Object.fromEntries(COMPANIES.map((c) => [c.id, c]));
export const STOCK_COMMISSION = 0.005, STOCK_SPREAD = 0.005;     // her yönde %0,5 komisyon + %0,5 makas
export const STOCK_MAX_HOLD = 1000, STOCK_DAILY_LIMIT = 200;      // sınırlı likidite: şirket başına en çok 1000 hisse, günde 200 işlem adedi
/** Şeffaf model: temel × (1 + vol×dalga + olay etkisi×3). Sınır ±%35 (vol ≤ 0,18 + olay ≤ 0,15×3 → kırpılır). */
export function stockPrice(c: Co, day: number): number {
  const d = Math.floor(day);
  const wave = 0.6 * Math.sin(d / 23 + c.ph) + 0.4 * Math.sin(d / 7.3 + c.ph * 1.9);
  let ev = 0; for (const e of activeEvents(d)) if (e.key === c.key || e.key === "all") ev += e.effect;
  const f = 1 + c.vol * wave + Math.max(-EVENT_CAP, Math.min(EVENT_CAP, ev)) * 2;
  return Math.max(1, r2(c.base * Math.max(0.65, Math.min(1.35, f))));
}
export const stockBuyPrice = (c: Co, day: number) => r2(stockPrice(c, day) * (1 + STOCK_SPREAD));
export const stockSellPrice = (c: Co, day: number) => r2(stockPrice(c, day) * (1 - STOCK_SPREAD));
export const stockHistory = (c: Co, day: number, n = 30) => Array.from({ length: n }, (_, i) => stockPrice(c, Math.floor(day) - (n - 1 - i)));
export const portValue = (s: GameState) => r2(Object.entries(s.port ?? {}).reduce((a, [id, p]) => a + p.n * (COMPANY_MAP[id] ? stockSellPrice(COMPANY_MAP[id], s.day) : 0), 0));
function volUsed(s: GameState, id: string) { const v = s.pvol; return v && v.d === Math.floor(s.day) ? v.v[id] ?? 0 : 0; }
function volAdd(s: GameState, id: string, q: number) { const d = Math.floor(s.day); if (!s.pvol || s.pvol.d !== d) s.pvol = { d, v: {} }; s.pvol.v[id] = (s.pvol.v[id] ?? 0) + q; }
export function stockBuy(s: GameState, id: string, qty: number): R {
  const c = COMPANY_MAP[id], q = Math.floor(qty); if (!c) return fail("Şirket bulunamadı"); if (!(q >= 1)) return fail("Adet gir");
  if (volUsed(s, id) + q > STOCK_DAILY_LIMIT) return fail(`Günlük işlem limiti ${STOCK_DAILY_LIMIT} adet (likidite sınırı)`);
  const have = s.port?.[id]?.n ?? 0; if (have + q > STOCK_MAX_HOLD) return fail(`Bir şirkette en çok ${STOCK_MAX_HOLD} hisse tutulabilir`);
  const cost = r2(stockBuyPrice(c, s.day) * q * (1 + STOCK_COMMISSION)); if (cost > s.money) return fail(`Yetersiz nakit: ${fmt(cost)} gerekir`);
  const n = structuredClone(s); n.money = r2(n.money - cost); n.port = n.port ?? {}; const p = n.port[id] ?? { n: 0, cost: 0 };
  n.port[id] = { n: p.n + q, cost: r2(p.cost + cost) }; volAdd(n, id, q);
  return { ok: true, s: n, msg: `${q} adet ${c.id} alındı (${fmt(cost)})` };
}
export function stockSell(s: GameState, id: string, qty: number): R {
  const c = COMPANY_MAP[id], q = Math.floor(qty), p = s.port?.[id]; if (!c || !p) return fail("Bu hisse sende yok"); if (!(q >= 1) || q > p.n) return fail("Yetersiz hisse");
  if (volUsed(s, id) + q > STOCK_DAILY_LIMIT) return fail(`Günlük işlem limiti ${STOCK_DAILY_LIMIT} adet (likidite sınırı)`);
  const gain = r2(stockSellPrice(c, s.day) * q * (1 - STOCK_COMMISSION)), n = structuredClone(s);
  n.money = r2(n.money + gain); const left = p.n - q; if (left === 0) delete n.port![id]; else n.port![id] = { n: left, cost: r2(p.cost * left / p.n) }; volAdd(n, id, q);
  return { ok: true, s: n, msg: `${q} adet ${c.id} satıldı (${fmt(gain)})` };
}
/** Günlük temettü: hisse değeri × oran; oyun içi sabit/kurgusal şirket modeli (gerçek bir işletme kârından ödenmez — bkz. belge). */
export function dividendStep(s: GameState, dt: number): number {
  let tot = 0; for (const [id, p] of Object.entries(s.port ?? {})) { const c = COMPANY_MAP[id]; if (c) tot += p.n * c.base * c.div * dt; }
  tot = r2(tot); if (tot > 0) { s.money = r2(s.money + tot); s.divTotal = r2((s.divTotal ?? 0) + tot); }
  return tot;
}

// ───────────────────────── 3) GAYRİMENKUL ─────────────────────────
export interface PropType { id: string; name: string; base: number; rent: number; maint: number }     // rent/maint: günlük oranlar (değer üzerinden)
export const PROP_TYPES: PropType[] = [
  { id: "konut", name: "Konut", base: 1_500_000, rent: 0.00045, maint: 0.00008 },
  { id: "ofis", name: "Ofis", base: 3_000_000, rent: 0.00050, maint: 0.00010 },
  { id: "depo", name: "Depo", base: 2_000_000, rent: 0.00042, maint: 0.00007 },
  { id: "dukkan", name: "Dükkan", base: 2_500_000, rent: 0.00055, maint: 0.00009 },
  { id: "arsa", name: "Arsa", base: 1_000_000, rent: 0, maint: 0 },
];
export const PROP_TAX = 0.00005, PROP_INS = 0.00003, BUY_TAX = 0.03, SELL_TAX = 0.03, LEASE_DAYS = 90, MAX_PROPS = 30;
export interface Prop { id: number; type: string; city: number; level: number; price: number; since: number; lease?: { rent: number; until: number }; unpaid?: number }
export const PROP_MAP: Record<string, PropType> = Object.fromEntries(PROP_TYPES.map((p) => [p.id, p]));
const cityF = (city: number) => { const c = CITY_MAP[city]; return c ? 0.6 + 0.9 * c.size * 0.6 + 0.3 * c.rent : 1; };
export const propBase = (type: string, city: number, level = 1) => Math.round(PROP_MAP[type].base * cityF(city) * (1 + 0.25 * (level - 1)) / 1000) * 1000;
/** Değerleme: alış değeri × yavaş, sınırlı (±%6) piyasa dalgası. */
export const propValue = (p: Prop, day: number) => Math.round(p.price * (1 + 0.06 * Math.sin(day / 60 + p.city * 0.7)));
export const occupancy = (day: number, city: number, type: string) => Math.max(0.55, Math.min(0.98, 0.78 + 0.12 * Math.sin(day / 45 + city) + 0.06 * (hash(city, type.length) - 0.5) + (eventMult(day, "market", city) - 1)));
export const propRentRate = (p: Prop, day: number) => PROP_MAP[p.type].rent * occupancy(day, p.city, p.type);
export const propCostPerDay = (p: Prop, day: number) => propValue(p, day) * (PROP_MAP[p.type].maint + PROP_TAX + PROP_INS);
export const propsValue = (s: GameState) => (s.re ?? []).reduce((a, p) => a + propValue(p, s.day), 0);
/** Aşama 13/20: ticari işyeri (ofis/depo/dükkân) satın alınamaz — ticari mekânlar yalnız kiralanır. Eski kayıtlardaki ticari mülkler silinmez (satılabilir). */
export const COMMERCIAL_PROPS = ["ofis", "depo", "dukkan"];
export function propBuy(s: GameState, type: string, city: number): R {
  if (!PROP_MAP[type]) return fail("Tür bulunamadı"); if (COMMERCIAL_PROPS.includes(type)) return fail("Ticari işyeri satın alınamaz; ticari mekânlar yalnız kiralanır"); if (!CITY_MAP[city] || city >= 1000) return fail("Şehir seçilemez (yalnız Türkiye illeri)");
  if ((s.re?.length ?? 0) >= MAX_PROPS) return fail(`En çok ${MAX_PROPS} mülk`);
  const price = propBase(type, city), cost = Math.round(price * (1 + BUY_TAX)); if (cost > s.money) return fail(`Yetersiz nakit: ${fmt(cost)} gerekir (%3 tapu harcı dahil)`);
  const n = structuredClone(s); n.money = r2(n.money - cost); n.rseq = (n.rseq ?? 0) + 1; (n.re = n.re ?? []).push({ id: n.rseq, type, city, level: 1, price, since: s.day });
  return { ok: true, s: n, msg: `${PROP_MAP[type].name} alındı (${plateStr(city)}): ${fmt(cost)}` };
}
export function propSell(s: GameState, id: number): R {
  const p = s.re?.find((x) => x.id === id); if (!p) return fail("Mülk bulunamadı");
  const gain = Math.round(propValue(p, s.day) * (1 - SELL_TAX)), n = structuredClone(s); n.money = r2(n.money + gain); n.re = n.re!.filter((x) => x.id !== id);
  return { ok: true, s: n, msg: `Satıldı: ${fmt(gain)} (%3 harç düşüldü)` };
}
export function propUpgrade(s: GameState, id: number): R {
  const p = s.re?.find((x) => x.id === id); if (!p) return fail("Mülk bulunamadı"); if (p.level >= 5) return fail("En üst seviye");
  const cost = Math.round(p.price * 0.25); if (cost > s.money) return fail(`Yetersiz nakit: ${fmt(cost)}`);
  const n = structuredClone(s), q = n.re!.find((x) => x.id === id)!; n.money = r2(n.money - cost); q.level++; q.price += cost;     // yenileme maliyeti değere eklenir
  return { ok: true, s: n, msg: `Bina seviyesi ${q.level}` };
}
/** Kira sözleşmesi: 90 gün sabit kira; süre bitince boşalır (yeniden imzalanmalı). */
export function propLease(s: GameState, id: number): R {
  const p = s.re?.find((x) => x.id === id); if (!p) return fail("Mülk bulunamadı"); if (PROP_MAP[p.type].rent === 0) return fail("Arsa kiralanamaz"); if (!COMMERCIAL_PROPS.includes(p.type)) return fail("Kişisel konut ilk sürümde kiraya verilmez (yalnız prestij ve masraf)");
  if (p.lease && p.lease.until > s.day) return fail("Sözleşme sürüyor");
  const n = structuredClone(s), q = n.re!.find((x) => x.id === id)!; q.lease = { rent: r2(propValue(q, s.day) * propRentRate(q, s.day)), until: s.day + LEASE_DAYS };
  return { ok: true, s: n, msg: `${LEASE_DAYS} günlük sözleşme: günlük ${fmt(q.lease.rent)}` };
}
export function propStep(s: GameState, dt: number): { rent: number; cost: number } {
  let rent = 0, cost = 0;
  for (const p of s.re ?? []) {
    const lastDay = Math.min(s.day + dt, p.lease?.until ?? 0), rd = Math.max(0, lastDay - s.day);
    if (p.lease && rd > 0) rent += p.lease.rent * rd;
    cost += propCostPerDay(p, s.day) * dt;
  }
  rent = r2(rent); const pay = Math.min(r2(cost), Math.max(0, s.money + rent));     // gider nakitle sınırlı, borç/servet kaybı yaratmaz
  if (rent !== 0 || pay !== 0) { s.money = r2(s.money + rent - pay); s.reNet = r2((s.reNet ?? 0) + rent - pay); }
  return { rent, cost: pay };
}

// ───────────────────────── 4) LÜKS YAŞAM ─────────────────────────
export interface LuxDef { id: string; name: string; icon: string; price: number; prestige: number; resale: number }
export const LUX_UPKEEP = 0.00015;        // günlük bakım/aidat (fiyat üzerinden)
export const LUXURY: LuxDef[] = [
  { id: "villa", name: "Boğaz Villası", icon: "🏡", price: 8_000_000, prestige: 20, resale: 0.80 },
  { id: "malikane", name: "Tarihi Malikane", icon: "🏰", price: 40_000_000, prestige: 80, resale: 0.80 },
  { id: "yat", name: "Motor Yat", icon: "🛥️", price: 20_000_000, prestige: 50, resale: 0.70 },
  { id: "ucak", name: "Özel Jet", icon: "🛩️", price: 90_000_000, prestige: 120, resale: 0.70 },
  { id: "otomobil", name: "Koleksiyon Otomobil", icon: "🏎️", price: 5_000_000, prestige: 15, resale: 0.75 },
  { id: "holdbina", name: "Holding Kulesi", icon: "🏢", price: 60_000_000, prestige: 100, resale: 0.80 },
  { id: "sanat", name: "Sanat Koleksiyonu", icon: "🖼️", price: 6_000_000, prestige: 25, resale: 0.90 },
  { id: "saat", name: "Nadir Saat Koleksiyonu", icon: "⌚", price: 1_500_000, prestige: 8, resale: 0.85 },
];
export const LUX_MAP: Record<string, LuxDef> = Object.fromEntries(LUXURY.map((l) => [l.id, l]));
export const luxValue = (s: GameState) => Math.round((s.lux ?? []).reduce((a, l) => a + (LUX_MAP[l.id]?.price ?? 0) * (LUX_MAP[l.id]?.resale ?? 0), 0));
export function luxBuy(s: GameState, id: string): R {
  const d = LUX_MAP[id]; if (!d) return fail("Ürün bulunamadı"); if (s.lux?.some((l) => l.id === id)) return fail("Zaten sahipsin (her üründen bir tane)");
  if (d.price > s.money) return fail(`Yetersiz nakit: ${fmt(d.price)}`);
  const n = structuredClone(s); n.money = r2(n.money - d.price); (n.lux = n.lux ?? []).push({ id, since: s.day, active: true }); return { ok: true, s: n, msg: `${d.name} satın alındı` };
}
export function luxSell(s: GameState, id: string): R {
  const d = LUX_MAP[id]; if (!d || !s.lux?.some((l) => l.id === id)) return fail("Bu ürün sende yok");
  const gain = Math.round(d.price * d.resale), n = structuredClone(s); n.money = r2(n.money + gain); n.lux = n.lux!.filter((l) => l.id !== id);
  return { ok: true, s: n, msg: `Satıldı: ${fmt(gain)} (değer düşüşü %${Math.round((1 - d.resale) * 100)})` };
}
/** Bakım nakitten düşer; yetmezse ürün PASİF olur (kullanım/prestij durur), servet kaybı olmaz. Nakit gelince yeniden aktifleşir. */
export function luxStep(s: GameState, dt: number): number {
  let paid = 0;
  for (const l of s.lux ?? []) {
    const fee = r2(LUX_MAP[l.id].price * LUX_UPKEEP * dt);
    if (s.money >= fee) { s.money = r2(s.money - fee); paid += fee; l.active = true; } else l.active = false;
  }
  return paid;
}

// ───────────────────────── 5) ROZET / PRESTİJ ─────────────────────────
export interface Badge { id: string; name: string; icon: string; pts: number; ok: boolean; hint: string }
/** Türetilir (kaydedilmez): hiçbir rozet silinmez/sıfırlanmaz; ölçüt sağlandıkça görünür. */
export function badges(s: GameState): Badge[] {
  const cities = new Set(s.seen?.city ?? []), biz = s.businesses;
  const list: Omit<Badge, "ok">[] & any = [];
  const B = (id: string, name: string, icon: string, pts: number, ok: boolean, hint: string) => list.push({ id, name, icon, pts, ok, hint });
  B("il81", "81 İl", "🗺️", 60, [...cities].filter((c) => c >= 1 && c <= 81).length >= 81, "Türkiye'nin 81 ilinde işletme aç");
  B("milyon", "İlk Milyon", "💰", 15, s.netWorthPeak >= 1_000_000, "Net servet 1.000.000 TL");
  B("milyar", "Milyarder", "💎", 80, s.netWorthPeak >= 1_000_000_000, "Net servet 1 milyar TL");
  B("fabrika", "İlk Fabrika", "🏭", 15, biz.some((b) => SECTOR_MAP[b.type]?.group === "Sanayi" || /fabrika|uretim|atolye/.test(b.type)), "Bir sanayi/fabrika işletmesi aç");
  B("ihracat", "İhracatçı", "🚢", 15, (s.shipN ?? 0) > 0 || (s.ships?.length ?? 0) > 0, "Başka ülkeye mal gönder");
  B("franchise", "Franchise Sahibi", "🤝", 15, biz.some((b) => !!b.fr) || !!s.brand, "Marka kur veya franchise al");
  B("holding", "Holding", "🏛️", 20, !!s.holding, "Holding kur");
  B("borsa", "Yatırımcı", "📈", 10, Object.keys(s.port ?? {}).length > 0 || (s.divTotal ?? 0) > 0, "Sanal borsada hisse al");
  B("emlak", "Mülk Sahibi", "🏠", 10, (s.re?.length ?? 0) > 0, "Gayrimenkul satın al");
  B("karli", "Kârlı Dönem", "📊", 15, s.ledger.slice(-30).filter((d) => d.collected > 0).length >= 20 && s.ledger.length >= 30, "Son 30 günün 20'sinde net kâr");
  return list;
}
export const prestige = (s: GameState) => badges(s).filter((b) => b.ok).reduce((a, b) => a + b.pts, 0) + (s.lux ?? []).filter((l) => l.active !== false).reduce((a, l) => a + (LUX_MAP[l.id]?.prestige ?? 0), 0);
/** Net servete eklenen toplam (çift sayım yok: her varlık yalnız burada; nakit alımlarla zaten düşmüştür). */
export const lifeWorth = (s: GameState) => Math.floor(portValue(s) + propsValue(s) + luxValue(s));
