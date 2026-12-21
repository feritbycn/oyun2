// XP, seviye ve görev sistemi. XP kazanılan paradan değil, anlamlı ilerlemelerden gelir.
import * as E from "./economy";
import type { GameState } from "./types";

export const ECON = {
  xpRate: 1, bonusCap: 3, revMult: 1, sectorMult: {} as Record<string, number>, capMult: 1, opexMult: 1, wageMult: 1, upgradeMult: 1,
  dailyXpBase: 120, dailyXpPerLevel: 12, loanLimitMult: 1, offlineCapHours: 8,
  unlock: {} as Record<string, number>,
  eventScale: 1, eventOff: [] as string[],      // Aşama 10 eksiği: olay etkisi ölçeği (0 = olaylar kapalı) ve tek tek kapatılan olay türleri
};
/** Bu seviyeden sonraki seviyeye gereken XP: 100 + 20 × seviye^1,35 (spesifikasyondaki örnek formül). */
export const xpToNext = (lvl: number) => Math.round(100 + 20 * Math.pow(Math.max(1, lvl), 1.35));
const cumCache: number[] = [0, 0];
/** Seviyeye ulaşmak için toplam XP. */
export function xpForLevel(lvl: number): number {
  for (let l = cumCache.length; l <= lvl; l++) cumCache[l] = cumCache[l - 1] + xpToNext(l - 1);
  return cumCache[Math.max(1, lvl)] ?? 0;
}
export function playerLevel(xp: number): number {
  let l = 1; while (l < 1000 && xp >= xpForLevel(l + 1)) l++; return l;
}
/** "Düzenli oynayan oyuncu" hedefi: seviye başına gereken gün (kümülatif çıpalar: L5 0,08 · L10 1,5 · L20 5,5 · L30 17 · L50 45 · L100 135 · L200 300 gün). */
const ANCH: [number, number][] = [[1, 0], [5, 0.08], [10, 1.5], [20, 5.5], [30, 17], [50, 45], [100, 135], [200, 300], [1000, 300 + 800 * 1.8]];
export function daysPerLevel(l: number): number {
  for (let i = 1; i < ANCH.length; i++) if (l < ANCH[i][0]) return (ANCH[i][1] - ANCH[i - 1][1]) / (ANCH[i][0] - ANCH[i - 1][0]);
  return 2;
}
export const DAY_G = 96;                 // görev/XP dönemi = 96 oyun günü = 8 gerçek saatlik oyun zamanı (çevrimdışı sınırla aynı); oyun zamanıyla işler → telefon saati etkisiz
export const PERIODS_PER_DAY = 3;
export const gDay = (s: GameState) => Math.floor(s.day / DAY_G);
const budget = (lvl: number) => xpToNext(lvl) / Math.max(0.015, daysPerLevel(lvl));          // günlük "ideal" XP

export interface Quest { id: string; t: string; key: string; target: number; xp: number; claimed: boolean; wk?: boolean; money?: boolean }
export interface QuestState { d: number; w: number; list: Quest[]; wk: Quest | null; prog: Record<string, number>; wprog: Record<string, number> }

/** Tekrarlanabilir XP kaynakları için seviyeye bağlı günlük yumuşak sınır (ilk XP tam, sonrası azalır). */
export function award(n: GameState, amount: number, repeat = true): number {
  const lvl = playerLevel(n.xp), d = gDay(n);
  let got = amount * ECON.xpRate;
  if (repeat) {
    const x = n.xpd && n.xpd.d === d ? n.xpd : (n.xpd = { d, n: 0 });
    const cap = (ECON.dailyXpBase + ECON.dailyXpPerLevel * lvl) / PERIODS_PER_DAY, room = Math.max(0, cap - x.n);
    got = got <= room ? got : room + (got - room) * 0.1;           // sınır aşılırsa kalan %10
    x.n += got;
  }
  n.xp += got; return got;
}
export function bump(n: GameState, key: string, amt = 1) {
  ensureQuests(n); const q = n.q!; q.prog[key] = (q.prog[key] ?? 0) + amt; q.wprog[key] = (q.wprog[key] ?? 0) + amt;
}
const seed = (k: number) => { let x = (k * 2654435761) >>> 0; x ^= x >>> 13; return (x * 1274126177) >>> 0; };
export function ensureQuests(n: GameState) {
  const d = gDay(n), w = Math.floor(d / 21);
  if (n.q && n.q.d === d && n.q.w === w) return;
  const lvl = playerLevel(n.xp), b = budget(lvl), cap = xpToNext(lvl);
  const earnT = Math.max(300, Math.round(Math.max(0, E.incomeSummary(n).monthlyNet) / 100) * 100);
  const hasTrade = n.businesses.some((x) => ["telefon", "galeri", "luxgaleri"].includes(x.type));
  const dxp = Math.round(Math.min(cap * 0.7, Math.max(15, b * 0.2)));
  const lv = (a: number, b2: number, c: number) => (lvl < 25 ? a : lvl < 70 ? b2 : c);
  const pool: Omit<Quest, "id" | "claimed">[] = [
    { t: `${lv(1, 2, 3)} işletmeni geliştir`, key: "upg", target: lv(1, 2, 3), xp: dxp },
    { t: `${lv(1, 2, 3)} personel işe al`, key: "hire", target: lv(1, 2, 3), xp: dxp },
    { t: `Bugün ${earnT.toLocaleString("tr-TR")} TL net kâr kazan`, key: "earn", target: earnT, xp: dxp, money: true },
    ...(hasTrade ? [{ t: `${Math.round(5 * (1 + lvl / 50))} ürün sat`, key: "sell", target: Math.round(5 * (1 + lvl / 50)), xp: dxp }] : []),
    { t: "Bir yıldız ya da büyük geliştirme yap", key: "star", target: 1, xp: Math.round(dxp * 1.3) },
  ];
  const rot = seed(d + 7) % pool.length, list: Quest[] = [0, 1, 2].map((i) => { const q = pool[(rot + i) % pool.length]; return { ...q, id: `d${d}-${q.key}`, claimed: false }; });
  const wx = Math.round(Math.min(cap * 2.5, Math.max(60, b * 2.5)));
  const wpool = [
    { t: `Bu hafta ${Math.round(4 + lvl / 12)} geliştirme yap`, key: "upg", target: Math.round(4 + lvl / 12), xp: wx },
    { t: `Bu hafta ${Math.round(3 + lvl / 25)} personel işe al`, key: "hire", target: Math.round(3 + lvl / 25), xp: wx },
    { t: `Bu hafta ${(earnT * 6).toLocaleString("tr-TR")} TL net kâr kazan`, key: "earn", target: earnT * 6, xp: wx, money: true },
  ];
  const keepWk = n.q && n.q.w === w ? n.q.wk : null, wq = wpool[seed(w + 3) % wpool.length];
  n.q = { d, w, list, wk: keepWk ?? { ...wq, id: `w${w}-${wq.key}`, claimed: false, wk: true }, prog: {}, wprog: n.q && n.q.w === w ? n.q.wprog : {} };
}
export const questProg = (n: GameState, q: Quest) => Math.min(q.target, Math.floor((q.wk ? n.q!.wprog : n.q!.prog)[q.key] ?? 0));
export function claimQuest(s: GameState, id: string) {
  const n = structuredClone(s); ensureQuests(n); const q = [...n.q!.list, ...(n.q!.wk ? [n.q!.wk] : [])].find((x) => x.id === id);
  if (!q) return { ok: false as const, error: "Görev bulunamadı" };
  if (q.claimed) return { ok: false as const, error: "Ödül zaten alındı" };
  if (questProg(n, q) < q.target) return { ok: false as const, error: "Görev tamamlanmadı" };
  q.claimed = true; n.xp += q.xp * ECON.xpRate; return { ok: true as const, s: n, msg: `+${Math.round(q.xp * ECON.xpRate)} XP` };
}

/** Yönetim panelinden gelen denge ayarlarını sınırlayarak uygular (sunucu ayrıca doğrular). Geçersiz değer yok sayılır. Krediler imzalandığı andaki şartları saklar; bu ayar yalnız yeni teklifleri/kazançları etkiler. */
export const ECON_LIMITS: Record<string, [number, number]> = { eventScale: [0, 1], revMult: [0.5, 2], bonusCap: [1.5, 5], xpRate: [0.25, 3], opexMult: [0.5, 2], wageMult: [0.5, 2], upgradeMult: [0.5, 2], loanLimitMult: [0.2, 3], offlineCapHours: [1, 12], dailyXpBase: [20, 1000], dailyXpPerLevel: [0, 100] };
const ECON_DEFAULTS = { xpRate: 1, bonusCap: 3, revMult: 1, capMult: 1, opexMult: 1, wageMult: 1, upgradeMult: 1, dailyXpBase: 120, dailyXpPerLevel: 12, loanLimitMult: 1, offlineCapHours: 8, eventScale: 1 };
export function applyEconCfg(o: any): boolean {
  if (!o || typeof o !== "object") return false;
  Object.assign(ECON, ECON_DEFAULTS);      // eksik anahtar = varsayılan (yoksa eski değer takılı kalırdı)
  for (const [k, [lo, hi]] of Object.entries(ECON_LIMITS)) { const v = o[k]; if (typeof v === "number" && isFinite(v) && v >= lo && v <= hi) (ECON as any)[k] = v; }
  ECON.sectorMult = {}; if (o.sectorMult && typeof o.sectorMult === "object") for (const [k, v] of Object.entries(o.sectorMult)) if (typeof v === "number" && v >= 0.3 && v <= 3) ECON.sectorMult[k] = v;
  ECON.unlock = {}; if (o.unlock && typeof o.unlock === "object") for (const [k, v] of Object.entries(o.unlock)) if (typeof v === "number" && v >= 1 && v <= 200) ECON.unlock[k] = Math.round(v);
  ECON.eventOff = Array.isArray(o.eventOff) ? o.eventOff.filter((x: any) => typeof x === "string" && x.length <= 20).slice(0, 20) : [];
  return true;
}
