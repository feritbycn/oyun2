/**
 * 20 aşama / Aşama 8: toplu (cohort) personel, roller, vardiya, koordinasyon, iş istasyonu darboğazı, deterministik hata/kayıp.
 * Personel sayısında yapay tavan YOKTUR; istasyon/makine/koordinasyon sınırı fazla personeli "boşta" bırakır (gider artar, çıktı artmaz).
 * Çalışan sayısı ne olursa olsun durum O(kohort sayısı): 5000 işçi = birkaç satır. Hepsi OYUN KURGUSUdur.
 */
import * as E from "./economy";
import { CONFIG, SECTOR_MAP } from "./data";
import { cityFx } from "./cities";
import type { Business, GameState } from "./types";

type R = { ok: true; s: GameState; msg?: string } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const money = (n: number) => Math.round(n * 100) / 100;
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const biz = (n: GameState, uid: string) => n.businesses.find((b) => b.uid === uid);

export interface RoleDef { id: string; name: string; prod: number; pay: number; span: number; groups: string[] }
const ALL = ["Perakende", "Oto", "Sağlık", "Üretim", "Hizmet"];
/** prod: rol verimliliği · pay: ücret çarpanı · span: yönettiği kişi sayısı (amir/yönetici). */
export const ROLES: RoleDef[] = [
  { id: "kasiyer", name: "Kasiyer", prod: 1, pay: 0.95, span: 0, groups: ["Perakende"] },
  { id: "satis", name: "Satış danışmanı", prod: 1.05, pay: 1, span: 0, groups: ["Perakende", "Oto"] },
  { id: "garson", name: "Garson", prod: 1, pay: 0.9, span: 0, groups: ["Perakende"] },
  { id: "asci", name: "Aşçı", prod: 1.15, pay: 1.2, span: 0, groups: ["Perakende"] },
  { id: "mutfak", name: "Mutfak yardımcısı", prod: 0.9, pay: 0.9, span: 0, groups: ["Perakende"] },
  { id: "temizlik", name: "Temizlik", prod: 0.8, pay: 0.85, span: 0, groups: ALL },
  { id: "online", name: "Online sipariş sorumlusu", prod: 1, pay: 1, span: 0, groups: ["Perakende", "Hizmet"] },
  { id: "paket", name: "Paketleyici", prod: 0.95, pay: 0.9, span: 0, groups: ["Perakende", "Üretim"] },
  { id: "kurye", name: "Kurye", prod: 1, pay: 0.95, span: 0, groups: ["Perakende", "Hizmet"] },
  { id: "depo", name: "Depo görevlisi", prod: 0.95, pay: 0.9, span: 0, groups: ["Perakende", "Üretim", "Hizmet", "Oto"] },
  { id: "isci", name: "İşçi", prod: 0.9, pay: 0.9, span: 0, groups: ALL },
  { id: "kalite", name: "Kalite kontrol", prod: 1.1, pay: 1.15, span: 0, groups: ["Üretim", "Sağlık"] },
  { id: "operator", name: "Makine operatörü", prod: 1.2, pay: 1.2, span: 0, groups: ["Üretim", "Oto"] },
  { id: "muhendis", name: "Mühendis", prod: 1.5, pay: 1.7, span: 0, groups: ["Üretim", "Hizmet"] },
  { id: "bakim", name: "Bakım", prod: 1.1, pay: 1.1, span: 0, groups: ["Üretim", "Oto", "Hizmet"] },
  { id: "amir", name: "Vardiya amiri", prod: 1.3, pay: 1.4, span: 25, groups: ALL },
  { id: "sofor", name: "Şoför", prod: 1, pay: 1, span: 0, groups: ["Üretim", "Perakende", "Hizmet", "Oto"] },
  { id: "yonetici", name: "Yönetici", prod: 1.4, pay: 1.8, span: 40, groups: ALL },
];
export const ROLE_MAP: Record<string, RoleDef> = Object.fromEntries(ROLES.map((r) => [r.id, r]));
export const rolesFor = (type: string) => { const g = SECTOR_MAP[type]?.group ?? "Perakende"; return ROLES.filter((r) => r.groups.includes(g)); };

export interface Cohort { role: string; stars: number; lvl: number; n: number }
export const SHIFT_MULT: Record<number, number> = { 1: 1, 2: 1.6, 3: 2.1 };     // istasyon kapasite çarpanı
export const SHIFT_PAY: Record<number, number> = { 1: 1, 2: 1.1, 3: 1.25 };     // vardiya primi (tüm ücretlere)
export const SHIFT_FATIGUE: Record<number, number> = { 1: 0, 2: 0.15, 3: 0.4 };
export const shiftsOf = (b: Business) => Math.min(3, Math.max(1, b.shifts ?? 1));
export const cohortsOf = (b: Business): Cohort[] => b.coh ?? [];
export const cohortCount = (b: Business) => cohortsOf(b).reduce((a, c) => a + c.n, 0);
const SPAN_BASE = 12;
/** İş istasyonu: eski personel kapasitesi (staffCap) + makine/hat başına 4 istasyon, vardiya ile çarpılır. */
export const stations = (b: Business) => Math.floor((E.staffCap(b) + lineStations(b) + (b.eq ?? []).reduce((a, e) => a + (SU_CAP(e.model)) * 4, 0)) * SHIFT_MULT[shiftsOf(b)]);
import { EQ_MAP } from "./supply";
import { lineStations } from "./factory";
const SU_CAP = (m: string) => EQ_MAP[m]?.cap ?? 0;
/** Yönetim kapsamı: amir/yönetici sayısı kadar genişler. */
export function span(b: Business): number { return Math.max(SPAN_BASE, E.staffCap(b)) + cohortsOf(b).reduce((a, c) => a + (ROLE_MAP[c.role]?.span ?? 0) * c.n, 0); }
/** Koordinasyon: kadro kapsamı aşarsa verim √(kapsam/kadro)'ya düşer (azalan verim); amir/yönetici ya da ek vardiya ile çözülür. */
export const coordination = (b: Business) => { const act = Math.min(b.staff, stations(b)); return act <= span(b) ? 1 : Math.sqrt(span(b) / act); };      // yalnız üretken (istasyonlu) kadro yönetilir; boştakiler çıktıyı ek düşürmez
/** Ekonomiye giren etkin kadro: istasyonu aşan kişiler çıktı üretmez; kapsam aşımı verimi düşürür. Normal oyuncuda (kadro ≤ istasyon ve ≤ kapsam) b.staff'a eşittir. */
export const effStaff = (b: Business) => { const act = Math.min(b.staff, stations(b)); return act <= span(b) ? act : act * coordination(b); };

// ---------- ücret ----------
export const cohortMonthly = (b: Business, c: Cohort) => E.wageOf(b) * E.workerPay({ stars: c.stars, level: c.lvl }) * (ROLE_MAP[c.role]?.pay ?? 1) * c.n;
export const cohortPayTotal = (b: Business) => cohortsOf(b).reduce((a, c) => a + cohortMonthly(b, c), 0);
/** Sonraki maaş günü ve aylık toplam (önizleme). Maaş günlük tahakkuk eder (ciro düşse de ödenir); işe giriş/çıkışta gün bazında orantılıdır. */
export const nextPayIn = (s: GameState) => CONFIG.payCycleDays - (s.day % CONFIG.payCycleDays);

// ---------- yetkinlik ve hata ----------
export const skill = (stars: number, lvl: number) => (1 + 0.12 * (stars - 1)) * (1 + 0.01 * (lvl - 1));
export const ERR_BASE: Record<number, number> = { 1: 0.10, 2: 0.06, 3: 0.03, 4: 0.01, 5: 0.002 };
export function fatigueOf(b: Business): number {
  const over = b.staff > 0 ? Math.max(0, E.staffCap(b) * SHIFT_MULT[shiftsOf(b)] - b.staff) : 0; void over;
  return SHIFT_FATIGUE[shiftsOf(b)];
}
/** Kadro karışımı (genel işçi = 1★ Sv1). */
function mix(b: Business): { stars: number; lvl: number; n: number; role: string }[] {
  const out = cohortsOf(b).map((c) => ({ ...c })); for (const w of b.crew ?? []) out.push({ stars: w.stars, lvl: w.level, n: 1, role: "isci" });
  const generic = Math.max(0, b.staff - cohortCount(b) - (b.crew ?? []).length); if (generic > 0) out.push({ stars: 1, lvl: 1, n: generic, role: "isci" });
  return out;
}
/** Etkin iş gücü birimi = Σ kişi × yetkinlik × rol verimi × vardiya/yorgunluk × moral × koordinasyon. */
export function laborUnits(s: GameState, b: Business): number {
  const fat = 1 - fatigueOf(b) * 0.25, morale = 0.8 + 0.2 * E.satisfaction(b, s.unpaid) / 100, co = coordination(b), eff = Math.min(1, stations(b) / Math.max(1, b.staff));
  return mix(b).reduce((a, c) => a + c.n * skill(c.stars, c.lvl) * (ROLE_MAP[c.role]?.prod ?? 1), 0) * fat * morale * co * eff;
}
/** Kadro ağırlıklı hata oranı (fırsat başına). Yorgunluk artırır, eğitim (seviye) azaltır, bakımlı ekipman azaltır, arızalı artırır. */
export function errorRate(s: GameState, b: Business): number {
  const m = mix(b), n = m.reduce((a, c) => a + c.n, 0); if (n <= 0) return 0;
  const base = m.reduce((a, c) => a + c.n * ERR_BASE[Math.min(5, Math.max(1, c.stars))] * (1 - Math.min(0.5, 0.008 * (c.lvl - 1))), 0) / n;
  const eqMul = (b.eq ?? []).some((e) => e.down > s.day) ? 1.2 : 1, over = b.staff > stations(b) * 1.0 ? 1.15 : 1;
  return Math.min(0.5, base * (1 + fatigueOf(b)) * eqMul * over);
}
export const ERR_TYPES = [["yanlis_urun", "Yanlış ürün", 1.0], ["yanlis_paket", "Yanlış paket", 0.6], ["eksik_ucret", "Eksik/yanlış ücret", 0.5], ["gecikme", "Gecikme", 0.3], ["hasar", "Hasar/fire", 0.8]] as const;
/** Bir günün hata sayısı: fırsat × oran, kesirli kısım (uid,gün) tohumuyla deterministik yuvarlanır → yeniden açmak/yeniden hesaplamak sonucu değiştirmez. */
export function errorsOnDay(uid: string, day: number, opps: number, p: number): number { const x = opps * p, f = x - Math.floor(x); return Math.floor(x) + ((hash(uid + "|e|" + day) % 10000) / 10000 < f ? 1 : 0); }
export const LOSS_FRAC = 0.08;     // bir hatanın ortalama kaybı = bilet × tür katsayısı × 0.25 (tek kez; iade+tahsil çift düşmez)
export const oppsPerDay = (b: Business, gross: number) => Math.max(0, Math.round(gross / Math.max(10, (SECTOR_MAP[b.type] as any).ticket ?? 100)));

// ---------- komutlar ----------
function chk(b: Business | undefined, role?: string, stars?: number): string | null {
  if (!b) return "İşletme bulunamadı"; if (role && !rolesFor(b.type).some((r) => r.id === role)) return "Bu rol bu sektörde yok"; if (stars !== undefined && !(Number.isInteger(stars) && stars >= 1 && stars <= 5)) return "Yıldız 1–5"; return null;
}
/** Toplu işe alım (1/10/50/100/özel). Tavan yok; ücret = işe alım bedeli × adet, nakit yoksa reddedilir. Sunucu kaynak koruması: tek komutta ≤100.000. */
export function bulkHire(s: GameState, uid: string, role: string, stars: number, n: number): R {
  const n0 = biz(s, uid), e = chk(n0, role, stars); if (e) return fail(e); const k = Math.floor(n); if (!(k >= 1) || k > 100000) return fail("Adet 1–100.000");
  if (n0!.paused) return fail("Faaliyet durdurulmuş");
  const fee = Math.round(E.hireFee(n0!, { stars, level: 1 }) * (ROLE_MAP[role].pay) * k); if (fee > Math.max(0, s.money - Math.min(s.money, (s.pf ?? 0) + (s.gesc ?? 0)))) return fail("Yetersiz serbest nakit");
  const n2 = structuredClone(s), b = biz(n2, uid)!; n2.money = money(n2.money - fee); b.coh = b.coh ?? [];
  const c = b.coh.find((x) => x.role === role && x.stars === stars); if (c) { c.lvl = Math.round((c.lvl * c.n + 1 * k) / (c.n + k)); c.n += k; } else b.coh.push({ role, stars, lvl: 1, n: k });
  b.staff += k; n2.stats.hired += k; return { ok: true, s: n2, msg: `${k} × ${stars}★ ${ROLE_MAP[role].name} işe alındı (${fee.toLocaleString("tr-TR")} TL)` };
}
/** Toplu çıkarma: önce istenen kohort, yoksa hata. Kıdem tazminatı oyunda yok; çıkış günü maaş tahakkuku durur (gün bazlı orantı). */
export function bulkFire(s: GameState, uid: string, role: string, stars: number, n: number): R {
  const b0 = biz(s, uid), e = chk(b0, role, stars); if (e) return fail(e); const k = Math.floor(n); if (!(k >= 1)) return fail("Adet gir");
  const c0 = cohortsOf(b0!).find((x) => x.role === role && x.stars === stars); if (!c0 || c0.n < k) return fail(`Bu grupta ${c0?.n ?? 0} kişi var`);
  const n2 = structuredClone(s), b = biz(n2, uid)!, c = b.coh!.find((x) => x.role === role && x.stars === stars)!; c.n -= k; b.coh = b.coh!.filter((x) => x.n > 0); b.staff -= k;
  return { ok: true, s: n2, msg: `${k} personel çıkarıldı` };
}
export function setShifts(s: GameState, uid: string, shifts: number): R {
  const b0 = biz(s, uid); if (!b0) return fail("İşletme bulunamadı"); if (![1, 2, 3].includes(shifts)) return fail("Vardiya 1–3");
  const n = structuredClone(s); biz(n, uid)!.shifts = shifts; return { ok: true, s: n, msg: `${shifts} vardiya` };
}
/** Kohort eğitimi: seviye +1 (tavan yıldıza bağlı), bedel = işe alım × %40 × kişi. */
export function trainCohort(s: GameState, uid: string, role: string, stars: number): R {
  const b0 = biz(s, uid), c0 = b0?.coh?.find((x) => x.role === role && x.stars === stars); if (!b0 || !c0) return fail("Grup bulunamadı");
  if (c0.lvl >= E.SPEC.trainMaxLevel(stars)) return fail(`Eğitim tavanı Sv ${E.SPEC.trainMaxLevel(stars)}`);
  const cost = Math.round(E.hireFee(b0, { stars, level: 1 }) * E.SPEC.trainCostMult * c0.n); if (cost > Math.max(0, s.money - Math.min(s.money, (s.pf ?? 0) + (s.gesc ?? 0)))) return fail("Yetersiz serbest nakit");
  const n = structuredClone(s); n.money = money(n.money - cost); biz(n, uid)!.coh!.find((x) => x.role === role && x.stars === stars)!.lvl++; return { ok: true, s: n, msg: `Eğitim: -${cost.toLocaleString("tr-TR")} TL` };
}

// ---------- darboğaz / öneri ----------
export interface Workload { staff: number; stations: number; idle: number; open: number; coordination: number; units: number; bottleneck: "istasyon" | "koordinasyon" | "kadro" | "ok"; advice: string[]; errRate: number; monthly: number }
export function workload(s: GameState, b: Business): Workload {
  const st = stations(b), min = SECTOR_MAP[b.type].minStaff, idle = Math.max(0, b.staff - st), open = Math.max(0, st - b.staff), co = coordination(b), adv: string[] = [];
  let bn: Workload["bottleneck"] = "ok";
  if (b.staff < min) { bn = "kadro"; adv.push(`Minimum kadro ${min}: ${min - b.staff} kişi eksik`); }
  else if (idle > 0) { bn = "istasyon"; adv.push(`${idle} kişi boşta (istasyon ${st}). Vardiya ekle, makine/hat kur ya da işletmeyi büyüt; aksi hâlde maaş boşa gider`); }
  else if (co < 0.999) { bn = "koordinasyon"; adv.push(`Yönetim kapsamı ${span(b)} kişi: verim %${Math.round(co * 100)}. Vardiya amiri/yönetici al`); }
  if (b.staff > 0 && shiftsOf(b) === 3 && fatigueOf(b) > 0.3) adv.push("3 vardiyada yorgunluk ve hata oranı artar");
  return { staff: b.staff, stations: st, idle, open, coordination: co, units: laborUnits(s, b), bottleneck: bn, advice: adv, errRate: errorRate(s, b), monthly: E.monthlyPay(b) };
}
export const distribution = (b: Business) => { const m = new Map<string, number>(); for (const c of mix(b)) { const k = `${c.role}|${c.stars}`; m.set(k, (m.get(k) ?? 0) + c.n); } return [...m].map(([k, n]) => { const [role, stars] = k.split("|"); return { role, stars: +stars, n }; }); };

// ---------- zaman adımı: günlük hata kaydı ----------
/** Tamamlanan her oyun günü için bir kez (b.errDay ile idempotent) deterministik hata + kayıp. Toplam kaybı (TL) döner; nakitten (serbest nakitle sınırlı) düşer. */
export function workforceStep(s: GameState, dt: number, grossOf: (b: Business, day: number) => number): number {
  let lost = 0; const end = Math.floor(s.day + dt) - 1;
  for (const b of s.businesses) {
    if (b.errDay === undefined) { b.errDay = Math.floor(s.day) - 1; }
    if (b.paused || b.staff <= 0) { b.errDay = Math.max(b.errDay, end); continue; }
    for (let d = b.errDay + 1; d <= Math.min(end, b.errDay + 31); d++) {
      const gross = grossOf(b, d), opps = oppsPerDay(b, gross), p = errorRate(s, b), k = errorsOnDay(b.uid, d, opps, p); if (k <= 0) continue;
      const ticket = Math.max(10, (SECTOR_MAP[b.type] as any).ticket ?? 100), e = (b.err = b.err ?? { n: 0, loss: 0, by: {} });
      let loss = 0; for (let i = 0; i < k; i++) { const t = ERR_TYPES[hash(b.uid + "|t|" + d + "|" + i) % ERR_TYPES.length]; loss += ticket * t[2] * LOSS_FRAC; e.by[t[0]] = (e.by[t[0]] ?? 0) + 1; }
      const pay = Math.min(money(loss), Math.max(0, s.money)); s.money = money(s.money - pay); e.n += k; e.loss = money(e.loss + pay); lost += pay; b.totalEarned -= pay;
    }
    b.errDay = Math.max(b.errDay, end);
  }
  return lost;
}
void cityFx;
