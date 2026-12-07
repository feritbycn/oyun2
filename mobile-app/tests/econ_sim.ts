// Ekonomi simülatörü: 10 oyuncu profili × 7 kontrol noktası. Gerçek motoru kullanır (mock yok).
import * as E from "../src/engine/economy";
import * as K from "../src/engine/bankops";
import { ensureQuests, claimQuest, playerLevel } from "../src/engine/xp";
import { SECTORS, CONFIG } from "../src/engine/data";
import type { GameState } from "../src/engine/types";

export interface Profile { name: string; sessions: number; minutes: number; reinvest: number; loans?: boolean; ads?: boolean; quests?: boolean }
export const PROFILES: Profile[] = [
  { name: "1. Günde 10 dk (1 giriş)", sessions: 1, minutes: 10, reinvest: 0.9, quests: true },
  { name: "2. Günde 2×10 dk", sessions: 2, minutes: 10, reinvest: 0.9, quests: true },
  { name: "3. Günde 3×10 dk (normal)", sessions: 3, minutes: 10, reinvest: 0.9, quests: true },
  { name: "4. Günde 2 saat (yoğun)", sessions: 6, minutes: 20, reinvest: 0.95, quests: true },
  { name: "5. Hepsini yatıran (3×10 dk)", sessions: 3, minutes: 10, reinvest: 1, quests: true },
  { name: "6. Temkinli %40 yatıran", sessions: 3, minutes: 10, reinvest: 0.4, quests: true },
  { name: "7. Kredi suistimalcisi", sessions: 3, minutes: 10, reinvest: 1, loans: true, quests: true },
  { name: "8. Reklam suistimalcisi", sessions: 3, minutes: 10, reinvest: 1, ads: true, quests: true },
  { name: "9. AFK (8 saatte bir 1 dk)", sessions: 3, minutes: 1, reinvest: 0.9, quests: false },
  { name: "10. Günde 1 kez, sadece toplar", sessions: 1, minutes: 2, reinvest: 0.7, quests: false },
];
export const CHECKS = [{ l: "1 saat", d: 1 / 24 }, { l: "1 gün", d: 1 }, { l: "3 gün", d: 3 }, { l: "7 gün", d: 7 }, { l: "30 gün", d: 30 }, { l: "90 gün", d: 90 }, { l: "180 gün", d: 180 }];
const PLATES = [34, 6, 35, 16, 1, 7, 41, 27, 61, 25, 42, 26, 55, 9, 33, 38, 21, 3, 20, 31];
const SECS = [...SECTORS].sort((a, b) => a.reqLevel - b.reqLevel);

function act(s: GameState, p: Profile, now: number): GameState {
  for (let guard = 0; guard < 8; guard++) {
    let changed = false;
    if (p.quests) { ensureQuests(s); for (const q of [...s.q!.list, ...(s.q!.wk ? [s.q!.wk] : [])]) { const r = claimQuest(s, q.id); if (r.ok) { s = r.s; changed = true; } } }
    for (const t of s.tasks) if (!t.claimed) { const r = (E as any).claimTask?.(s, t.id); if (r?.ok) { s = r.s; changed = true; } }
    if (p.loans) { const cl = K.creditLimit(s); for (const f of [1, 0.5, 0.25, 0.1, 0.03]) { const amt = Math.floor(cl.available * f / 1000) * 1000; if (amt < 1000) break; const r = K.takeLoan(s, "isletme", amt, 24); if (r.ok) { s = r.s; changed = true; break; } } }
    const reserve = E.payroll(s) * 1.3 + s.businesses.reduce((a, b) => a + E.opexPerDay(b), 0) * 30; const budget = s.businesses.length === 0 ? s.money * 0.95 : Math.max(0, s.money - reserve) * p.reinvest;
    for (const b of s.businesses) { const want = b.staff < SECTORS.find((x) => x.id === b.type)!.minStaff ? true : b.staff < E.staffCap(b) && budget > 20000; if (want && s.money > 2500 && s.money > reserve * 0.5) { const r = E.hire(s, b.uid); if (r.ok) { s = r.s; changed = true; } } }
    // adaylar: geri dönüşü en iyi olandan başlayarak ilk başarılı olanı uygula
    const cands: { kind: string; uid?: string; ratio: number; type?: string }[] = [];
    for (const b of s.businesses) {
      const c = E.upgradeCost(b);
      if (c <= budget && b.level < 200) {
        if (E.levelBlockers(s, b).length) { const sc = E.starCost(b); if (sc !== null && sc <= budget && !E.starBlockers(s, b).length) cands.push({ kind: "star", uid: b.uid, ratio: 1 / 400 }); continue; }
        const g = E.netPerDay({ ...b, level: b.level + 1 }, s.day) - E.netPerDay(b, s.day); cands.push({ kind: "up", uid: b.uid, ratio: g / c });
      }
    }
    const lvl = playerLevel(s.xp);
    for (const sec of SECS) if (sec.reqLevel <= lvl && E.setupCost(sec.id, PLATES[s.businesses.filter((x) => x.type === sec.id).length % PLATES.length]) + sec.minStaff * 3000 <= budget && s.businesses.every((x) => x.staff >= SECTORS.find((z) => z.id === x.type)!.minStaff)) cands.push({ kind: "buy", type: sec.id, ratio: 1 / E.paybackDays(sec) });
    cands.sort((x, y) => y.ratio - x.ratio);
    for (const best of cands.slice(0, 6)) {
      const r = best.kind === "buy" ? E.buyBusiness(s, best.type!, PLATES[s.businesses.filter((x) => x.type === best.type).length % PLATES.length]) : best.kind === "star" ? E.upgradeStar(s, best.uid!) : E.upgrade(s, best.uid!);
      if (r.ok) { s = r.s; changed = true; break; }
    }
    if (p.ads) { const r = E.adBoost(s, now); if (r.ok) { s = r.s; } }
    if (!changed) break;
  }
  return s;
}
export interface Row { l: string; level: number; worth: number; cash: number; incomeDay: number; biz: number }
export function simulate(p: Profile, maxDays = 180): Row[] {
  let now = 1_700_000_000_000; let s = E.newGame("Sim", now); s.money = CONFIG.startCash;
  const rows: Row[] = []; let ci = 0;
  const snap = (l: string) => { const inc = E.incomeSummary(s); rows.push({ l, level: playerLevel(s.xp), worth: E.netWorth(s), cash: s.money, incomeDay: inc.dailyIncome - inc.dailyExpense, biz: s.businesses.length }); };
  const gapSec = (86400 / p.sessions) - p.minutes * 60;
  for (let day = 0; day < maxDays; day++) {
    for (let k = 0; k < p.sessions; k++) {
      s = act(s, p, now);
      const steps = Math.max(1, Math.round(p.minutes * 60 / CONFIG.dayRealSec));
      for (let i = 0; i < steps; i++) { s = E.tick(s, CONFIG.dayRealSec); now += CONFIG.dayRealSec * 1000; s.lastReal = now; if (i % 2 === 1) s = act(s, p, now); }
      const off = Math.min(gapSec, s.offlineCapHours * 3600); s = E.tick(s, off); now += gapSec * 1000; s.lastReal = now;
    }
    while (ci < CHECKS.length && day + 1 >= CHECKS[ci].d) { snap(CHECKS[ci].l); ci++; }
    if (ci === 0 && day === 0) { /* 1 saat kontrolü ilk günün başında */ }
  }
  return rows;
}
