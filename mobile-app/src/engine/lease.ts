/** 20 aşama / Aşama 3: kiralık mekânlar. Saf TS (sunucu ve istemci ortak). Tüm tutarlar TL (oyun parası); sunucu deftere kuruş olarak yazar.
 *  Kira mülkiyet vermez; kiralık mekân mal varlığına eklenmez. Rakamlar başlangıç simülasyon parametresidir, gerçek piyasa fiyatı değildir. */
import { SECTOR_MAP } from "./data";
import { CITY_MAP } from "./cities";
import { TIME_V2 } from "./calendar";

export interface PremiseTier { id: number; asset: string; name: string; areaM2: number; floors: number; rentMult: number; depositMonths: number; fitMult: number; staffCap: number; minLevel: number }
/** 8 mekân seviyesi (görseller: docs/assets20, P01–P08). */
export const TIERS: PremiseTier[] = [
  { id: 1, asset: "P01", name: "Küçük müstakil dükkân", areaM2: 25, floors: 1, rentMult: 1, depositMonths: 2, fitMult: 0.6, staffCap: 4, minLevel: 1 },
  { id: 2, asset: "P02", name: "Geniş modern dükkân", areaM2: 60, floors: 1, rentMult: 2.2, depositMonths: 2, fitMult: 0.9, staffCap: 10, minLevel: 5 },
  { id: 3, asset: "P03", name: "İki katlı ticari bina", areaM2: 140, floors: 2, rentMult: 5, depositMonths: 3, fitMult: 1.4, staffCap: 25, minLevel: 12 },
  { id: 4, asset: "P04", name: "Çok katlı iş merkezi", areaM2: 400, floors: 5, rentMult: 12, depositMonths: 3, fitMult: 2.2, staffCap: 80, minLevel: 20 },
  { id: 5, asset: "P05", name: "Premium ticaret merkezi", areaM2: 900, floors: 8, rentMult: 26, depositMonths: 4, fitMult: 3.5, staffCap: 200, minLevel: 30 },
  { id: 6, asset: "P06", name: "Cam lüks plaza", areaM2: 2000, floors: 18, rentMult: 55, depositMonths: 4, fitMult: 5.5, staffCap: 600, minLevel: 45 },
  { id: 7, asset: "P07", name: "İkiz prestij kule", areaM2: 5000, floors: 34, rentMult: 120, depositMonths: 5, fitMult: 9, staffCap: 2000, minLevel: 60 },
  { id: 8, asset: "P08", name: "Holding merkezi", areaM2: 12000, floors: 50, rentMult: 260, depositMonths: 6, fitMult: 15, staffCap: 6000, minLevel: 80 },
];
export const ZONES: Record<string, { name: string; mult: number }> = {
  standart: { name: "Standart", mult: 1 }, merkez: { name: "Merkez cadde", mult: 1.15 }, avm: { name: "Alışveriş merkezi", mult: 1.3 },
  sahil: { name: "Sahil", mult: 1.2 }, prestij: { name: "Prestijli semt", mult: 1.5 }, kirsal: { name: "Kırsal", mult: 0.75 },
};
/** Bölge ancak şehrin gerçek özelliğine uygunsa açılır (örn. sahil için turizm potansiyeli); uydurma bölge yok. */
export function zoneOk(city: number, zone: string): boolean {
  const c = CITY_MAP[city]; if (!c || !ZONES[zone]) return false;
  switch (zone) { case "avm": return c.size > 0.35; case "sahil": return c.tourism > 0.6; case "prestij": return c.size > 0.7 && c.trade > 0.6; case "kirsal": return c.size < 0.4; case "merkez": return c.size > 0.2; default: return true; }
}
/** Sektörün sığabileceği en büyük mekân (plaza 8 hiçbir sektörde zorunlu değil; küçük sektör kuleye sığmaz). */
export const tierCap = (sector: string): number => { const c = SECTOR_MAP[sector]?.cost ?? 0; return c < 5000 ? 2 : c < 50000 ? 4 : c < 500000 ? 6 : c < 5_000_000 ? 7 : 8; };
export const GAME = { monthDays: TIME_V2.daysPerMonth, yearDays: TIME_V2.daysPerYear };
export const LEASE_CFG = { inflBp: 800, raiseMinBp: 0, raiseMaxBp: 2000, growthShareBp: 2500, graceDays: 3, noticeDays: 7, maxOpenInvoices: 3 };
export type LeaseCfg = typeof LEASE_CFG;
const demandF = (city: number) => Math.min(1.25, Math.max(0.85, CITY_MAP[city]?.demand ?? 1));
/** Aylık kira = şehir tabanı × alan kademesi × sektör faktörü × bölge × talep. Şehir tabanı sektörün gider ölçeğine bağlıdır. */
export function monthlyRent(sector: string, city: number, tier: number, zone: string): number {
  const sec = SECTOR_MAP[sector], c = CITY_MAP[city], t = TIERS[tier - 1]; if (!sec || !c || !t || !ZONES[zone]) return NaN;
  return Math.round(Math.max(sec.opexPerDay, 40) * GAME.monthDays * 0.15 * c.rent * t.rentMult * ZONES[zone].mult * demandF(city));
}
export interface LeaseQuote { ok: boolean; reasons: string[]; rent: number; deposit: number; firstMonth: number; fit: number; licence: number; total: number; tier: PremiseTier | null; staffCap: number }
/** Teklif: ödenecek toplam = depozito + ilk ay + kurulum/ekipman + ruhsat. Depozito iade edilebilir bloke tutardır; mal varlığı sayılmaz (iade olunca nakde döner). */
export function quoteLease(sector: string, city: number, tier: number, zone: string, level: number): LeaseQuote {
  const reasons: string[] = [], t = TIERS[tier - 1], sec = SECTOR_MAP[sector];
  const no = (m: string) => ({ ok: false, reasons: [m], rent: 0, deposit: 0, firstMonth: 0, fit: 0, licence: 0, total: 0, tier: t ?? null, staffCap: 0 });
  if (!sec) return no("Bilinmeyen sektör"); if (!CITY_MAP[city]) return no("Geçersiz il"); if (!t) return no("Geçersiz mekân seviyesi"); if (!ZONES[zone]) return no("Geçersiz bölge");
  if (!zoneOk(city, zone)) reasons.push(`${ZONES[zone].name} bölgesi bu ilde yok`);
  if (tier > tierCap(sector)) reasons.push(`${sec.name} için en fazla ${TIERS[tierCap(sector) - 1].name} uygun`);
  if (level < t.minLevel) reasons.push(`Bu mekân için oyuncu seviyesi ${t.minLevel} gerekli`);
  const rent = monthlyRent(sector, city, tier, zone), fit = Math.round(sec.cost * CITY_MAP[city].setup * t.fitMult), licence = Math.round(fit * 0.05), deposit = rent * t.depositMonths;
  return { ok: reasons.length === 0, reasons, rent, deposit, firstMonth: rent, fit, licence, total: deposit + rent + fit + licence, tier: t, staffCap: t.staffCap };
}
/** Yıllık kira zammı: max(0, enflasyon + büyüme katkısı), sözleşme alt/üst sınırında. Veri yoksa yalnız enflasyon; reel büyüme ≤0 ise ceza yok (katkı 0). */
export function raisePct(infBp: number, realGrowth: number | null, cfg: LeaseCfg = LEASE_CFG): { bp: number; why: string } {
  const contrib = realGrowth === null ? 0 : Math.max(0, Math.round(realGrowth * 10000 * cfg.growthShareBp / 10000));
  const raw = Math.max(0, infBp + contrib), bp = Math.min(cfg.raiseMaxBp, Math.max(cfg.raiseMinBp, raw));
  const why = realGrowth === null ? `Enflasyon %${infBp / 100} (ilk yıl, ciro verisi yok)` : `Enflasyon %${infBp / 100} + reel ciro katkısı %${contrib / 100}`;
  return { bp, why: bp !== raw ? `${why}; sözleşme sınırı %${bp / 100}` : why };
}
export const applyRaise = (rent: number, bp: number) => Math.round((rent * (10000 + bp)) / 10000);
/** Reel büyüme: son 12 oyun ayı cirosu / önceki 12 ay, enflasyondan arındırılmış. Yeterli veri yoksa null. */
export function realGrowth(last12: number, prev12: number, infBp: number): number | null {
  if (!(prev12 > 0) || !(last12 >= 0)) return null; return (last12 / prev12) / (1 + infBp / 10000) - 1;
}
/** Kapatma uzlaşması: depozito − ödenmemiş fatura − hasar; iade tek sefer, negatife düşmez (fark oyuncunun borcudur, bakiyeyi eksiye düşürmez). */
export function settleClose(deposit: number, unpaid: number, damage: number): { refund: number; shortfall: number } {
  const net = deposit - unpaid - damage; return { refund: Math.max(0, net), shortfall: Math.max(0, -net) };
}
/** Taşınma/genişleme kuyruğu (gerçek dakika): sv 1–5: 5, 6–10: 15, 11–20: 30, 21–50: 60, 51+: 120. Ödemeyle atlanamaz. */
export const moveMinutes = (level: number) => (level <= 5 ? 5 : level <= 10 ? 15 : level <= 20 ? 30 : level <= 50 ? 60 : 120);
export interface MoveQuote extends LeaseQuote { moveCost: number; downMinutes: number; depositDiff: number; rentDiff: number; refundOld: number }
/** Taşınma önizlemesi: yeni kira/depozito/kurulum farkı + taşıma bedeli (%8 değer), eski depozito uzlaşması, kesinti süresi. */
export function quoteMove(sector: string, city: number, from: { tier: number; zone: string; rent: number; deposit: number; level: number; invested: number }, to: { tier: number; zone: string }, playerLevel: number, unpaid = 0): MoveQuote {
  const q = quoteLease(sector, city, to.tier, to.zone, playerLevel), moveCost = Math.round(from.invested * 0.08), st = settleClose(from.deposit, unpaid, 0);
  return { ...q, moveCost, downMinutes: moveMinutes(from.level), depositDiff: q.deposit - from.deposit, rentDiff: q.rent - from.rent, refundOld: st.refund, total: Math.max(0, q.deposit + q.fit + q.licence + moveCost - st.refund) };
}
