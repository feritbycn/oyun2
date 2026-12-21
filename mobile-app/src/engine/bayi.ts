/**
 * 20 aşama / Aşama 11: kurgusal firma bayiliği (franchise alan), bayilikten kendi markaya geçiş, kendi marka şartları ve profili, muhafazakâr marka değeri.
 * Markalar OYUN KURGUSUdur (gerçek marka/logo yok); sahiplik sunucudadır. Bayi, ücret + brüt cironun royalty'si öder; tedarik hattından indirimli hazır ürün alır.
 * Royalty ve rebrand giderleri %25 net marj yolundan (economy.advance) geçer; bayilik zorunlu değildir, mevcut bağımsız işletmeler zorla değiştirilmez.
 */
import { SECTOR_MAP } from "./data";
import * as E from "./economy";
import * as RV from "./reviews";
import type { Business, GameState } from "./types";

type R = { ok: true; s: GameState; msg?: string } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const money = (n: number) => Math.round(n * 100) / 100;
const biz = (n: GameState, uid: string) => n.businesses.find((b) => b.uid === uid);
const freeCash = (s: GameState) => Math.max(0, s.money - Math.min(s.money, (s.pf ?? 0) + (s.gesc ?? 0)));

export interface BayiBrand { id: string; name: string; sector: string; fee: number; royalty: number; disc: number; rec: number; minScore: number; termDays: number; sla: number; maxLevel: number; blurb: string }
/** Kurgusal firmalar (gerçek marka değildir). royalty = brüt cironun payı; disc = tedarik indirimi; rec = marka tanınırlığından talep artışı; minScore = kalite standardı (memnuniyet %). */
export const BAYI_BRANDS: BayiBrand[] = [
  { id: "lezzetduragi", name: "Lezzet Durağı", sector: "fastfood", fee: 40000, royalty: 0.05, disc: 0.12, rec: 0.10, minScore: 55, termDays: 180, sla: 24, maxLevel: 12, blurb: "Hazır menü ve sos tedariği; yüksek tanınırlık, standart menü zorunlu." },
  { id: "kahvekosesi", name: "Kahve Köşesi", sector: "kafe", fee: 25000, royalty: 0.04, disc: 0.10, rec: 0.08, minScore: 55, termDays: 180, sla: 24, maxLevel: 12, blurb: "Çekirdek kahve ve süt tedariği; düşük sermaye." },
  { id: "tazepazar", name: "Taze Pazar", sector: "manav", fee: 12000, royalty: 0.03, disc: 0.08, rec: 0.06, minScore: 50, termDays: 120, sla: 12, maxLevel: 10, blurb: "Günlük taze ürün hattı; hızlı bozulan stok." },
  { id: "mavimarket", name: "Mavi Market", sector: "bakkal", fee: 10000, royalty: 0.03, disc: 0.10, rec: 0.07, minScore: 50, termDays: 120, sla: 24, maxLevel: 10, blurb: "Toptan fiyatlı temel gıda; küçük mahalle marketine uygun." },
  { id: "unlufirin", name: "Unlu Fırın Ortaklığı", sector: "firin", fee: 22000, royalty: 0.04, disc: 0.12, rec: 0.08, minScore: 55, termDays: 150, sla: 12, maxLevel: 12, blurb: "Un ve maya tedariği, standart reçeteler." },
  { id: "modabutik", name: "Moda Durağı", sector: "butik", fee: 60000, royalty: 0.06, disc: 0.15, rec: 0.12, minScore: 60, termDays: 180, sla: 48, maxLevel: 15, blurb: "Sezon koleksiyonu hazır gelir; marka vitrini zorunlu." },
  { id: "teknoparca", name: "Tekno Servis Noktası", sector: "aksesuar", fee: 30000, royalty: 0.04, disc: 0.10, rec: 0.08, minScore: 55, termDays: 150, sla: 48, maxLevel: 12, blurb: "Aksesuar ve yedek parça hattı." },
  { id: "sporhat", name: "Fit Hat Spor", sector: "spor", fee: 90000, royalty: 0.05, disc: 0.05, rec: 0.10, minScore: 60, termDays: 240, sla: 72, maxLevel: 18, blurb: "Ekipman kiralama ve eğitmen standardı." },
];
export const BAYI_MAP: Record<string, BayiBrand> = Object.fromEntries(BAYI_BRANDS.map((b) => [b.id, b]));
export interface BayiState { id: string; since: number; until: number; viol: number; paid: number; fee: number }
export const BREACH_DAYS = 10, EXIT_FRACTION = 0.25, RENEW_FRACTION = 0.2, REBRAND_DAYS = 30, REBRAND_COST = 0.15, REBRAND_LOSS = 0.1;
const bs = (b: Business) => b.bayi as BayiState | undefined;

/** Bayi uygunluğu: sektör eşleşmesi, işletme seviyesi (küçük işletme), marka/ortak/holding/franchise çakışması yok, kadro tam, yeterli serbest nakit. */
export function blockers(s: GameState, b: Business, br: BayiBrand): string[] {
  const out: string[] = []; if (b.type !== br.sector) out.push(`Bu marka yalnız ${SECTOR_MAP[br.sector].name} işletmesine bayilik verir`);
  if (b.level > br.maxLevel) out.push(`İşletme seviyesi en çok ${br.maxLevel} olmalı (bayilik küçük işletme içindir)`); if (bs(b)) out.push("Zaten bir bayilik sözleşmesi var"); if (b.fr || b.brand || b.hold || b.co) out.push("Markalı/franchise/ortak/holding işletmesi bayi olamaz");
  if (b.staff < SECTOR_MAP[b.type].minStaff) out.push("Önce minimum kadroyu tamamla"); if (br.fee > freeCash(s)) out.push("Yetersiz serbest nakit"); return out;
}
export function signBayi(s: GameState, uid: string, brandId: string): R {
  const br = BAYI_MAP[brandId], n = structuredClone(s), b = biz(n, uid); if (!br || !b) return fail("Marka/işletme bulunamadı"); const bl = blockers(s, b, br); if (bl.length) return fail(bl[0]);
  n.money = money(n.money - br.fee); b.invested += br.fee; b.bayi = { id: br.id, since: n.day, until: n.day + br.termDays, viol: 0, paid: 0, fee: br.fee } satisfies BayiState;
  return { ok: true, s: n, msg: `${br.name} bayiliği başladı (${br.termDays} gün). Marka tedarik hattından indirimli alım yapabilirsin` };
}
/** Erken çıkış: kalan sürenin oranında giriş ücretinin %25'i ceza; süre bitince cezasız. Stok ve işletme sende kalır. */
export function exitCost(s: GameState, b: Business): number { const x = bs(b); if (!x) return 0; const term = x.until - x.since, left = Math.max(0, x.until - s.day); return money(x.fee * EXIT_FRACTION * (term > 0 ? left / term : 0)); }
export function exitBayi(s: GameState, uid: string): R {
  const n = structuredClone(s), b = biz(n, uid); if (!b || !bs(b)) return fail("Bayilik sözleşmesi yok"); const c = exitCost(n, b); if (c > freeCash(n)) return fail("Cezai şart için yetersiz serbest nakit");
  n.money = money(n.money - c); delete b.bayi; return { ok: true, s: n, msg: c > 0 ? `Sözleşme feshedildi (ceza ${c.toLocaleString("tr-TR")} TL)` : "Sözleşme sona erdi" };
}
/** Yenileme: son 30 günde, giriş ücretinin %20'si ile süre yeniden uzar. */
export function renewBayi(s: GameState, uid: string): R {
  const n = structuredClone(s), b = biz(n, uid), x = b && bs(b); if (!b || !x) return fail("Bayilik sözleşmesi yok"); const br = BAYI_MAP[x.id]; if (x.until - n.day > 30) return fail("Yenileme son 30 günde yapılır");
  const c = money(br.fee * RENEW_FRACTION); if (c > freeCash(n)) return fail("Yetersiz serbest nakit"); n.money = money(n.money - c); x.until = Math.max(x.until, n.day) + br.termDays; x.viol = 0; x.fee = br.fee; return { ok: true, s: n, msg: "Sözleşme yenilendi" };
}
// ---------- ekonomi bağları ----------
export const active = (s: GameState, b: Business) => { const x = bs(b); return !!x && x.until >= s.day; };
/** Talep çarpanı: marka tanınırlığı (rec). Mevcut sözleşme kalite ihlalinde (viol ≥ 3) yarıya iner; devir (rebrand) sırasında müşteri kaybı. */
export function bayiMult(b: Business, day: number): number { const x = bs(b); let m = 1; if (x && x.until >= day) m += BAYI_MAP[x.id].rec * (x.viol >= 3 ? 0.5 : 1); const rb = b.rebrand as { until: number } | undefined; if (rb && rb.until > day) m *= 1 - REBRAND_LOSS; return m; }
/** Brüt cironun royalty'si (nakit gider; economy.advance'da gider ve %25 marj yolundan geçer). */
export function royalty(b: Business, day: number, grossDt: number): number { const x = bs(b); if (!x || x.until < day) return 0; const r = money(grossDt * BAYI_MAP[x.id].royalty); x.paid = money(x.paid + r); return r; }
export const supplyDisc = (b: Business) => { const x = bs(b); return x ? BAYI_MAP[x.id].disc : 0; };
/** Günlük kalite standardı ve süre kontrolü: memnuniyet < minScore günleri ihlal sayar; BREACH_DAYS ihlalde sözleşme feshedilir (ceza = giriş ücretinin %20'si, nakitle sınırlı); süre dolunca sözleşme sona erer. */
export function bayiStep(s: GameState, dt: number) {
  const end = Math.floor(s.day + dt) - 1;
  for (const b of s.businesses) {
    const x = bs(b); const rb = b.rebrand as { until: number; } | undefined;
    if (rb && rb.until <= s.day + dt) { delete b.rebrand; if (s.brand) b.brand = true; }
    if (!x) continue; const last = (x as any).chk ?? Math.floor(s.day) - 1; if (end <= last) continue; (x as any).chk = end;
    if (x.until < s.day + dt) { delete b.bayi; continue; }
    const br = BAYI_MAP[x.id]; if (!br) { delete b.bayi; continue; }
    const S = RV.score(s, b), days = Math.min(end - last, 30);
    if (S < br.minScore) x.viol += days; else x.viol = Math.max(0, x.viol - days);
    if (x.viol >= BREACH_DAYS) { const pen = Math.min(money(x.fee * 0.2), Math.max(0, s.money)); s.money = money(s.money - pen); delete b.bayi; }
  }
}
/** Bayilikten kendi markaya geçiş: marka sahibi olmalı; devir bedeli işletme değerinin %15'i; 30 gün sürer (bu sürede talep −%10); sözleşme bu anda biter (süre dolmadıysa erken çıkış cezası). */
export function convertToOwnBrand(s: GameState, uid: string): R {
  if (!s.brand) return fail("Önce kendi markanı kur"); const n = structuredClone(s), b = biz(n, uid); if (!b || !bs(b)) return fail("Bayilik sözleşmesi yok");
  const cost = money(E.businessValue(b) * REBRAND_COST + exitCost(n, b)); if (cost > freeCash(n)) return fail(`Devir için ${cost.toLocaleString("tr-TR")} TL serbest nakit gerekli`);
  n.money = money(n.money - cost); delete b.bayi; b.rebrand = { until: n.day + REBRAND_DAYS }; b.invested += cost; return { ok: true, s: n, msg: `Markalaşma başladı (${REBRAND_DAYS} gün, ${cost.toLocaleString("tr-TR")} TL)` };
}

// ---------- kendi marka: şartlar, profil, değerleme ----------
export const OWN = { minLevel: 15, cost: 250_000, minHistoryDays: 30, minRating: 4.0, minReviews: RV.MIN_PUBLIC, reserve: 100_000 };
/** Kendi marka kurma şartları: seviye, gerçek işletme geçmişi (≥30 oyun günü ve kâr), yeterli yorum sayısı ve puan, sermaye. */
export function ownBrandBlockers(s: GameState): string[] {
  const out: string[] = [], lvl = E.playerLevel(s.xp); if (lvl < OWN.minLevel) out.push(`Seviye ${OWN.minLevel} gerekli (şu an ${lvl})`);
  const old = s.businesses.filter((b) => s.day - b.founded >= OWN.minHistoryDays && b.totalEarned > 0); if (!old.length) out.push(`En az ${OWN.minHistoryDays} gündür kâr eden bir işletme gerekli`);
  const good = s.businesses.filter((b) => RV.reviewCount(b) >= OWN.minReviews && RV.rating(b) >= OWN.minRating); if (!good.length) out.push(`En az ${OWN.minReviews} yorum ve ${OWN.minRating}★ puanlı bir işletme gerekli`);
  if (s.money < OWN.cost + OWN.reserve) out.push(`Sermaye: ${(OWN.cost + OWN.reserve).toLocaleString("tr-TR")} TL gerekli`); return out;
}
export const PACKS = ["Standart", "Premium", "Çevre dostu"] as const;
export const FAMILIES = ["Gıda", "İçecek", "Giyim", "Elektronik", "Hizmet", "Karma"] as const;
export interface BrandProfile { sector: string; pack: string; family: string; quality: number }
export function setBrandProfile(s: GameState, p: BrandProfile): R {
  if (!s.brand) return fail("Önce marka kur"); if (!s.businesses.some((b) => b.type === p.sector)) return fail("Marka sektörü, sahip olduğun bir işletme türü olmalı");
  if (!PACKS.includes(p.pack as any) || !FAMILIES.includes(p.family as any)) return fail("Geçersiz ambalaj/ürün ailesi"); if (!Number.isInteger(p.quality) || p.quality < 1 || p.quality > 5) return fail("Kalite 1–5");
  const n = structuredClone(s); (n.brand as any).prof = { ...p }; return { ok: true, s: n, msg: "Marka profili güncellendi" };
}
/** Marka kalite standardı: kalite seviyesi bayilere uygulanan asgari memnuniyeti belirler (40 + 8×kalite). */
export const brandMinScore = (s: GameState) => 40 + 8 * (((s.brand as any)?.prof?.quality as number | undefined) ?? 2);
/** Muhafazakâr marka değeri (yalnız bilgi): bağlı şubelerin son verisinden net kâr × 120 gün, puan çarpanı (puan/4, 0.5–1.1), işletme değerlerinin %10 üst sınırı. Nakit değildir, net servete/kredi teminatına/sıralamaya GİRMEZ. */
export function valuation(s: GameState): number {
  const linked = s.businesses.filter((b) => b.brand); if (!linked.length) return 0; const net = linked.reduce((a, b) => a + Math.max(0, E.netPerDay(b, s.day, s.unpaid, 1)), 0), r = linked.reduce((a, b) => a + RV.rating(b), 0) / linked.length;
  const cap = 0.1 * linked.reduce((a, b) => a + E.businessValue(b), 0); return Math.floor(Math.min(net * 120 * Math.min(1.1, Math.max(0.5, r / 4)), cap));
}
/** Marka sayfası verisi: kendi markam + bayiliklerim. Bayi sayısı yalnız sunucudaki aktif sözleşmelerden gelir (satın alınamaz). */
export function page(s: GameState) {
  const mine = s.brand ? { name: s.brand.name, code: s.brand.code, since: s.brand.since, value: valuation(s), linked: s.businesses.filter((b) => b.brand).length, minScore: brandMinScore(s), prof: (s.brand as any).prof as BrandProfile | undefined, rating: (() => { const l = s.businesses.filter((b) => b.brand); return l.length ? l.reduce((a, b) => a + RV.rating(b), 0) / l.length : 0; })() } : null;
  const fr = s.businesses.filter((b) => bs(b)).map((b) => { const x = bs(b)!, br = BAYI_MAP[x.id]; return { uid: b.uid, name: b.name, brand: br.name, left: Math.max(0, Math.round(x.until - s.day)), viol: x.viol, paid: x.paid, exit: exitCost(s, b), score: RV.score(s, b), minScore: br.minScore }; });
  return { mine, franchises: fr };
}
