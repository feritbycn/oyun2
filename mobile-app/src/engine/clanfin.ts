/**
 * 20 aşama / Aşama 15: klan ekonomisi hesapları (saf; sunucu klan sistem durumuna uygular).
 * Klan kasası = klan oyun durumunun nakdi; kişisel bakiyeden ayrıdır. Varlıklar klana aittir, üyeye verilemez, kişisel servete girmez.
 */
import * as E from "./economy";
import * as RV from "./reviews";
import * as ES from "./estate";
import { MARGIN_CAP_BP } from "./margin";
import type { GameState } from "./types";

const r2 = (n: number) => Math.round(n * 100) / 100;
export const CLAN_CMDS = new Set(["upgrade", "upgradeEquip", "upgradeStar", "hire", "hireWorker", "trainWorker", "fire", "pause", "buyGoods", "startJob", "cancelJob", "sellGoods", "shipGoods", "orderGoods", "setReorder", "buyEquip", "sellEquip", "overhaulEquip", "bulkHire", "bulkFire", "setShifts", "trainCohort", "setOnline", "setAuto", "acceptOrder", "rejectOrder", "cancelOrder", "packOrder", "assignOrder", "refundOrder", "buyVehicle", "upgradeVehicle", "serviceVehicle", "sellVehicle", "addLine", "recallLot", "buyTruck", "serviceTruck", "sellTruck", "dispatch", "signBayi", "exitBayi", "renewBayi",
  "buyHome", "upgradeHome", "sellHome", "setResidence", "upgradeGarage", "buyCar", "buyCars", "serviceCar", "upgradeCar", "sellCar", "setFavCar", "setFavHome", "payEstateArrears", "acceptContract", "deliver", "cancelContract", "sell"]);
/** Her zaman iki yetkili onayı isteyen komutlar (mülk alım/satım/yükseltme, işletme satışı), tutardan bağımsız. */
export const ALWAYS_APPROVE = new Set(["upgradeGarage", "buyHome", "sellHome", "upgradeHome", "buyCar", "buyCars", "sellCar", "upgradeCar", "sell"]);

export interface ClanReport { balance: number; income: number; costs: number; net: number; rent: number; salary: number; assetCost: number; burn: number; runwayDays: number | null; insolvent: boolean; warnings: string[]; businesses: { uid: string; name: string; type: string; level: number; paused: boolean; gross: number; net: number; rating: number; reviews: number; lease: number }[] }
/** Günlük gelir-gider dengesi ve tahmin. Kira ve maaş giderleri dahil (net kâr %25 sınırı motorda uygulanır). runwayDays: net negatifse kasanın yetme süresi. */
export function report(s: GameState): ClanReport {
  const day = s.day; let income = 0, costs = 0, rent = 0, salary = 0; const biz = s.businesses.map((b) => { const g = b.paused ? 0 : E.grossPerDay(b, day, s.unpaid, 1), n0 = b.paused ? 0 : E.netPerDay(b, day, s.unpaid, 1), n = n0 > 0 ? Math.min(n0, g * MARGIN_CAP_BP / 10000) : n0, rn = (b.lease?.rent ?? 0) / 30, sl = E.monthlyPay(b) / 30; income += g; costs += Math.max(0, g - n); rent += rn; salary += sl; return { uid: b.uid, name: b.name, type: b.type, level: b.level, paused: !!b.paused, gross: r2(g), net: r2(n), rating: r2(RV.rating(b)), reviews: RV.reviewCount(b), lease: r2(b.lease?.rent ?? 0) }; });
  const assetCost = ES.monthlyCost(s) / 30, net = income - costs - assetCost, burn = Math.max(0, -net), runway = burn > 0 ? s.money / burn : null, w: string[] = [];
  const insolvent = (s.unpaid ?? 0) > 0 || (runway !== null && runway < 7) || s.money < 0; if ((s.unpaid ?? 0) > 0) w.push(`Ödenmemiş yükümlülük ${Math.round(s.unpaid)} TL: kasa yetersiz, işletmeler askıya alınabilir`); if (runway !== null && runway < 30) w.push(`Kasa ≈${Math.floor(runway)} gün yeter (günlük net ${Math.round(net)} TL)`);
  if (s.businesses.some((b) => b.paused)) w.push("Askıda işletme var (kira/gider ödenmedi veya elle durduruldu)"); if (ES.est(s).arrears > 0) w.push("Ev/araç gider borcu var");
  return { balance: r2(s.money), income: r2(income), costs: r2(costs), net: r2(net), rent: r2(rent), salary: r2(salary), assetCost: r2(assetCost), burn: r2(burn), runwayDays: runway === null ? null : Math.floor(runway), insolvent, warnings: w, businesses: biz };
}
export const PRESTIGE = { hq: 250, home: 150, car: 100, biz: 200, territory: 500, champ: 1000, bizMaxCount: 5, terrMax: 5, champWeeks: 4, minRating: 4.2, minReviews: 20, hqTier: 7 };
/** Klan prestiji: HQ (kira katmanı ≥7) bir kez; benzersiz ev modeli ve araç model/kademesi başına; nitelikli işletme (≥4.2★, ≥20 yorum; en çok 5); bölge ve geçmiş haftalık şampiyonluk dışarıdan gelir. Bağış/altın savaş/rank puanını doğrudan artırmaz. */
export function prestige(s: GameState, territories = 0, champWeeks = 0) {
  const P = PRESTIGE, e = ES.est(s), hq = s.businesses.some((b) => (b.lease?.tier ?? 0) >= P.hqTier) ? P.hq : 0, homes = new Set(e.homes.map((h) => h.model)).size * P.home, cars = new Set(e.cars.map((c) => `${c.fam}${c.tier}`)).size * P.car;
  const biz = Math.min(P.bizMaxCount, s.businesses.filter((b) => !b.paused && RV.reviewCount(b) >= P.minReviews && RV.rating(b) >= P.minRating).length) * P.biz, terr = Math.min(P.terrMax, Math.max(0, territories)) * P.territory, champ = Math.min(P.champWeeks, Math.max(0, champWeeks)) * P.champ;
  return { total: hq + homes + cars + biz + terr + champ, hq, homes, cars, biz, terr, champ };
}
