/**
 * 20 aşama / Aşama 12: ölçeklenebilir fabrika (üretim hatları), işgücü darboğazı, kalite/fire/lot izlenebilirliği, geri çağırma, kendi kamyon filosu, fabrika raporu.
 * Tesis her zaman kiralıktır (Aşama 3 kira sistemi); makineler satın alınır, bina değil. Yeni alanlar opsiyoneldir (eski kayıtlar etkilenmez).
 * Hat yoksa (b.fac yok) eski üretim davranışı aynen sürer. İç transfer maliyetle yapılır, gelir yazılmaz (çift ciro yok).
 */
import { SECTOR_MAP } from "./data";
import * as PR from "./production";
import { laborUnits, cohortsOf, errorRate, stations as wfStations, coordination as WF_co } from "./workforce";
import * as E from "./economy";
import { eqSpeed } from "./supply";
import type { Business, GameState } from "./types";

type R = { ok: true; s: GameState; msg?: string } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const money = (n: number) => Math.round(n * 100) / 100;
const biz = (n: GameState, uid: string) => n.businesses.find((b) => b.uid === uid);
const freeCash = (s: GameState) => Math.max(0, s.money - Math.min(s.money, (s.pf ?? 0) + (s.gesc ?? 0)));

export interface FacState { lines: number; pend: { n: number; ready: number }[]; day?: number; trk?: Truck[]; seq?: number; paid?: number }
export interface Truck { id: number; model: string; free: number; cond: number }
export const fac = (b: Business) => b.fac as FacState | undefined;

/** Hat başına: 100 istasyon (işçi), 4 eşzamanlı parti, kurulum 7 gün. Hat sayısı 1–12; en çok seviye/5. */
export const LINE = { stations: 100, batches: 4, install: 7, maxLines: 12, perLevel: 5, crew: 20, minFactor: 0.2, upkeepRate: 0.002, capexMult: 0.5, capexGrow: 0.15 };
export const TIERS = [
  { id: "F01", name: "Atölye", minLines: 1, area: 600 }, { id: "F02", name: "Orta fabrika", minLines: 3, area: 2500 },
  { id: "F03", name: "Büyük fabrika", minLines: 6, area: 9000 }, { id: "F04", name: "Otomasyon mega fabrika", minLines: 10, area: 30000 },
] as const;
export const tierOf = (lines: number) => { let t: (typeof TIERS)[number] | null = null; for (const x of TIERS) if (lines >= x.minLines) t = x; return t; };
export const linesOf = (b: Business) => fac(b)?.lines ?? 0;
export const isFactory = (b: Business) => PR.producesSector(b.type);
/** Makine/alan üst sınırı: işletme seviyesine bağlı (tesis büyüdükçe daha çok hat). */
export const maxLines = (b: Business) => Math.min(LINE.maxLines, Math.floor(b.level / LINE.perLevel));
export const lineCapex = (b: Business) => Math.round(Math.max(50_000, SECTOR_MAP[b.type].cost * LINE.capexMult) * (1 + LINE.capexGrow * linesOf(b)));
export const upkeepPerDay = (b: Business) => linesOf(b) * Math.round(lineCapex(b) / (1 + LINE.capexGrow * linesOf(b)) * LINE.upkeepRate);
/** Hatların eklediği eşzamanlı parti kapasitesi ve istasyon (işçi) kapasitesi. */
export const lineBatches = (b: Business) => linesOf(b) * LINE.batches;
export const lineStations = (b: Business) => linesOf(b) * LINE.stations;

export function addLine(s: GameState, uid: string): R {
  const b0 = biz(s, uid); if (!b0) return fail("İşletme bulunamadı"); if (!isFactory(b0)) return fail("Yalnız üretim işletmelerinde hat kurulur");
  const f0 = fac(b0), have = (f0?.lines ?? 0) + (f0?.pend ?? []).reduce((a, p) => a + p.n, 0); if (have >= maxLines(b0)) return fail(`En çok ${maxLines(b0)} hat (seviye ${b0.level}; her ${LINE.perLevel} seviyede +1)`);
  if (b0.paused) return fail("Faaliyet durdurulmuş"); const cost = lineCapex({ ...b0, fac: { lines: have, pend: [] } } as Business); if (cost > freeCash(s)) return fail("Yetersiz serbest nakit");
  const n = structuredClone(s), b = biz(n, uid)!; n.money = money(n.money - cost); b.invested += cost; const f = (b.fac = (b.fac as FacState) ?? { lines: 0, pend: [] }); f.pend.push({ n: 1, ready: n.day + LINE.install });
  return { ok: true, s: n, msg: `Yeni üretim hattı kuruluyor (${LINE.install} gün, ${cost.toLocaleString("tr-TR")} TL)` };
}
/** Hat sayısı arttıkça işçi gereksinimi ve üretim hızı: faktör = min(1, işgücü / (20 × eşzamanlı parti)). Hat yoksa 1 (eski davranış). */
export function laborFactor(s: GameState, b: Business, concurrent: number): number {
  if (!linesOf(b) || concurrent <= 0) return 1; return Math.max(LINE.minFactor, Math.min(1, laborUnits(s, b) / (LINE.crew * concurrent)));
}
export const batchDays = (s: GameState, b: Business, rid: string, concurrent: number) => PR.RECIPE_MAP[rid].days / (eqSpeed(s, b) * laborFactor(s, b, concurrent));

/** Fire oranı: temel %3, kalite kontrol çalışanı kapsamı fireyi %60'a kadar azaltır; hata oranı artırır. Yalnız hatlı fabrikalarda. */
export function scrapRate(s: GameState, b: Business): number {
  if (!linesOf(b)) return 0; const qa = cohortsOf(b).filter((c) => c.role === "kalite").reduce((a, c) => a + c.n, 0), cover = Math.min(1, qa / Math.max(1, linesOf(b) * 5));
  return Math.min(0.5, 0.03 * (1 - 0.6 * cover) + errorRate(s, b) * 0.2);
}
/** Üretim tamamlandığında çağrılır: fire adedi (stoğa girmez, fire kaydına yazılır). */
export function applyScrap(s: GameState, b: Business, qty: number, unitCost: number): number {
  const r = scrapRate(s, b); if (r <= 0) return qty; const lost = Math.floor(qty * r); if (lost > 0) { const w = (b.waste = b.waste ?? { n: 0, value: 0 }); w.n += lost; w.value = money(w.value + lost * unitCost); } return qty - lost;
}
/** Günlük: kurulan hatlar hazır olur; hat başına enerji+bakım gideri (nakit; net kâr/totalEarned'den düşer). Gün başına bir kez. */
export function factoryStep(s: GameState, dt: number): number {
  let tot = 0; const end = Math.floor(s.day + dt) - 1;
  for (const b of s.businesses) {
    const f = fac(b); if (!f) continue; const last = f.day ?? Math.floor(s.day) - 1; const days = Math.min(30, end - last); if (days <= 0) continue; f.day = end;
    for (const p of [...f.pend]) if (p.ready <= s.day + dt) { f.lines += p.n; f.pend = f.pend.filter((x) => x !== p); }
    if (b.paused) continue; const up = money(upkeepPerDay(b) * days); if (up > 0) { const pay = Math.min(up, Math.max(0, s.money)); s.money = money(s.money - pay); b.totalEarned -= pay; f.paid = money((f.paid ?? 0) + pay); tot += pay; }
  }
  return tot;
}

// ---------- lot izlenebilirliği / geri çağırma ----------
/** Geri çağırma simülasyonu: üretim işine ait (ref) tüm lotlar oyuncunun her işletmesinde ve yoldaki sevkiyatlarda imha edilir; değer fire kaydına yazılır. Satılmış/tüketilmiş miktar geri alınamaz. */
export function recallLot(s: GameState, uid: string, ref: string): R {
  const src = biz(s, uid); if (!src) return fail("İşletme bulunamadı"); if (!ref || ref.length > 30) return fail("Geçersiz lot");
  const n = structuredClone(s); let units = 0, val = 0;
  for (const b of n.businesses) for (const [pid, lots] of Object.entries(b.inv ?? {})) {
    const keep = lots.filter((l) => { if ((l as any).ref !== ref) return true; units += l.n; val += l.n * l.cost; const w = (b.waste = b.waste ?? { n: 0, value: 0 }); w.n += l.n; w.value = money(w.value + l.n * l.cost); return false; }); if (keep.length) b.inv![pid] = keep; else delete b.inv![pid];
  }
  for (const sh of n.ships ?? []) sh.lots = sh.lots.filter((l: any) => { if (l.ref !== ref) return true; units += l.n; val += l.n * l.cost; return false; });
  if (units <= 0) return fail("Bu lota ait imha edilecek stok kalmadı"); return { ok: true, s: n, msg: `Lot ${ref}: ${Math.floor(units)} birim imha edildi (${money(val).toLocaleString("tr-TR")} TL değer)` };
}

// ---------- kendi kamyon filosu ----------
export const TRUCKS = [
  { id: "van", name: "Panelvan", price: 450_000, cap: 1500, trip: 0.45, maint: 8000 },
  { id: "kamyon", name: "Kamyon", price: 1_800_000, cap: 12_000, trip: 0.32, maint: 30000 },
  { id: "tir", name: "Tır", price: 4_800_000, cap: 40_000, trip: 0.22, maint: 70000 },
] as const;
export const TRUCK_MAP: Record<string, (typeof TRUCKS)[number]> = Object.fromEntries(TRUCKS.map((t) => [t.id, t]));
export const MIN_COND = 40;
const trucks = (b: Business) => fac(b)?.trk ?? [];
export function buyTruck(s: GameState, uid: string, model: string): R {
  const m = TRUCK_MAP[model], b0 = biz(s, uid); if (!m || !b0) return fail("Araç/işletme bulunamadı"); if (m.price > freeCash(s)) return fail("Yetersiz serbest nakit");
  if (trucks(b0).length >= 20) return fail("En fazla 20 araç"); const n = structuredClone(s), b = biz(n, uid)!; const f = (b.fac = (b.fac as FacState) ?? { lines: 0, pend: [] }); f.trk = f.trk ?? []; f.seq = (f.seq ?? 0) + 1;
  n.money = money(n.money - m.price); b.invested += m.price; f.trk.push({ id: f.seq, model, free: n.day, cond: 100 }); return { ok: true, s: n, msg: `${m.name} filoya katıldı` };
}
export function serviceTruck(s: GameState, uid: string, id: number): R {
  const b0 = biz(s, uid), t0 = b0 && trucks(b0).find((x) => x.id === id); if (!b0 || !t0) return fail("Araç bulunamadı"); if (t0.free > s.day) return fail("Araç yolda");
  const m = TRUCK_MAP[t0.model], cost = Math.round(m.maint * (100 - t0.cond) / 100); if (cost <= 0) return fail("Bakım gerekmiyor"); if (cost > freeCash(s)) return fail("Yetersiz serbest nakit");
  const n = structuredClone(s), t = trucks(biz(n, uid)!).find((x) => x.id === id)!; n.money = money(n.money - cost); t.cond = 100; return { ok: true, s: n, msg: `Bakım yapıldı (${cost.toLocaleString("tr-TR")} TL)` };
}
export function sellTruck(s: GameState, uid: string, id: number): R {
  const b0 = biz(s, uid), t0 = b0 && trucks(b0).find((x) => x.id === id); if (!b0 || !t0) return fail("Araç bulunamadı"); if (t0.free > s.day) return fail("Araç yolda");
  const n = structuredClone(s), b = biz(n, uid)!, f = fac(b)!, m = TRUCK_MAP[t0.model], v = money(m.price * 0.5 * t0.cond / 100); f.trk = f.trk!.filter((x) => x.id !== id); n.money = money(n.money + v); return { ok: true, s: n, msg: `Araç satıldı (${v.toLocaleString("tr-TR")} TL)` };
}
/** Kendi aracıyla sevkiyat: kapasite (kg), aynı araç aynı anda tek rotada (gidiş-dönüş bitene kadar meşgul), şoför gerekli (depo görevlisi/şoför), sefer başına yakıt. Maliyetle iç transfer: gelir yazılmaz. */
export function dispatch(s: GameState, fromUid: string, toUid: string, pid: string, qty: number, truckId: number): R {
  const a0 = biz(s, fromUid), t0 = a0 && trucks(a0).find((x) => x.id === truckId); if (!a0 || !t0) return fail("Araç bulunamadı"); if (t0.free > s.day) return fail("Araç başka bir rotada");
  if (t0.cond < MIN_COND) return fail("Araç bakım istiyor"); const m = TRUCK_MAP[t0.model], p = PR.PRODUCTS[pid], q = Math.floor(qty); if (!p) return fail("Ürün bulunamadı"); if (!(q >= 1)) return fail("Adet gir");
  if (q * p.weight > m.cap) return fail(`Araç kapasitesi ${m.cap} kg (yük ${Math.round(q * p.weight)} kg)`);
  const drivers = cohortsOf(a0).filter((c) => c.role === "sofor").reduce((a, c) => a + c.n, 0), busy = trucks(a0).filter((x) => x.free > s.day).length; if (drivers <= busy) return fail("Şoför yok: 'Şoför' rolünde personel al");
  const c0 = biz(s, toUid); if (!c0) return fail("Hedef bulunamadı"); const r = PR.route(a0, c0), fuel = money(Math.max(200, m.cap * m.trip * r.mult * 0.1));
  if (fuel > freeCash(s)) return fail("Yetersiz serbest nakit: yakıt");
  const sh = PR.shipGoodsRaw(s, fromUid, toUid, pid, q, fuel); if (!sh.ok) return sh; const n = sh.s, b = biz(n, fromUid)!, t = trucks(b).find((x) => x.id === truckId)!;
  t.free = n.day + Math.max(0.25, r.days * 2); t.cond = Math.max(0, t.cond - 3); return { ok: true, s: n, msg: `${q} ${p.unit} ${p.name} ${m.name} ile yola çıktı (${r.label}, yakıt ${fuel.toLocaleString("tr-TR")} TL)` };
}

// ---------- fabrika raporu ----------
export interface FacReport { isFactory: boolean; lines: number; building: number; tier: string | null; maxLines: number; batchCap: number; stationsCap: number; units: number; need: number; factor: number; perDay: number; perHour: number; perMonth: number; util: number; scrap: number; why: string[]; advice: string[]; upkeep: number; salary: number; table: { workers: number; lines: number; perDay: number }[]; trucks: number }
export function report(s: GameState, b: Business): FacReport {
  const ln = linesOf(b), cap = PR.slots(b, s), jobs = PR.jobBatches(b), units = laborUnits(s, b), conc = Math.max(1, Math.min(cap, jobs || cap)), factor = laborFactor(s, b, conc);
  const rec = PR.RECIPES.filter((r) => r.sector === b.type), best = rec.reduce((a, r) => (r.out[1] / r.days > (a ? a.out[1] / a.days : 0) ? r : a), null as PR.Recipe | null);
  const perDay = best ? cap * (best.out[1] / best.days) * eqSpeed(s, b) * factor * (1 - scrapRate(s, b)) : 0, why: string[] = [], advice: string[] = [], st = wfStations(b);
  if (ln > 0 && factor < 0.95) { why.push(`İşgücü yetersiz: ${units.toFixed(0)} verimli işgücü / ${LINE.crew * conc} gerekli (hız ×${factor.toFixed(2)})`); advice.push(`Toplu işçi al (≈${Math.ceil(Math.max(0, LINE.crew * conc - units))} işgücü eksik)`); }
  if (ln > 0 && WF_co(b) < 0.9) { why.push(`Koordinasyon: yönetim kapasitesi yetersiz (×${WF_co(b).toFixed(2)})`); advice.push("Vardiya amiri/yönetici al (amir 25 kişiyi yönetir)"); }
  if (ln > 0 && b.staff > st) { why.push(`İstasyon darboğazı: ${b.staff} işçi / ${st} istasyon`); advice.push("Yeni hat veya ikinci vardiya ekle"); }
  if (ln > 0 && jobs < cap * 0.5) { why.push(`Hat boş: ${jobs}/${cap} parti çalışıyor`); advice.push("Üretim emri ver (stok/hammadde yeterli mi kontrol et)"); }
  if (PR.invCount(b) > PR.warehouseCap(b) * 0.9) { why.push("Depo dolu"); advice.push("Ürünü sat veya sevk et; depo kapasitesi sınırda"); }
  if (b.waste && b.waste.n > 0 && scrapRate(s, b) > 0.05) { why.push(`Fire oranı %${(scrapRate(s, b) * 100).toFixed(1)}`); advice.push("Kalite kontrol çalışanı al"); }
  if (!ln && isFactory(b)) advice.push("İlk üretim hattını kur: işçi ve parti kapasitesi ölçeklenir");
  const table = [100, 200, 1000].map((w) => { const l = Math.ceil(w / LINE.stations), bc = l * LINE.batches; return { workers: w, lines: l, perDay: best ? Math.round(bc * (best.out[1] / best.days) * 100) / 100 : 0 }; });
  return { isFactory: isFactory(b), lines: ln, building: (fac(b)?.pend ?? []).reduce((a, p) => a + p.n, 0), tier: tierOf(ln)?.name ?? null, maxLines: maxLines(b), batchCap: cap, stationsCap: st, units, need: LINE.crew * conc, factor, perDay, perHour: perDay / 24, perMonth: perDay * 30, util: cap > 0 ? jobs / cap : 0, scrap: scrapRate(s, b), why, advice, upkeep: upkeepPerDay(b), salary: E.monthlyPay(b) / 30, table, trucks: trucks(b).length };
}
