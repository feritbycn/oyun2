import { CONFIG, LEAGUES, MAX_LEVEL, SECTOR_MAP, STAR_MULT, STAR_REQ, type LeagueDef, type SectorDef } from "./data";
import { CITY_MAP, cityFx, competitionMult } from "./cities";
import { countryOfCity, entryCheck } from "./world";
import { chainStep } from "./production";
import { effStaff, workforceStep, stations } from "./workforce";
import { onlineStep, onlineTake, onShare } from "./delivery";
import { revMult, reviewStep } from "./reviews";
import { estateStep, costCatchUp } from "./estate";
import { factoryStep } from "./factory";
import { bayiMult, royalty as bayiRoyalty, bayiStep } from "./bayi";
import { brandBonus, ceoBonus, frCommission, coCommission } from "./brand";
import { marginSplit } from "./margin";
import { eventMult, dividendStep, propStep, luxStep, lifeWorth } from "./life";
import { bankStep, debtOf, depositsTotal } from "./bank";
import { syncBank } from "./bankops";
import { stockValue, tradeStep } from "./trade";
import { ECON, award, bump, playerLevel, claimQuest, questProg } from "./xp";
import type { Business, Worker, GameState, OfflineReport, TaskState } from "./types";

export type Result<T = GameState> = { ok: true; s: T; msg?: string } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const clone = <T,>(x: T): T => structuredClone(x);

export function newGame(name = "Patron", now = Date.now()): GameState {
  return {
    v: 1, ev: 2, tv: 2, name, created: now, playSec: 0, money: CONFIG.startCash, diamonds: CONFIG.startDiamonds, xp: 0, day: 0, lastReal: now,
    businesses: [], unpaid: 0, ledger: [], tasks: TASKS.map((t) => ({ id: t.id, done: false, claimed: false })),
    netWorthPeak: CONFIG.startCash, seq: 1, theme: "dark", sound: true, offlineCapHours: CONFIG.offlineCapHours,
    stats: { collected: 0, upgrades: 0, hired: 0 },
  };
}

// ---------- seviye / xp ----------
export { xpForLevel, playerLevel } from "./xp";

// ---------- hesaplamalar ----------
const hash = (str: string) => { let h = 0; for (const c of str) h = (h * 31 + c.charCodeAt(0)) % 1000; return h; };
export function marketFactor(day: number, sec: SectorDef): number {
  const d = Math.floor(day), h = hash(sec.id);
  const noise = sec.volatility * Math.sin(d * 1.7 + h) * Math.cos(d * 0.37 + h * 0.1);
  const season = sec.season * Math.sin((2 * Math.PI * d) / 365 + h);
  return Math.max(0.4, 1 + noise + season);
}
/** Aşama 9: işe alım sınırı yapay değildir; makine/hat/vardiya ile büyür. */
export const hireCap = (b: Business) => Math.max(staffCap(b), stations(b));
export const staffCap = (b: Business) => SECTOR_MAP[b.type].minStaff + 1 + Math.floor(b.level / 12);
/** Personel kalite çarpanı: yıldız ve seviye verimi artırır. Genel işçi (1★, Sv1) = 1. */
export const SPEC = { q: 0.10, pay: 0.15, minStars: 2, chance: 0.4, trainMaxLevel: (stars: number) => Math.min(60, 10 + stars * 12), trainCostMult: 0.4 };
export const workerQ = (w: Worker) => (1 + 0.12 * (w.stars - 1) + 0.004 * (w.level - 1)) * (w.spec ? 1 + SPEC.q : 1);
/** Maaş/işe alma çarpanı: yıldız ve seviyeye göre fiyat artar. */
export const workerPay = (w: Pick<Worker, "stars" | "level"> & { spec?: boolean }) => (1 + 0.45 * (w.stars - 1)) * (1 + 0.012 * (w.level - 1)) * (w.spec ? 1 + SPEC.pay : 1);
export function avgQ(b: Business): number {
  const crew = b.crew ?? [], n = Math.max(b.staff, crew.length);
  if (n === 0) return 1;
  return (crew.reduce((a, w) => a + workerQ(w), 0) + Math.max(0, n - crew.length)) / n;
}
export function staffEff(b: Business): number {
  const min = SECTOR_MAP[b.type].minStaff;
  const st = effStaff(b); if (st < min) return (0.15 + 0.35 * (st / min)) * Math.min(1.3, avgQ(b));
  return (1 + 0.12 * (st - min)) * avgQ(b);
}
export function satisfaction(b: Business, unpaid = 0): number {
  const min = SECTOR_MAP[b.type].minStaff;
  const es = effStaff(b), extra = Math.max(-1, Math.min(3, es - min));      // boştaki (istasyonsuz) personel memnuniyeti artırmaz
  let s = 60 + 10 * extra + b.stars * 3;
  if (es < min) s -= 20;
  if (unpaid > 0) s -= 15;
  return Math.max(0, Math.min(100, s));
}
/** Aynı ilde aynı sektörden kaç işletme var (rekabet için). Anahtar: "il:sektör". */
export type CompMap = Map<string, number>;
export function compMap(s: GameState): CompMap {
  const m: CompMap = new Map();
  for (const b of s.businesses) if (!b.paused) { const k = `${b.city ?? 0}:${b.type}`; m.set(k, (m.get(k) ?? 0) + 1); }
  return m;
}
export const compOf = (m: CompMap | undefined, b: Business) => {
  const fx = cityFx(b.city ?? 0, b.type);
  return m ? competitionMult(m.get(`${b.city ?? 0}:${b.type}`) ?? 1, fx.comp) : 1;
};
/** Seviye çarpanı: doğrusal (1 + (seviye−1)×0,08). Üstel büyüme yok. */
export const levelMult = (lvl: number) => 1 + (lvl - 1) * 0.08;
/** Gelir bileşenleri: temel×seviye; yıldız×personel bonusu ortak üst sınırla (ECON.bonusCap) sınırlanır; eksik personel ceza olarak ayrı. */
export function revenueParts(b: Business) {
  const sec = SECTOR_MAP[b.type], min = sec.minStaff;
  const core = sec.revPerDay * ECON.revMult * (ECON.sectorMult[b.type] ?? 1) * levelMult(b.level);
  const st = effStaff(b), staffPen = st < min ? (0.15 + 0.35 * (st / min)) * Math.min(1.3, avgQ(b)) : 1;
  const staffBonus = st >= min ? (1 + 0.12 * (st - min)) * avgQ(b) : 1;
  const raw = STAR_MULT[b.stars] * staffBonus;
  return { core, levelMult: levelMult(b.level), starMult: STAR_MULT[b.stars], staffBonus, bonus: Math.min(ECON.bonusCap, raw), capped: raw > ECON.bonusCap, staffPen };
}
/** Ekipman: seviye başına +%5 kapasite/ciro, +%4 bakım/enerji gideri. Satın alma bina seviyesi 3×(ekipman+1) ister. */
export const EQUIP_MAX = 5;
export const equipOf = (b: Business) => Math.min(EQUIP_MAX, Math.max(0, b.equip ?? 0));
export const equipCost = (b: Business): number | null => equipOf(b) >= EQUIP_MAX ? null : Math.round(setupCost(b.type, b.city ?? 0) * 0.25 * Math.pow(1 + equipOf(b), 1.6));
export function equipBlockers(s: GameState, b: Business): string[] {
  const out: string[] = []; const c = equipCost(b);
  if (c === null) return ["Ekipman en üst seviyede"];
  if (b.level < 3 * (equipOf(b) + 1)) out.push(`İşletme seviyesi ${3 * (equipOf(b) + 1)} gerekli`);
  if (b.staff < SECTOR_MAP[b.type].minStaff) out.push("Önce minimum kadroyu tamamla");
  if (s.money < c) out.push("Yetersiz nakit");
  return out;
}
export function upgradeEquip(s: GameState, uid: string): Result {
  const b0 = s.businesses.find((b) => b.uid === uid); if (!b0) return fail("İşletme bulunamadı");
  const bl = equipBlockers(s, b0); if (bl.length) return fail(bl[0]);
  const cost = equipCost(b0)!; const n = clone(s); const b = find(n, uid)!;
  n.money -= cost; b.equip = equipOf(b) + 1; b.invested += cost; award(n, 10 + 5 * b.equip); bump(n, "upg");
  return { ok: true, s: updateTasks(n), msg: `Ekipman ${b.equip}. seviye` };
}
export function grossPerDay(b: Business, day: number, unpaid = 0, comp = 1): number {
  if (b.paused) return 0;
  const sec = SECTOR_MAP[b.type]; const fx = cityFx(b.city ?? 0, b.type);
  const grow = 1 + Math.min(3, day / 365) * fx.growth;
  const sat = 0.7 + (0.5 * satisfaction(b, unpaid)) / 100;
  const rp = revenueParts(b);
  return rp.core * rp.bonus * rp.staffPen * (1 + 0.05 * equipOf(b)) * sat * marketFactor(day, sec) * (unpaid > 0 ? 0.9 : 1) * fx.rev * grow * comp * revMult(b) * bayiMult(b, day);      // Aşama 10: yorum/puan talep çarpanı (Bayesian, yumuşak bantlar)
}
/** Bilet (müşteri başı) fiyatı; seviye ve yıldızla büyür. */
const TICKET: Record<string, number> = { cay: 12, manav: 35, bakkal: 30, aksesuar: 90, yikama: 60, eticaret: 120, kafe: 45, tamir: 150, restoran: 110, market: 70, fastfood: 90, telefon: 180, galeri: 300, kiralama: 900, akaryakit: 400, luxgaleri: 1500, otel: 2500, avm: 150, araba: 20000 };
export const ticketOf = (b: Business) => (TICKET[b.type] ?? SECTOR_MAP[b.type]?.ticket ?? 50) * (1 + 0.02 * (b.level - 1)) * (1 + 0.08 * (b.stars - 1));   // müşteri sayısı ≈ ciro / bilet (seviyeyle doğrusal büyür)
/** Günde karşılanan müşteri sayısı (gerçek gelirden türetilir). */
export const servedPerDay = (b: Business, day: number, unpaid = 0, comp = 1) => grossPerDay(b, day, unpaid, comp) / ticketOf(b);
/** Binanın tam kadroyla karşılayabileceği müşteri/gün: seviye ve personel kapasitesiyle büyür. */
export function capacityPerDay(b: Business, day: number): number {
  const full: Business = { ...b, staff: staffCap(b) };
  return Math.max(1, grossPerDay(full, day, 0) / ticketOf(b));
}
/** Bina görünümü: seviye arttıkça kat sayısı artar (1 katlı başlar). */
export const floorsOf = (level: number, stars = 1) => Math.min(8, 1 + Math.floor((level - 1) / 8) + Math.floor((stars - 1) / 2));
export function opexPerDay(b: Business): number {
  const sec = SECTOR_MAP[b.type];
  /* Kiralık işletmede kira ayrıca faturalanır (sunucu); eski gider payındaki kira kısmı çift sayılmasın diye düşülür. */
  const rentCut = b.lease ? 1 - leaseRentShare(b.type) : 1;
  return rentCut * sec.opexPerDay * ECON.opexMult * (1 + 0.04 * equipOf(b)) * levelMult(b.level) * (1 + 0.05 * (b.stars - 1)) * cityFx(b.city ?? 0, b.type).opex;
}
export const ROLE_PAY: Record<string, number> = { kasiyer: 0.95, satis: 1, garson: 0.9, asci: 1.2, mutfak: 0.9, temizlik: 0.85, online: 1, paket: 0.9, kurye: 0.95, depo: 0.9, isci: 0.9, kalite: 1.15, operator: 1.2, muhendis: 1.7, bakim: 1.1, amir: 1.4, yonetici: 1.8 };   // workforce.ROLES.pay ile aynı (döngüsel import olmasın diye burada)
export const SHIFT_PAYM: Record<number, number> = { 1: 1, 2: 1.1, 3: 1.25 };
export const wageOf = (b: Business) => CONFIG.workerSalary * ECON.wageMult * cityFx(b.city ?? 0, b.type).wage;
/** Aylık toplam maaş: ayrıntılı personel kendi yıldız/seviyesine göre, kalanlar genel işçi. */
export function monthlyPay(b: Business): number {
  const crew = b.crew ?? [], base = wageOf(b);
  const coh = b.coh ?? []; let cn = 0, cp = 0; for (const c of coh) { cn += c.n; cp += c.n * workerPay({ stars: c.stars, level: c.lvl }) * (ROLE_PAY[c.role] ?? 1); }
  return (crew.reduce((a, w) => a + base * workerPay(w), 0) + cp * base + Math.max(0, b.staff - crew.length - cn) * base) * (SHIFT_PAYM[Math.min(3, Math.max(1, b.shifts ?? 1))] ?? 1);
}
export const salaryPerDay = (b: Business) => monthlyPay(b) / CONFIG.payCycleDays;
export const netPerDay = (b: Business, day: number, unpaid = 0, comp = 1) => grossPerDay(b, day, unpaid, comp) - (b.paused ? pausedCost(b) : opexPerDay(b)) - salaryPerDay(b);
/** Faaliyeti durdurulan işletme: gelir yok; kira+bakım giderinin %40'ı devam eder (açıkça gösterilir). */
export const pausedCost = (b: Business) => opexPerDay(b) * 0.4;
export const businessValue = (b: Business) => Math.round(b.invested * 0.85);
export const setupCost = (type: string, city: number) => Math.round(SECTOR_MAP[type].cost * cityFx(city, type).setup);
/** Geliştirme maliyeti = temel × (1 + seviye/10)^2,2 (temel = kuruluş maliyetinin %35'i). */
export const upgradeCost = (b: Business) => Math.round(setupCost(b.type, b.city ?? 0) * 0.35 * ECON.upgradeMult * Math.pow(1 + b.level / 10, 2.2));
export function starCost(b: Business): number | null {
  const r = STAR_REQ[b.stars + 1];
  return r ? Math.round(setupCost(b.type, b.city ?? 0) * r.costMult) : null;
}
export function starBlockers(s: GameState, b: Business): string[] {
  const r = STAR_REQ[b.stars + 1];
  if (!r) return ["En yüksek yıldız (Efsanevi sınıf özel başarı gerektirir; sonraki aşama)"];
  const out: string[] = [];
  if (b.level < r.level) out.push(`Seviye ${r.level} gerekli (şu an ${b.level})`);
  const sat = satisfaction(b, s.unpaid);
  if (sat < r.sat) out.push(`Müşteri memnuniyeti %${r.sat} gerekli (şu an %${sat})`);
  const need = SECTOR_MAP[b.type].minStaff + r.extraStaff;
  if (b.staff < need) out.push(`${need} personel gerekli (şu an ${b.staff})`);
  return out;
}
export const payroll = (s: GameState) => s.businesses.reduce((a, b) => a + monthlyPay(b), 0);
export function netWorth(s: GameState): number {
  return Math.floor(s.money + (s.holding?.cash ?? 0) + lifeWorth(s) + s.businesses.reduce((a, b) => a + businessValue(b) + stockValue(b), 0) - s.unpaid + depositsTotal(s) - debtOf(s));
}
export function leagueOf(worth: number): LeagueDef {
  let l = LEAGUES[0];
  for (const x of LEAGUES) if (worth >= x.min) l = x;
  return l;
}
export function nextLeague(worth: number): LeagueDef | null {
  return LEAGUES.find((l) => l.min > worth) ?? null;
}
/** Geri dönüş (gün): kuruluş + asgari kadro işe alımı ÷ gerçek net (gelir − gider − maaş), seviye 1, tam kadro. */
export function paybackDays(sec: SectorDef): number {
  const b = { uid: "_", type: sec.id, level: 1, stars: 1, staff: sec.minStaff, city: 1, crew: [] } as unknown as Business;
  const net = netPerDay(b, 0, 0, 1);
  return net > 0 ? Math.ceil((sec.cost + sec.minStaff * CONFIG.workerHire) / net) : Infinity;
}
export function problems(s: GameState, b: Business): string[] {
  const sec = SECTOR_MAP[b.type], out: string[] = [];
  if (b.staff < sec.minStaff) out.push(`Personel eksik (${b.staff}/${sec.minStaff}): üretim yavaş`);
  if (s.unpaid > 0) out.push("Ödenmemiş maaş: verimlilik ve memnuniyet düşük");
  const cap = capacityPerDay(b, s.day);
  if (b.staff < staffCap(b) && servedPerDay(b, s.day, s.unpaid) < cap * 0.8 && b.staff >= sec.minStaff) out.push("Kapasite boş: personel alırsan daha çok müşteri karşılanır");
  if (netPerDay(b, s.day, s.unpaid) < 0) out.push("Bu işletme zarar ediyor");
  return out;
}

// ---------- zaman ilerletme ----------
function logDay(s: GameState, day: number, patch: Partial<{ income: number; salary: number; opex: number; collected: number; bal: number }>) {
  let e = s.ledger[s.ledger.length - 1];
  if (!e || e.day !== day) {
    e = { day, income: 0, salary: 0, opex: 0, collected: 0 };
    s.ledger.push(e);
    if (s.ledger.length > 400) s.ledger.shift();
  }
  e.income += patch.income ?? 0; e.salary += patch.salary ?? 0; e.opex += patch.opex ?? 0; e.collected += patch.collected ?? 0; if (patch.bal) e.bal = (e.bal ?? 0) + patch.bal;
}

/** days oyun günü ilerletir. Net gelir her zaman doğrudan kasaya akar (Topla gerekmez). */
/** Kişisel zorunlu gider: genel merkez/muhasebe/sigorta aidatı = sahip olunan işletme değerinin günlük %0,01'i. İlk 7 gerçek gün (2016 oyun günü) muaf; işletme yoksa 0 (çifte kesinti yok: işletme giderleri ayrı). */
export const HQ_RATE = 0.0001, HQ_GRACE_DAYS = 7 * 86400 / CONFIG.dayRealSec;
export function hqFeePerDay(s: GameState): number {
  if (s.day < HQ_GRACE_DAYS || s.businesses.length === 0) return 0;
  return s.businesses.reduce((a, b) => a + businessValue(b), 0) * HQ_RATE;
}

/** Gider dökümü (ciro − net = toplam gider). Maaş gerçek tahakkuktur; kalan gider sektör sınıfına göre dağıtılır. Hepsi sanal oyun parasıdır. */
export const EXPENSE_LABELS: Record<string, string> = { cogs: "Hammadde / satılan mal", wage: "Maaş", rent: "Kira", tax: "Vergi ve harçlar", energy: "Enerji ve bakım", logistics: "Lojistik", lease: "Kira (kiralık mekân)", bal: "İşletme dengeleme katkısı (oyun içi sink)" };
/** Toplam giderin payları (örnek: 1.000 TL ciro, %25 marj → 750 gider: 300 mal, 200 maaş, 100 kira, 75 vergi, 50 enerji, 25 lojistik). */
/** Eski gider karışımındaki kira payı (işletme dışı kalemler arasında); kiralık işletmede bu pay ayrı fatura olduğu için düşülür. */
export const leaseRentShare = (type: string) => { const m = EXPENSE_MIX[MIX_OF[type] ?? "default"], n = Object.entries(m).filter(([k]) => k !== "wage").reduce((a, [, w]) => a + w, 0); return (m.rent ?? 0) / n; };
export const EXPENSE_MIX: Record<string, Record<string, number>> = {
  default: { cogs: 0.4, wage: 4 / 15, rent: 2 / 15, tax: 0.1, energy: 1 / 15, logistics: 1 / 30 },
  hizmet: { cogs: 0.15, wage: 0.4, rent: 0.15, tax: 0.1, energy: 0.12, logistics: 0.08 },
  agir: { cogs: 0.3, wage: 0.2, rent: 0.1, tax: 0.1, energy: 0.2, logistics: 0.1 },
};
const MIX_OF: Record<string, string> = { yikama: "hizmet", tamir: "hizmet", kiralama: "agir", akaryakit: "agir", otel: "agir", avm: "agir", araba: "agir" };
export function splitExpenses(revenue: number, margin: number, mix = EXPENSE_MIX.default): { key: string; amount: number }[] {
  const total = revenue * (1 - margin);
  return Object.entries(mix).map(([key, w]) => ({ key, amount: total * w }));
}
export function expenseBreakdown(b: Business, day: number, unpaid = 0, comp = 1) {
  const gross = grossPerDay(b, day, unpaid, comp), opex = Math.min(gross, opexPerDay(b)), wage = salaryPerDay(b);
  const mix = { ...(EXPENSE_MIX[MIX_OF[b.type] ?? "default"]) }; delete (mix as any).wage;
  const wsum = Object.values(mix).reduce((a, x) => a + x, 0);
  const items = [{ key: "wage", amount: wage }, ...Object.entries(mix).map(([key, w]) => ({ key, amount: (opex * w) / wsum }))];
  if (b.lease?.rent) items.push({ key: "lease", amount: b.lease.rent / CONFIG.payCycleDays });
  const mg = marginSplit(gross, items.reduce((a, x) => a + x.amount, 0));
  if (mg.Edenge > 0) items.push({ key: "bal", amount: mg.Edenge });
  const expense = items.reduce((a, x) => a + x.amount, 0);
  return { gross, items: items.map((x) => ({ ...x, label: EXPENSE_LABELS[x.key] })), expense, net: gross - expense, margin: gross > 0 ? (gross - expense) / gross : 0, balance: mg.Edenge };
}
/** Merhametli kurtarma: işletmesi ve yeterli nakdi olmayan oyuncu kilitlenmez. En çok 3 kez, aralarında 1 gerçek gün. */
export const RESCUE = { amount: 10000, max: 3, gapDays: Math.round(86400 / CONFIG.dayRealSec) };
export function rescueEligible(s: GameState): boolean {
  return s.businesses.length === 0 && s.money < 6000 && (s.rescue?.n ?? 0) < RESCUE.max && s.day - (s.rescue?.at ?? -1e9) >= RESCUE.gapDays;
}
export function rescue(s: GameState): Result {
  if (!rescueEligible(s)) return fail("Şu an destek şartlarını karşılamıyorsun");
  const n = clone(s); n.money += RESCUE.amount; n.rescue = { n: (s.rescue?.n ?? 0) + 1, at: s.day }; return { ok: true, s: n, msg: `Başlangıç desteği: +${RESCUE.amount}` };
}
export function advance(s: GameState, days: number): { revenue: number; opex: number; salary: number } {
  const tot = { revenue: 0, opex: 0, salary: 0 };
  let remaining = days, guard = 0;
  while (remaining > 1e-9 && guard++ < 100000) {
    let dt = Math.min(remaining, Math.floor(s.day) + 1 - s.day);
    if (dt < 1e-9) dt = Math.min(remaining, 1);
    const dayIdx = Math.floor(s.day);
    const boost = (s.boostUntil ?? 0) > s.day ? 2 : 1;
    const cm = compMap(s);
    onlineStep(s, dt); reviewStep(s, dt); bayiStep(s, dt); estateStep(s, dt);                         // Aşama 9: online sipariş/kurye akışı (teslim geliri ve araç gideri aşağıda aynı %25 marj yolundan geçer)
    for (const b of s.businesses) {
      const olt = onlineTake(b);
      const base = grossPerDay(b, s.day, s.unpaid, compOf(cm, b)) * dt * eventMult(s.day, b.type, b.city ?? 0) * (1 - onShare(b));      // Aşama 10: olay etkisi (±%15 tavan)
      let ox = (b.paused ? pausedCost(b) * dt : Math.min(base, opexPerDay(b) * dt)) * ((s.costCutUntil ?? 0) > s.day ? 0.75 : 1) + olt.cost;
      // Gelir artırıcı yalnız BAZ net kârın ek payıdır (ciroyu ikiye katlayıp gideri sabit bırakmaz → kâr 5 kata çıkmaz).
      const ctl = s.ctl && b.city === s.ctl.city && s.lastReal < s.ctl.until ? Math.min(0.05, s.ctl.pct) : 0;       // Aşama 13: şehir hâkimiyeti bonusu (en çok %5, yığılmaz)
      const bonus = (boost > 1 ? Math.max(0, base - ox) * (boost - 1) : 0) + (ctl > 0 ? Math.max(0, base - ox) * ctl : 0);
      const bm = (b.brand ? brandBonus(s) : 0) + ceoBonus(s, b);      // marka/CEO bonusu: küçük ve sınırlı (Aşama 8)
      const gross = Math.max(0, base * (1 + bm) + bonus + olt.rev);
      ox += bayiRoyalty(b, s.day, gross);                                  // Aşama 11: bayilik royalty'si nakit gider; %25 marj yolundan geçer
      // Aşama 4 (20 aşama): %25 kesin net marj. E = tahakkuk eden işletme gideri + günlük maaş tahakkuku (+ kiralıksa kira tahakkuku); fazlası dengeleme katkısı (sink).
      const Eacc = ox + salaryPerDay(b) * dt + (b.lease?.rent ? (b.lease.rent / CONFIG.payCycleDays) * dt : 0);
      const mg = marginSplit(gross, Eacc), edenge = Math.min(mg.Edenge, Math.max(0, gross - ox));
      if (edenge > 0) { s.bal = (s.bal ?? 0) + edenge; logDay(s, dayIdx, { bal: edenge }); }
      const net0 = gross - ox - edenge;
      const fc0 = frCommission(s, b, net0), cc = coCommission(s, b, net0 - fc0), fc = fc0 + cc, net = net0 - fc;            // franchise komisyonu ve ortak şirket payı yalnız net kârdan
      tot.revenue += gross; tot.opex += ox + fc;
      logDay(s, dayIdx, { income: gross, opex: ox + fc, collected: net });
      if (b.hold && s.holding) s.holding.cash += net; else s.money += net;      // iştirak: net kasası holdinge akar
      b.totalEarned += net; b.pending = 0;
      const grossNB = Math.max(0, base * (1 + bm) + olt.rev), edNB = Math.min(marginSplit(grossNB, Eacc).Edenge, Math.max(0, grossNB - ox)), coreNet = grossNB - ox - edNB - fc;      // baz net (bonussuz, %25 sınırlı)
      s.core = (s.core ?? 0) + coreNet; { const k = String(b.city ?? 0), c = (s.coreC = s.coreC ?? {}); c[k] = (c[k] ?? 0) + coreNet; }          // Aşama 12: sıralama için yalnız BAZ net kâr (reklam/boost ek kısmı hariç)
      const tr = tradeStep(s, b, dt); if (tr) { s.core = (s.core ?? 0) + tr; s.money += tr; tot.revenue += tr; logDay(s, dayIdx, { income: tr, collected: tr }); }
      if (net > 0) bump(s, "earn", net);
    }
    if (s.brand) s.brand.ad *= Math.pow(0.97, dt);
    if (s.holding?.ceo) { const w = Math.min(s.holding.cash, s.businesses.filter((b) => b.hold).reduce((a, b) => a + businessValue(b), 0) * 0.00005 * dt); s.holding.cash -= w; tot.opex += w; }
    { const fx = factoryStep(s, dt); if (fx > 0) { tot.opex += fx; logDay(s, dayIdx, { opex: fx }); } }
    { const lost = workforceStep(s, dt, (b, d) => grossPerDay(b, d, s.unpaid, 1)); if (lost > 0) { tot.opex += lost; logDay(s, dayIdx, { opex: lost }); } }
    const chOut = { eq: 0 }; const sv = chainStep(s, dt, (b) => opexPerDay(b), chOut); if (sv > 0) logDay(s, dayIdx, { collected: sv }); if (chOut.eq > 0) { tot.opex += chOut.eq; logDay(s, dayIdx, { opex: chOut.eq }); }
    dividendStep(s, dt); propStep(s, dt); luxStep(s, dt);               // Aşama 10: temettü, kira/gider, lüks bakım (nakitle sınırlı)
    const hq = Math.min(hqFeePerDay(s) * dt, Math.max(0, s.money));          // genel merkez aidatı: nakitle sınırlı, borç yaratmaz
    if (hq > 0) { s.money -= hq; tot.opex += hq; logDay(s, dayIdx, { opex: hq }); }
    const before = Math.floor(s.day / CONFIG.payCycleDays);
    s.day += dt;
    remaining -= dt;
    if (Math.floor(s.day / CONFIG.payCycleDays) > before) {
      const pr = payroll(s);
      if (pr > 0) {
        const due = pr + s.unpaid;
        const pay = Math.min(due, Math.max(0, s.money));
        s.money -= pay;
        s.unpaid = Math.min(due - pay, pr * 2); // en fazla 2 aylık borç birikir; servet yok olmaz
        tot.salary += pay;
        logDay(s, Math.floor(s.day), { salary: pay });
      }
    }
    bankStep(s);
  }
  return tot;
}

/** Aşama 9 · TIME_V2 geçişi (V1: 300 sn/gün → V2: 1800 sn/gün). Oyun günü cinsinden saklanan her şey (para, kira, borç, vade, XP) AYNEN kalır; yalnız yolda olan geri sayımlar (yükseltme, üretim işi, boost) kalan GERÇEK süreyi koruyacak biçimde ölçeklenir: kimse söz verilenden uzun beklemez, hiçbir şey anında bitmez. Bir kez çalışır (tv=2). */
export const TIME_V1_SEC = 300;
export function timeV2(n: GameState): void {
  if ((n.tv ?? 1) >= 2) return; const f = TIME_V1_SEC / CONFIG.dayRealSec, d = n.day, sc = (u: number) => u > d ? d + (u - d) * f : u;
  if (n.boostUntil !== undefined) n.boostUntil = sc(n.boostUntil); if (n.costCutUntil !== undefined) n.costCutUntil = sc(n.costCutUntil);
  for (const b of n.businesses) for (const j of b.jobs ?? []) j.end = sc(j.end);
  const e = (n as any).est as import("./estate").EState | undefined; if (e) { for (const h of e.homes) if (h.up) h.up.until = sc(h.up.until); if (e.gar?.up) e.gar.up.until = sc(e.gar.up.until); }
  n.tv = 2;
}
/** Gerçek zamanlı ilerleme (oyun açıkken). */
export function tick(s: GameState, realSec: number): GameState {
  const n = clone(s); timeV2(n);
  advance(n, realSec / CONFIG.dayRealSec);
  n.playSec = (n.playSec ?? 0) + realSec;
  n.lastReal += realSec * 1000;
  syncBank(n);
  n.netWorthPeak = Math.max(n.netWorthPeak, netWorth(n));
  return updateTasks(n);
}

/** Uygulama açılışında: kapalı kalınan süreyi uygular. Saat geri alınırsa kazanç yok. */
export function applyOffline(s: GameState, now: number): { s: GameState; report: OfflineReport | null } {
  const n = clone(s); timeV2(n);
  const elapsed = Math.max(0, (now - n.lastReal) / 1000);
  n.lastReal = Math.max(now, n.lastReal);
  if (elapsed < 60) return { s: n, report: null };
  if (n.businesses.length === 0 && !(n.bank && n.bank.loans.length)) { costCatchUp(n, elapsed, CONFIG.dayRealSec); return { s: n, report: null }; }      // gelir yok; zorunlu ev/araç giderleri yine işlenir
  const sec = Math.min(elapsed, Math.min(n.offlineCapHours, ECON.offlineCapHours) * 3600);
  const was = new Map(n.businesses.map((b) => [b.uid, b.totalEarned]));
  const bp0 = n.bank?.paidTotal ?? 0;
  const t = advance(n, sec / CONFIG.dayRealSec);
  const items = n.businesses.map((b) => ({ name: b.name, amount: b.totalEarned - (was.get(b.uid) ?? 0) }));
  const report: OfflineReport = { loanPaid: (n.bank?.paidTotal ?? 0) - bp0, seconds: sec, days: sec / CONFIG.dayRealSec, revenue: t.revenue, opex: t.opex, salary: t.salary, net: t.revenue - t.opex - t.salary, doubled: false, items };
  const cu = costCatchUp(n, elapsed - sec, CONFIG.dayRealSec); if (cu > 0) (report as any).costDays = cu;
  syncBank(n);
  return { s: updateTasks(n), report };
}
/** Demo reklam: çevrimdışı rapor başına bir kez SABİT ödül (altın). Kazancı katlamaz; kazanç büyüdükçe ödül büyümez. */
export function doubleOffline(s: GameState, r: OfflineReport): Result<{ s: GameState; r: OfflineReport }> {
  if (r.doubled) return fail("Bu ödül zaten alındı");
  const n = clone(s); n.diamonds += AD_GOLD;
  return { ok: true, s: { s: n, r: { ...r, doubled: true } } };
}

// ---------- eylemler ----------
/** Kurulumdan önce tahmin: 1. seviye, minimum personel, ortalama talep, rekabetsiz. */
export function projection(typeId: string, city: number) {
  const sec = SECTOR_MAP[typeId], fx = cityFx(city, typeId);
  const gross = sec.revPerDay * fx.rev, opex = sec.opexPerDay * fx.opex;
  const wage = CONFIG.workerSalary * fx.wage, salary = (sec.minStaff * wage) / CONFIG.payCycleDays;
  const setup = setupCost(typeId, city), hire = sec.minStaff * CONFIG.workerHire;
  const net = gross - opex - salary;
  return { gross, opex, salary, net, setup, hire, firstMonthSalary: sec.minStaff * wage, minCapital: setup + hire + sec.minStaff * wage, payback: net > 0 ? Math.ceil((setup + hire) / net) : Infinity };
}
export function branchName(s: GameState, typeId: string, city: number): string {
  const sec = SECTOR_MAP[typeId], n = s.businesses.filter((b) => b.type === typeId && b.city === city).length + 1;
  return `${sec.name} – ${CITY_MAP[city]?.name ?? "?"} ${n}. Şube`;
}
/** İşletme kurma: il ZORUNLU. Aynı ilde aynı türden sınırsız şube açılabilir (yalnızca para, seviye ve rekabet sınırlar). */
/** Seviyeye bağlı işletme sayısı sınırı (ucuz şube yığarak katlanmayı önler; mevcut işletmeler etkilenmez). */
export const maxBusinesses = (lvl: number) => 3 + Math.floor(lvl * 0.8);
export function buyBusiness(s: GameState, typeId: string, city: number, name?: string): Result {
  const sec = SECTOR_MAP[typeId];
  if (!sec) return fail("Bilinmeyen sektör");
  if (!CITY_MAP[city]) return fail("Önce işletmenin açılacağı ili seçin");
  const need = ECON.unlock[typeId] ?? sec.reqLevel;
  if (playerLevel(s.xp) < need) return fail(`Oyuncu seviyesi ${need} gerekli`);
  if (s.businesses.length >= maxBusinesses(playerLevel(s.xp))) return fail(`Bu seviyede en fazla ${maxBusinesses(playerLevel(s.xp))} işletme açabilirsin; seviye atla`);
  const ent = entryCheck(s, playerLevel(s.xp), countryOfCity(city).id);
  if (!ent.ok) return fail(`${countryOfCity(city).name}: ${ent.reasons.join(", ")}`);
  const cost = setupCost(typeId, city) + (countryOfCity(city).id !== "TR" && !s.businesses.some((b) => b.city && countryOfCity(b.city).id === countryOfCity(city).id) ? countryOfCity(city).entryFee : 0);
  if (s.money < cost) return fail("Yetersiz nakit");
  const n = clone(s);
  n.money -= cost;
  const cleaned = (name ?? "").trim().slice(0, 40);
  n.businesses.push({
    uid: `b${n.seq++}`, type: typeId, city, name: cleaned || branchName(s, typeId, city), level: 1, stars: 1,
    staff: s.businesses.length === 0 ? 1 : 0, pending: 0, founded: Math.floor(n.day), invested: cost, totalEarned: 0,   // ilk işletmede 1 yıldızlı personel ücretsiz işe alınır (maaşı normal işler)
  });
  if (!n.hq) n.hq = city;
  const seen = (n.seen = n.seen ?? { sec: [], city: [] });
  if (!seen.first) { seen.first = true; award(n, 100, false); }
  if (!seen.sec.includes(typeId)) { seen.sec.push(typeId); award(n, 150, false); }          // yeni sektör: ilk kez
  if (!seen.city.includes(city)) { seen.city.push(city); award(n, 100, false); }           // yeni şehir: ilk kez
  return { ok: true, s: updateTasks(n), msg: "İşletme kuruldu" };
}
/** Eski kayıtlardaki ilsiz işletmeye ücretsiz ve tek seferlik il seçimi. */
export function assignCity(s: GameState, uid: string, city: number): Result {
  const b0 = s.businesses.find((b) => b.uid === uid);
  if (!b0) return fail("İşletme bulunamadı");
  if (b0.city) return fail("Bu işletmenin ili zaten seçilmiş (tek seferlik hak kullanıldı)");
  if (!CITY_MAP[city]) return fail("Geçersiz il");
  const n = clone(s); const b = find(n, uid)!; b.city = city;
  if (!n.hq) n.hq = city;
  return { ok: true, s: n, msg: `${CITY_MAP[city].name} seçildi` };
}
export const cityless = (s: GameState) => s.businesses.filter((b) => !b.city);
export function setHq(s: GameState, city: number): Result {
  if (!CITY_MAP[city]) return fail("Geçersiz il");
  const n = clone(s); n.hq = city; return { ok: true, s: n, msg: "Genel merkez güncellendi" };
}
/** Faaliyeti durdur / yeniden başlat. */
export function setPaused(s: GameState, uid: string, paused: boolean): Result {
  const b0 = s.businesses.find((b) => b.uid === uid);
  if (!b0) return fail("İşletme bulunamadı");
  const n = clone(s); find(n, uid)!.paused = paused;
  return { ok: true, s: n, msg: paused ? "Faaliyet durduruldu" : "Faaliyet yeniden başladı" };
}
export interface CityStats { count: number; staff: number; value: number; gross: number; expense: number; net: number; byType: Record<string, number> }
export function cityStats(s: GameState, city: number): CityStats {
  const cm = compMap(s), r: CityStats = { count: 0, staff: 0, value: 0, gross: 0, expense: 0, net: 0, byType: {} };
  for (const b of s.businesses) {
    if (b.city !== city) continue;
    const g = grossPerDay(b, s.day, s.unpaid, compOf(cm, b)), x = (b.paused ? pausedCost(b) : opexPerDay(b)) + salaryPerDay(b);
    r.count++; r.staff += b.staff; r.value += businessValue(b); r.gross += g; r.expense += x; r.net += g - x;
    r.byType[b.type] = (r.byType[b.type] ?? 0) + 1;
  }
  return r;
}
const find = (n: GameState, uid: string) => n.businesses.find((b) => b.uid === uid);

// ---------- personel piyasası ----------
const JOBS: Record<string, string[]> = {
  cay: ["Çaycı", "Garson", "Kasiyer"], manav: ["Tezgâhtar", "Kasiyer", "Reyon sorumlusu"], bakkal: ["Tezgâhtar", "Kasiyer", "Depocu"],
  aksesuar: ["Satış danışmanı", "Teknisyen", "Kasiyer"], yikama: ["Yıkama görevlisi", "Cilacı", "Kasiyer"], eticaret: ["Paketleme elemanı", "Müşteri temsilcisi", "Depocu"],
  kafe: ["Barista", "Garson", "Kasiyer"], tamir: ["Tamir ustası", "Elektrikçi", "Kaportacı"], restoran: ["Aşçı", "Garson", "Kasiyer"], market: ["Reyon görevlisi", "Kasiyer", "Depocu"],
};
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const sh = (str: string) => { let h = 7; for (const c of str) h = (h * 33 + c.charCodeAt(0)) >>> 0; return h; };
export const STAR_SPREAD = [1, 1, 2, 2, 3, 3, 3, 4, 4, 5];
/** İşletme için 10 aday: 1–5 yıldız, farklı seviye; aynı sayaç = aynı adaylar. */
export function candidates(s: GameState, uid: string): Worker[] {
  const b = s.businesses.find((x) => x.uid === uid); if (!b) return [];
  const taken = new Set(s.businesses.flatMap((x) => (x.crew ?? []).map((w) => w.id)));
  const r = rng(sh(`${uid}:${s.market ?? 0}`)), jobs = JOBS[b.type] ?? ["Çalışan"], out: Worker[] = [];
  STAR_SPREAD.forEach((stars, i) => {
    const level = Math.min(60, 1 + (stars - 1) * 8 + Math.floor(r() * 8));
    const id = `w${sh(`${uid}:${s.market ?? 0}:${i}`).toString(36)}`;
    const role = SECTOR_MAP[b.type]?.role, spec = !!role && stars >= SPEC.minStars && r() < SPEC.chance;      // uzman rol: yalnız ≥2★ ve sektörün rolü varsa
    const job = spec ? role! : jobs[Math.floor(r() * jobs.length)];
    if (!taken.has(id)) out.push(spec ? { id, stars, level, job, spec: true } : { id, stars, level, job });
  });
  return out;
}
export const hireFee = (b: Business, w: Pick<Worker, "stars" | "level"> & { spec?: boolean }) => Math.round(CONFIG.workerHire * workerPay(w) * cityFx(b.city ?? 0, b.type).wage);
export const workerMonthly = (b: Business, w: Pick<Worker, "stars" | "level"> & { spec?: boolean }) => Math.round(wageOf(b) * workerPay(w));
export const REFRESH_COST = 500;
export function refreshMarket(s: GameState): Result {
  if (s.money < REFRESH_COST) return fail("Yetersiz nakit");
  const n = clone(s); n.money -= REFRESH_COST; n.market = (n.market ?? 0) + 1; return { ok: true, s: n, msg: "Yeni adaylar geldi" };
}
export function hireWorker(s: GameState, uid: string, workerId: string): Result {
  const b0 = s.businesses.find((b) => b.uid === uid);
  if (!b0) return fail("İşletme bulunamadı");
  if (b0.staff >= hireCap(b0)) return fail("Personel kapasitesi dolu (makine/hat/vardiya ekleyin veya işletmeyi geliştirin)");
  const w = candidates(s, uid).find((x) => x.id === workerId);
  if (!w) return fail("Aday artık müsait değil");
  const fee = hireFee(b0, w);
  if (s.money < fee) return fail("Yetersiz nakit");
  const n = clone(s), b = find(n, uid)!;
  n.money -= fee; b.crew = [...(b.crew ?? []), w]; b.staff++;
  n.stats.hired++; award(n, 5 + w.stars * 2); bump(n, "hire");
  return { ok: true, s: updateTasks(n), msg: `${w.stars}★ ${w.job} işe alındı` };
}
/** Personel eğitimi: seviye +1 (tavan: yıldıza bağlı), ücret = işe alım bedelinin %40'ı. */
export function trainWorker(s: GameState, uid: string, workerId: string): Result {
  const b0 = s.businesses.find((b) => b.uid === uid), w0 = b0?.crew?.find((w) => w.id === workerId); if (!b0 || !w0) return fail("Personel bulunamadı");
  if (w0.level >= SPEC.trainMaxLevel(w0.stars)) return fail(`Bu personelin eğitim tavanı Sv ${SPEC.trainMaxLevel(w0.stars)} (yıldız arttıkça yükselir)`);
  const cost = Math.round(hireFee(b0, w0) * SPEC.trainCostMult); if (s.money < cost) return fail("Yetersiz nakit");
  const n = clone(s), w = find(n, uid)!.crew!.find((x) => x.id === workerId)!; n.money -= cost; w.level++; award(n, 2);
  return { ok: true, s: n, msg: `${w.job} eğitildi: Sv ${w.level} (-${cost})` };
}
/** Hızlı işe alım (genel işçi, 1★). Geriye uyumluluk ve testler için. */
export function hire(s: GameState, uid: string): Result {
  const b0 = s.businesses.find((b) => b.uid === uid);
  if (!b0) return fail("İşletme bulunamadı");
  if (b0.staff >= hireCap(b0)) return fail("Personel kapasitesi dolu (makine/hat/vardiya ekleyin veya işletmeyi geliştirin)");
  const fee = hireFee(b0, { stars: 1, level: 1 });
  if (s.money < fee) return fail("Yetersiz nakit");
  const n = clone(s); const b = find(n, uid)!;
  n.money -= fee; b.staff++; n.stats.hired++; award(n, 5); bump(n, "hire");
  return { ok: true, s: updateTasks(n), msg: "Personel işe alındı" };
}
/** workerId verilirse o kişi, yoksa genel işçi (yoksa son kişi) çıkarılır. */
export function fire(s: GameState, uid: string, workerId?: string): Result {
  const b0 = s.businesses.find((b) => b.uid === uid);
  if (!b0 || b0.staff <= 0) return fail("Çıkarılacak personel yok");
  const n = clone(s), b = find(n, uid)!, crew = b.crew ?? [];
  if (workerId) { if (!crew.some((w) => w.id === workerId)) return fail("Personel bulunamadı"); b.crew = crew.filter((w) => w.id !== workerId); }
  else if (b.staff > crew.length + (b.coh ?? []).reduce((a, c) => a + c.n, 0)) { /* genel işçi */ }
  else if (!crew.length) return fail("Toplu gruptan çıkarmak için 'Toplu yönetim' kullan");
  else b.crew = crew.slice(0, -1);
  b.staff--;
  return { ok: true, s: n, msg: "Personel işten çıkarıldı" };
}
/** Önemli seviye eşiklerinde şartlar. Ekipman/otomasyon sistemi henüz olmadığı için en yakın gerçek göstergelere (personel, yıldız, memnuniyet, kapasite) bağlanır. */
export function levelBlockers(s: GameState, b: Business): string[] {
  const n = b.level + 1, sec = SECTOR_MAP[b.type], out: string[] = [];
  if (n === 10 && b.staff < sec.minStaff + 1) out.push(`Seviye 10 için en az ${sec.minStaff + 1} personel gerekli`);
  if (n === 20 && b.stars < 2) out.push("Seviye 20 için 2 yıldız gerekli (ekipman yatırımı yerine)");
  if (n === 30 && b.staff < staffCap(b)) out.push("Seviye 30 için kadronun tam dolu olması gerekli (genişleme)");
  if (n === 40 && satisfaction(b, s.unpaid) < 70) out.push("Seviye 40 için memnuniyet %70 gerekli");
  if (n === 50 && !(b.crew ?? []).some((w) => w.stars >= 4)) out.push("Seviye 50 için 4★+ uzman personel gerekli");
  if (n === 75 && b.stars < 4) out.push("Seviye 75 için 4 yıldız gerekli (otomasyon yerine)");
  if (n === 100 && b.stars < 5) out.push("Seviye 100 için 5 yıldız (prestij) gerekli");
  return out;
}
export function upgrade(s: GameState, uid: string): Result {
  const b0 = s.businesses.find((b) => b.uid === uid);
  if (!b0) return fail("İşletme bulunamadı");
  if (b0.level >= MAX_LEVEL) return fail("En yüksek seviye");
  const lb = levelBlockers(s, b0); if (lb.length) return fail(lb[0]);
  const cost = upgradeCost(b0);
  if (s.money < cost) return fail("Yetersiz nakit");
  const n = clone(s); const b = find(n, uid)!;
  n.money -= cost; b.level++; b.invested += cost; n.stats.upgrades++; award(n, Math.min(30, 10 + Math.floor(b.level / 5))); bump(n, "upg");
  return { ok: true, s: updateTasks(n), msg: `Seviye ${b.level}` };
}
export function upgradeStar(s: GameState, uid: string): Result {
  const b0 = s.businesses.find((b) => b.uid === uid);
  if (!b0) return fail("İşletme bulunamadı");
  const bl = starBlockers(s, b0);
  if (bl.length) return fail(bl[0]);
  const cost = starCost(b0)!;
  if (s.money < cost) return fail("Yetersiz nakit");
  const n = clone(s); const b = find(n, uid)!;
  n.money -= cost; b.stars++; b.invested += cost; award(n, 20 + 10 * b.stars); bump(n, "upg"); bump(n, "star");
  return { ok: true, s: updateTasks(n), msg: `${b.stars} yıldız oldu` };
}
// ---------- reklam ödülleri (DEMO sağlayıcı: gerçek AdMob bağlı değil) ----------
export const AD = { dailyLimit: 6, cooldownSec: 45, boostRealMin: 10 };
const dayKey = (ms: number) => new Date(ms + 3 * 3600_000).toISOString().slice(0, 10);
export function adStatus(s: GameState, now: number) {
  const a = s.ads && s.ads.day === dayKey(now) ? s.ads : { day: dayKey(now), count: 0, lastAt: s.ads?.lastAt ?? 0, total: s.ads?.total ?? 0 };
  const wait = Math.max(0, Math.ceil((a.lastAt + AD.cooldownSec * 1000 - now) / 1000));
  return { left: Math.max(0, AD.dailyLimit - a.count), wait, boostLeftSec: Math.max(0, ((s.boostUntil ?? 0) - s.day) * CONFIG.dayRealSec) };
}
/** Reklam izleyince nakit: o anki net gelirin ~10 oyun günü kadarı (en az 1.000 ₺). */
/** Reklam parası SABİT (kazançla büyümez): hızlı kasmayı önler. */
export const AD_CASH = 2000;
export function adCashReward(_s: GameState): number { return AD_CASH; }
export function adGateOpen(s: GameState, now: number) { return adGate(s, now); }
export function adMarkOpen(n: GameState, now: number) { adMark(n, now); }
function adGate(s: GameState, now: number): string | null {
  const st = adStatus(s, now);
  if (st.left <= 0) return "Bugünkü reklam hakkın bitti";
  if (st.wait > 0) return `${st.wait} sn sonra tekrar izleyebilirsin`;
  return null;
}
function adMark(n: GameState, now: number) {
  const cur = n.ads && n.ads.day === dayKey(now) ? n.ads : { day: dayKey(now), count: 0, lastAt: 0, total: n.ads?.total ?? 0 };
  n.ads = { day: cur.day, count: cur.count + 1, lastAt: now, total: cur.total + 1 };
}
export function adReward(s: GameState, now: number): Result & { amount?: number } {
  const g = adGate(s, now); if (g) return fail(g);
  const n = clone(s), amt = adCashReward(s);
  n.money += amt; adMark(n, now);
  return { ok: true, s: n, msg: `+${amt}`, amount: amt };
}
export const AD_GOLD = 5;
export function adGold(s: GameState, now: number): Result {
  const g = adGate(s, now); if (g) return fail(g);
  const n = clone(s); n.diamonds += AD_GOLD; adMark(n, now);
  return { ok: true, s: n, msg: `+${AD_GOLD} altın` };
}
/** Gelir ×2 (reklam ve mağaza ortak): süre uzatılabilir ama toplam kalan süre 30 gerçek dakikayı geçemez; üst üste katlanmaz. */
export const BOOST_MAX_MIN = 30;
export const capBoost = (n: GameState, until: number) => Math.min(until, n.day + BOOST_MAX_MIN * (60 / CONFIG.dayRealSec));
export function adBoost(s: GameState, now: number): Result {
  const g = adGate(s, now); if (g) return fail(g);
  if (s.businesses.length === 0) return fail("Önce bir işletme kur");
  const n = clone(s);
  n.boostUntil = capBoost(n, Math.max(n.boostUntil ?? 0, n.day) + AD.boostRealMin * (60 / CONFIG.dayRealSec));
  adMark(n, now);
  return { ok: true, s: n, msg: `Gelir ×2 · ${AD.boostRealMin} dk` };
}
export function sell(s: GameState, uid: string): Result {
  const b0 = s.businesses.find((b) => b.uid === uid);
  if (!b0) return fail("İşletme bulunamadı");
  if (b0.co) return fail("Ortak şirket işletmesi satılamaz: önce ortaklığı feshet");
  const n = clone(s);
  n.money += businessValue(b0);
  n.businesses = n.businesses.filter((b) => b.uid !== uid);
  return { ok: true, s: n, msg: "İşletme satıldı" };
}
export function rename(s: GameState, uid: string, name: string): Result {
  const clean = name.trim().slice(0, 28);
  if (!clean) return fail("İsim boş olamaz");
  const n = clone(s); const b = find(n, uid);
  if (!b) return fail("İşletme bulunamadı");
  b.name = clean; return { ok: true, s: n };
}

// ---------- görevler ----------
export interface TaskDef { id: string; title: string; hint: string; reward: number; check: (s: GameState) => boolean }
export const TASKS: TaskDef[] = [
  { id: "buy1", title: "İlk işletmeni kur", hint: "İşletmeler sekmesinden bir işletme satın al.", reward: 500, check: (s) => s.businesses.length >= 1 },
  { id: "hire1", title: "İlk personelini işe al", hint: "İşletme kartına dokun → Personel işe al.", reward: 500, check: (s) => s.stats.hired >= 1 },
  { id: "collect1", title: "İlk kazancını elde et", hint: "Gelir otomatik kasana akar; bir işletme kurup bekle.", reward: 500, check: (s) => s.businesses.some((b) => b.totalEarned > 0) },
  { id: "upgrade1", title: "İşletmeni geliştir", hint: "İşletme detayında Seviye yükselt.", reward: 1000, check: (s) => s.stats.upgrades >= 1 },
  { id: "buy2", title: "İkinci işletmeni kur", hint: "Farklı sektörlere yatırım yap.", reward: 1500, check: (s) => s.businesses.length >= 2 },
  { id: "league", title: "Esnaf ligine yüksel", hint: "Net servetini 25.000 ₺'ye çıkar.", reward: 2000, check: (s) => netWorth(s) >= 25_000 },
];
export function updateTasks(n: GameState): GameState {
  n.tasks = TASKS.map((t) => {
    const cur: TaskState = n.tasks.find((x) => x.id === t.id) ?? { id: t.id, done: false, claimed: false };
    return { ...cur, done: cur.done || t.check(n) };
  });
  return n;
}
export function claimTask(s: GameState, id: string): Result {
  const t = s.tasks.find((x) => x.id === id), def = TASKS.find((x) => x.id === id);
  if (!t || !def) return fail("Görev yok");
  if (!t.done) return fail("Görev tamamlanmadı");
  if (t.claimed) return fail("Ödül zaten alındı");
  const n = clone(s); n.money += def.reward; n.tasks.find((x) => x.id === id)!.claimed = true; award(n, 20 + Math.min(30, def.reward >= 5000 ? 30 : 20), false);
  return { ok: true, s: n, msg: `+${def.reward}` };
}

/** Eski kayıtları yeni modele taşır: birikmiş gelir kasaya eklenir. */
export function migrate(s: GameState): GameState {
  const n = clone(s); timeV2(n);
  for (const b of n.businesses) if (b.pending > 0) { n.money += b.pending; b.totalEarned += b.pending; b.pending = 0; }
  if ((n.ev ?? 1) < 2) {
    // Ekonomi dengeleme (sürüm 2): işletme ve para korunur; XP kilometre taşlarından yeniden hesaplanır, işletme değeri yeni maliyet formülüyle sınırlanır.
    const oldXp = n.xp, sec = [...new Set(n.businesses.map((b) => b.type))], city = [...new Set(n.businesses.map((b) => b.city ?? 0).filter(Boolean))];
    n.seen = { sec, city, first: n.businesses.length > 0 };
    n.xp = (n.businesses.length ? 100 : 0) + 150 * sec.length + 100 * city.length + 30 * n.tasks.filter((x) => x.claimed).length;
    let capped = 0;
    for (const b of n.businesses) {
      let fair = setupCost(b.type, b.city ?? 0);
      for (let l = 1; l < b.level; l++) fair += upgradeCost({ ...b, level: l });
      for (let k = 2; k <= b.stars; k++) fair += Math.round(setupCost(b.type, b.city ?? 0) * (STAR_REQ[k]?.costMult ?? 0));
      if (b.invested > fair) { capped += b.invested - fair; b.invested = fair; }
    }
    n.ev = 2;
    n.econNote = `Ekonomi dengelendi: gelir artık seviyeyle doğrusal artıyor, 1 oyun günü = ${CONFIG.dayRealSec / 60} gerçek dakika. XP ${Math.round(oldXp).toLocaleString("tr-TR")} → ${Math.round(n.xp).toLocaleString("tr-TR")} (kilometre taşlarından yeniden hesaplandı). İşletmelerin, paran ve borçların korundu${capped > 0 ? `; işletme değerlerinden ${Math.round(capped).toLocaleString("tr-TR")} TL fazlalık yeni maliyet formülüne göre düzeltildi` : ""}.`;
  }
  return n;
}
export function incomeSummary(s: GameState) {
  const day = Math.floor(s.day);
  const cm = compMap(s);
  const gross = s.businesses.reduce((a, b) => a + grossPerDay(b, s.day, s.unpaid, compOf(cm, b)), 0);
  const exp = s.businesses.reduce((a, b) => a + (b.paused ? pausedCost(b) : opexPerDay(b)) + salaryPerDay(b), 0);
  return { dailyIncome: gross, dailyExpense: exp, monthlyNet: (gross - exp) * 30, day };
}

// ---------- mağaza (altın ile) ----------
export interface ShopItem { id: string; name: string; desc: string; price: number }
export const SHOP: ShopItem[] = [
  { id: "boost30", name: "Gelir ×2 · 30 dk", desc: "Tüm işletmelerin cirosu 30 dakika iki katı.", price: 10 },
  { id: "supply30", name: "Toplu malzeme alımı · 30 dk", desc: "Hammadde, enerji ve kira gibi işletme giderleri 30 dakika %25 daha az.", price: 6 },
  { id: "cash", name: "Nakit paketi", desc: "Mevcut net gelirinin 30 oyun günü kadarı hemen kasana (en az 5.000 TL).", price: 8 },
  { id: "market", name: "Personel piyasasını yenile (tüm işletmeler)", desc: "Bütün işletmelerde 10 yeni aday.", price: 2 },
];
export function shopCash(s: GameState): number {
  const net = s.businesses.reduce((a, b) => a + Math.max(0, netPerDay(b, s.day, s.unpaid)), 0);
  return Math.max(5000, Math.round((net * 30) / 100) * 100);
}
export function buyShop(s: GameState, id: string): Result {
  const it = SHOP.find((x) => x.id === id);
  if (!it) return fail("Ürün yok");
  if (s.diamonds < it.price) return fail("Yetersiz altın");
  if ((id === "boost30" || id === "supply30") && s.businesses.length === 0) return fail("Önce bir işletme kur");
  const n = clone(s); n.diamonds -= it.price;
  const span = 30 * (60 / CONFIG.dayRealSec);
  if (id === "boost30") n.boostUntil = capBoost(n, Math.max(n.boostUntil ?? 0, n.day) + span);
  else if (id === "supply30") n.costCutUntil = Math.min(Math.max(n.costCutUntil ?? 0, n.day) + span, n.day + BOOST_MAX_MIN * (60 / CONFIG.dayRealSec));
  else if (id === "cash") n.money += shopCash(s);
  else if (id === "market") n.market = (n.market ?? 0) + 1;
  return { ok: true, s: n, msg: `${it.name} satın alındı` };
}
export const RENAME_COST = 30;
export function renamePlayer(s: GameState, name: string): Result {
  const clean = name.trim().replace(/\s+/g, " ");
  if (clean.length < 2 || clean.length > 18) return fail("Ad 2–18 karakter olmalı");
  if (!/^[\p{L}\p{N} ._-]+$/u.test(clean)) return fail("Adda yalnızca harf, rakam, boşluk . _ - kullanılabilir");
  if (clean === s.name) return fail("Ad zaten bu");
  if (s.diamonds < RENAME_COST) return fail(`Ad değiştirmek ${RENAME_COST} altın ister`);
  const n = clone(s); n.diamonds -= RENAME_COST; n.name = clean; n.renames = (n.renames ?? 0) + 1;
  return { ok: true, s: n, msg: "Ad değişti" };
}

// ---------- günlük giriş ödülü (hak sunucuda doğrulanır; burada yalnız ödül uygulanır) ----------
export const dailyCash = (s: GameState, days: number) => {
  const net = s.businesses.reduce((a, b) => a + Math.max(0, netPerDay(b, s.day, s.unpaid)), 0);
  return Math.max(500 * days, Math.round((net * days) / 100) * 100);
};
export function applyDaily(s: GameState, r: { gold: number; cashDays: number }): GameState {
  const n = clone(s); n.diamonds += r.gold; n.money += dailyCash(s, r.cashDays); return n;
}

/** Toplanabilir ödül sayısı (tamamlanmış ama alınmamış ilerleme görevleri + günlük/haftalık görevler). */
export function claimableCount(s: GameState): number {
  const q = (() => { try { return [...(s.q?.list ?? []), ...(s.q?.wk ? [s.q.wk] : [])].filter((x) => !x.claimed && questProg(s, x) >= x.target).length; } catch { return 0; } })();
  return s.tasks.filter((t) => t.done && !t.claimed).length + q;
}
/** Tümünü topla: her tamamlanmış ödül yalnız bir kez verilir. */
export function claimAll(s: GameState): Result {
  let n = s, cnt = 0;
  for (const t of s.tasks) if (t.done && !t.claimed) { const r = claimTask(n, t.id); if (r.ok) { n = r.s; cnt++; } }
  for (const x of [...(n.q?.list ?? []), ...(n.q?.wk ? [n.q.wk] : [])]) { const r = claimQuest(n, x.id); if (r.ok) { n = r.s; cnt++; } }
  return cnt ? { ok: true, s: n, msg: `${cnt} ödül toplandı` } : fail("Toplanacak ödül yok");
}
