/**
 * 20 aşama / Aşama 16.4: marka, sektör, şehir ve prestij tabloları (saf). Ekonomik sıralamadan AYRI; yorum örneklemi ≥20 olmayan işletme/marka listelenmez.
 * Prestij tablosu ekonomik sıralamayı belirlemez (premium alım prestije girmez: kozmetik/lüks ayrı puanlanır, sıralama puanına eklenmez).
 */
import * as RV from "./reviews";
import * as W from "./wealth";
import type { GameState } from "./types";

export interface Row { name: string; owner: string; value: number; n: number; extra?: string }
export interface Boards { brand: Row[]; sector: Row[]; city: Row[]; prestige: Row[] }
export const MIN_SAMPLE = RV.MIN_PUBLIC, TOP = 20;
const r2 = (n: number) => Math.round(n * 100) / 100;
const by = (a: Row, b: Row) => b.value - a.value || b.n - a.n || a.name.localeCompare(b.name, "tr") || a.owner.localeCompare(b.owner, "tr");
/** players: yalnız sıralamaya uygun (test/işaretli/bloke dışı) oyuncular. */
export function boards(players: { id: string; name: string; s: GameState }[]): Boards {
  const brand: Row[] = [], sector = new Map<string, Row>(), city = new Map<number, { sum: number; n: number; biz: number }>(), prestige: Row[] = [];
  for (const p of players) {
    const open = p.s.businesses.filter((b) => !b.paused), ok = open.filter((b) => RV.isPublic(b));
    if (p.s.brand) { const br = ok.filter((b) => b.brand), n = br.reduce((a, b) => a + RV.reviewCount(b), 0); if (br.length && n >= MIN_SAMPLE) brand.push({ name: p.s.brand.name, owner: p.name, value: r2(br.reduce((a, b) => a + RV.rating(b) * RV.reviewCount(b), 0) / n), n, extra: `${br.length} şube` }); }
    for (const b of ok) { const v = r2(RV.rating(b)), n = RV.reviewCount(b), cur = sector.get(b.type), row: Row = { name: b.type, owner: p.name, value: v, n, extra: b.name }; if (!cur || by(row, cur) < 0) sector.set(b.type, row); const c = city.get(b.city ?? 0) ?? { sum: 0, n: 0, biz: 0 }; c.sum += RV.rating(b) * n; c.n += n; c.biz++; city.set(b.city ?? 0, c); }
    const pr = W.prestigeScore(p.s).total; if (pr > 0) prestige.push({ name: p.name, owner: p.name, value: pr, n: 0 });
  }
  return { brand: brand.sort(by).slice(0, TOP), sector: [...sector.values()].sort(by).slice(0, TOP), prestige: prestige.sort(by).slice(0, TOP),
    city: [...city.entries()].filter(([, c]) => c.n >= MIN_SAMPLE).map(([id, c]) => ({ name: String(id), owner: "", value: r2(c.sum / c.n), n: c.n, extra: `${c.biz} işletme` })).sort(by).slice(0, TOP) };
}
