/**
 * 20 aşama / Aşama 7: tedarik (tedarikçi, kalite, gecikme), otomatik sipariş, eksik malzeme uyarısı, bozulma kaydı ve ekipman (capex + günlük bakım/enerji, arıza/duruş).
 * Hepsi OYUN KURGUSUdur: tedarikçiler "NPC"dir, fiyatlar oyun dengesi verisidir. Saf fonksiyonlar; GameState'i klonlayıp döner.
 * Muhasebe yöntemi (tek): ekipman alımı = nakit capex (anında); aşınma payı = doğrusal defter değeri (nakit değil, yalnız gösterim); bakım + enerji = günlük nakit gider (ayrıca amortisman gideri YOKTUR → çift sayım yok).
 */
import { supplyDisc } from "./bayi";
import * as PR from "./production";
import { SECTOR_MAP } from "./data";
import type { Business, GameState } from "./types";

type R = { ok: true; s: GameState; msg?: string } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const money = (n: number) => Math.round(n * 100) / 100;
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const biz = (n: GameState, uid: string) => n.businesses.find((b) => b.uid === uid);
const locked = (s: GameState) => Math.min(Math.max(0, s.money), Math.max(0, (s.pf ?? 0) + (s.gesc ?? 0)));   // bankops.lockedFunds ile aynı (döngüsel import olmasın diye burada)
const freeMoney = (s: GameState) => Math.max(0, s.money - locked(s));

// ---------- tedarikçiler ----------
export type Grade = "A" | "B" | "C";
export interface Supplier { id: string; name: string; prem: number; lead: number; grade: Grade; late: number }
/** prem: spot fiyat çarpanı · lead: gün · late: ek gecikme olasılığı (0–1, sipariş+gün hash'iyle deterministik) · grade: kalite (verim çarpanı). */
export const SUPPLIERS: Supplier[] = [
  { id: "std", name: "NPC Toptancı (standart)", prem: 1.05, lead: 0, grade: "B", late: 0 },
  { id: "ucuz", name: "NPC Ucuz Tedarik", prem: 0.96, lead: 2, grade: "C", late: 0.3 },
  { id: "prem", name: "NPC Premium Tedarik", prem: 1.18, lead: 1, grade: "A", late: 0.1 },
];
export const SUP_MAP: Record<string, Supplier> = Object.fromEntries(SUPPLIERS.map((x) => [x.id, x]));
export const GRADE_YIELD: Record<Grade, number> = { A: 1.05, B: 1, C: 0.95 };
export const inbound = (b: Business, pid?: string) => (b.orders ?? []).reduce((a, o) => a + (pid && o.pid !== pid ? 0 : o.qty), 0);
const supUnit = (s: GameState, pid: string, sup: Supplier) => money(PR.spot(pid, s.day) * sup.prem);

/** Siparişin gecikmesi: deterministik (işletme, ürün, gün). */
export function leadDays(uid: string, pid: string, day: number, sup: Supplier) { return sup.lead + (sup.late > 0 && (hash(uid + pid + Math.floor(day)) % 100) / 100 < sup.late ? 1 : 0); }

function placeOrder(n: GameState, b: Business, pid: string, q: number, supId: string): { ok: true; cost: number; days: number } | { ok: false; error: string } {
  const p = PR.PRODUCTS[pid], sup = SUP_MAP[supId]; if (!p || !sup) return { ok: false, error: "Ürün/tedarikçi bulunamadı" };
  if (p.kind === "mamul") return { ok: false, error: "Mamul ürün tedarikçiden alınmaz" }; if (pid === "energy") return { ok: false, error: "Enerji sipariş edilmez" };
  if (!(q >= 1)) return { ok: false, error: "Adet gir" }; if (b.paused) return { ok: false, error: "Faaliyet durdurulmuş" };
  if (PR.invCount(b) + inbound(b) + q > PR.warehouseCap(b)) return { ok: false, error: `Depo kapasitesi ${PR.warehouseCap(b)} (dolu ${PR.invCount(b)}, yolda ${inbound(b)})` };
  const unit = money(supUnit(n, pid, sup) * (1 - supplyDisc(b))), cost = money(unit * q); if (cost > freeMoney(n)) return { ok: false, error: "Yetersiz serbest nakit" };
  const days = leadDays(b.uid, pid, n.day, sup); n.money = money(n.money - cost); n.chainSeq = (n.chainSeq ?? 0) + 1;
  if (days <= 0) { PR.addLot(b, pid, q, unit, n.day); (b.inv![pid][b.inv![pid].length - 1] as any).q = sup.grade; }
  else (b.orders = b.orders ?? []).push({ id: n.chainSeq, pid, qty: q, unit, sup: supId, arrive: n.day + days, q: sup.grade });
  return { ok: true, cost, days };
}
/** Tedarikçiden sipariş: ödeme sipariş anında (nakit gider), depoya giriş teslimde (lot, kalite derecesi ile). */
export function orderGoods(s: GameState, uid: string, pid: string, qty: number, supId: string): R {
  const n = structuredClone(s), b = biz(n, uid); if (!b) return fail("İşletme bulunamadı");
  const r = placeOrder(n, b, pid, Math.floor(qty), supId); if (!r.ok) return fail(r.error);
  return { ok: true, s: n, msg: r.days > 0 ? `Sipariş verildi: ${Math.floor(qty)} ${PR.PRODUCTS[pid].unit} ${PR.PRODUCTS[pid].name}, ${r.days} gün sonra` : `${Math.floor(qty)} ${PR.PRODUCTS[pid].unit} ${PR.PRODUCTS[pid].name} depoya girdi` };
}
export function setReorder(s: GameState, uid: string, pid: string, min: number, qty: number, supId: string): R {
  const n = structuredClone(s), b = biz(n, uid), p = PR.PRODUCTS[pid]; if (!b || !p) return fail("İşletme/ürün bulunamadı");
  if (p.kind === "mamul" || pid === "energy") return fail("Bu ürün için otomatik sipariş kurulamaz"); if (!SUP_MAP[supId]) return fail("Tedarikçi bulunamadı");
  b.reorder = b.reorder ?? {};
  if (min <= 0 || qty <= 0) { delete b.reorder[pid]; delete b.reFail?.[pid]; return { ok: true, s: n, msg: "Otomatik sipariş kapatıldı" }; }
  if (!Number.isFinite(min) || !Number.isFinite(qty) || min > PR.warehouseCap(b) || qty > PR.warehouseCap(b)) return fail("Eşik/miktar depo kapasitesini aşamaz");
  if (Object.keys(b.reorder).length >= 12 && !b.reorder[pid]) return fail("En fazla 12 ürün için otomatik sipariş");
  b.reorder[pid] = { min: Math.floor(min), qty: Math.floor(qty), sup: supId }; return { ok: true, s: n, msg: "Otomatik sipariş ayarlandı" };
}

// ---------- uyarılar ----------
export interface Alert { kind: "missing" | "reorder" | "broken" | "expiring"; text: string }
export function alerts(s: GameState, b: Business): Alert[] {
  const out: Alert[] = [];
  for (const r of PR.RECIPES.filter((x) => x.sector === b.type)) for (const [pid, q] of r.inputs) {
    if (pid === "energy") continue; const have = PR.invCount(b, pid), soon = inbound(b, pid);
    if (have < q) out.push({ kind: "missing", text: `${r.name}: ${PR.PRODUCTS[pid].name} eksik (${have}${soon ? ` + yolda ${soon}` : ""} / ${q})` });
  }
  for (const [pid, m] of Object.entries(b.reFail ?? {})) out.push({ kind: "reorder", text: `Otomatik sipariş (${PR.PRODUCTS[pid]?.name ?? pid}): ${m}` });
  for (const e of b.eq ?? []) if (e.down > s.day) out.push({ kind: "broken", text: `${EQ_MAP[e.model]?.name ?? e.model} arızalı (${Math.ceil(e.down - s.day)} gün)` });
  for (const [pid, lots] of Object.entries(b.inv ?? {})) { const sh = PR.PRODUCTS[pid].shelf; if (sh > 0) for (const l of lots) if (sh - (s.day - l.day) <= 1) { out.push({ kind: "expiring", text: `${PR.PRODUCTS[pid].name} partisi yarın bozulacak (${Math.round(l.n)} ${PR.PRODUCTS[pid].unit})` }); break; } }
  return out;
}
/** Depo özeti (ekran için): ürün başına miktar, ağırlıklı birim maliyet, en eski lot yaşı, rezerve (süren işlere ayrılmış girdi), yolda. */
export function stockView(s: GameState, b: Business) {
  const reserved: Record<string, number> = {};
  for (const j of b.jobs ?? []) for (const [pid, q] of PR.RECIPE_MAP[j.rid].inputs) if (pid !== "energy") reserved[pid] = (reserved[pid] ?? 0) + q * j.batches;
  const rows = Object.entries(b.inv ?? {}).map(([pid, lots]) => { const n = lots.reduce((a, l) => a + l.n, 0), v = lots.reduce((a, l) => a + l.n * l.cost, 0); return { pid, n, unit: n ? money(v / n) : 0, value: money(v), age: Math.max(0, ...lots.map((l) => s.day - l.day)), lots: lots.length, reserved: reserved[pid] ?? 0, inbound: inbound(b, pid) }; });
  return rows;
}

// ---------- ekipman ----------
export type EqKind = "mutfak" | "perakende" | "sanayi";
export interface EqModel { id: string; name: string; kind: EqKind; grade: Grade; level: number; price: number; energy: number; maint: number; speed: number; cap: number; life: number; minLevel: number }
const M = (id: string, name: string, kind: EqKind, grade: Grade, level: number, price: number, energy: number, maint: number, speed: number, cap: number, life: number, minLevel: number): EqModel => ({ id, name, kind, grade, level, price, energy, maint, speed, cap, life, minLevel });
/** speed: üretim süresi çarpanı (1.1 = %10 hızlı) · cap: ek üretim yuvası (parti) · life: kullanım ömrü (oyun günü). Hepsi oyun dengesi verisidir. */
export const EQ_MODELS: EqModel[] = [
  M("firin1", "Endüstriyel fırın (Standart)", "mutfak", "C", 1, 18000, 12, 40, 1.05, 0, 720, 3), M("firin2", "Endüstriyel fırın (Pro)", "mutfak", "B", 2, 42000, 18, 70, 1.12, 1, 900, 8), M("firin3", "Endüstriyel fırın (Elit)", "mutfak", "A", 3, 95000, 26, 120, 1.2, 1, 1200, 15),
  M("ocak1", "Ocak + davlumbaz", "mutfak", "B", 1, 14000, 10, 35, 1.05, 0, 720, 2), M("buz1", "Endüstriyel buzdolabı", "mutfak", "B", 1, 12000, 8, 25, 1, 0, 900, 2),
  M("mikser1", "Hazırlık mikseri", "mutfak", "B", 1, 7000, 4, 15, 1.08, 0, 600, 1), M("bulasik1", "Bulaşık makinesi", "mutfak", "B", 1, 9000, 6, 20, 1, 0, 600, 2),
  M("pos1", "POS / kasa sistemi", "perakende", "B", 1, 5000, 1, 10, 1, 0, 800, 1), M("pos2", "POS Pro (barkod + stok)", "perakende", "A", 2, 16000, 2, 25, 1.05, 0, 1000, 8), M("paket1", "Paketleme istasyonu", "perakende", "B", 1, 8000, 3, 15, 1.1, 0, 700, 2),
  M("vitrin1", "Sunum vitrini", "perakende", "B", 1, 9000, 3, 12, 1, 0, 1000, 1), M("rampa1", "Servis rampası", "perakende", "B", 1, 15000, 0, 10, 1, 0, 1500, 4), M("kiosk1", "Self-servis kiosk", "perakende", "A", 2, 24000, 2, 30, 1.1, 0, 800, 6),
  M("hat1", "Üretim hattı (Standart)", "sanayi", "C", 1, 350000, 90, 400, 1.05, 1, 1200, 10), M("hat2", "Üretim hattı (Pro)", "sanayi", "B", 2, 900000, 140, 800, 1.15, 2, 1500, 25), M("hat3", "Üretim hattı (Elit)", "sanayi", "A", 3, 2200000, 210, 1500, 1.3, 3, 2000, 45),
  M("fork1", "Forklift", "sanayi", "B", 1, 120000, 30, 150, 1, 0, 1000, 5), M("pack2", "Paketleme hattı", "sanayi", "B", 1, 260000, 50, 250, 1.1, 0, 1000, 8),
];
export const EQ_MAP: Record<string, EqModel> = Object.fromEntries(EQ_MODELS.map((m) => [m.id, m]));
const KITCHEN = new Set(["restoran", "kafe", "fastfood", "lokanta", "kofte", "firin", "cay", "kasap", "balik", "dondurma", "otel", "pansiyon"]);
export const eqKindOf = (type: string): EqKind[] => { const g = SECTOR_MAP[type]?.group; const k: EqKind[] = []; if (KITCHEN.has(type)) k.push("mutfak"); if (g === "Üretim" || ["depo", "lojistik", "kargo"].includes(type)) k.push("sanayi"); if (!k.length || g === "Perakende" || g === "Hizmet") k.push("perakende"); return k; };
export const modelsFor = (type: string) => { const ks = eqKindOf(type); return EQ_MODELS.filter((m) => ks.includes(m.kind)); };
export const EQ_MAX = 12;
export const eqWorking = (s: GameState, e: { down: number; cond: number }) => e.down <= s.day && e.cond > 0;
/** Doğrusal defter değeri (nakit değil): fiyat × (1 − yaş/ömür), en az %10 hurda değeri. */
export const bookValue = (s: GameState, e: { model: string; bought: number }) => { const m = EQ_MAP[e.model]; return m ? money(m.price * Math.max(0.1, 1 - (s.day - e.bought) / m.life)) : 0; };
export const eqSlots = (s: GameState, b: Business) => (b.eq ?? []).reduce((a, e) => a + (eqWorking(s, e) ? EQ_MAP[e.model]?.cap ?? 0 : 0), 0);
/** Üretim hızı: çalışan ekipmanların en iyisi (birikmez; ikinci aynı makine yuva ekler, hız eklemez). Durmuş/ömrü bitmiş ekipman hız vermez. */
export const eqSpeed = (s: GameState, b: Business) => Math.max(1, ...(b.eq ?? []).filter((e) => eqWorking(s, e)).map((e) => EQ_MAP[e.model]?.speed ?? 1));
export function buyEquip(s: GameState, uid: string, model: string): R {
  const n = structuredClone(s), b = biz(n, uid), m = EQ_MAP[model]; if (!b || !m) return fail("İşletme/model bulunamadı");
  if (!modelsFor(b.type).some((x) => x.id === model)) return fail("Bu ekipman bu sektöre uygun değil"); if (b.paused) return fail("Faaliyet durdurulmuş");
  if (b.level < m.minLevel) return fail(`İşletme seviyesi ${m.minLevel} gerekli`); if ((b.eq ?? []).length >= EQ_MAX) return fail(`En fazla ${EQ_MAX} ekipman`);
  if (m.price > freeMoney(n)) return fail("Yetersiz serbest nakit");
  n.money = money(n.money - m.price); n.chainSeq = (n.chainSeq ?? 0) + 1; b.invested += m.price;
  (b.eq = b.eq ?? []).push({ id: n.chainSeq, model, bought: n.day, cond: 100, down: 0, spent: 0 }); return { ok: true, s: n, msg: `${m.name} kuruldu` };
}
/** Satış: defter değerinin %40'ı (ikinci el). Arızalı olsa da satılır. */
export function sellEquip(s: GameState, uid: string, id: number): R {
  const n = structuredClone(s), b = biz(n, uid), e = b?.eq?.find((x) => x.id === id); if (!b || !e) return fail("Ekipman bulunamadı");
  const v = money(bookValue(n, e) * 0.4); n.money = money(n.money + v); b.eq = b.eq!.filter((x) => x.id !== id); return { ok: true, s: n, msg: `Ekipman satıldı: ${v.toLocaleString("tr-TR")} TL` };
}
/** Bakımı yeniletme: durumu %100'e çeker; bedel fiyatın %12'si. Ömrü dolan (cond=0) ekipman bakımla canlanmaz, değiştirilmelidir. */
export function overhaulEquip(s: GameState, uid: string, id: number): R {
  const n = structuredClone(s), b = biz(n, uid), e = b?.eq?.find((x) => x.id === id); if (!b || !e) return fail("Ekipman bulunamadı");
  if (e.cond <= 0) return fail("Ömrü dolmuş ekipman değiştirilmeli"); const c = money(EQ_MAP[e.model].price * 0.12); if (c > freeMoney(n)) return fail("Yetersiz serbest nakit");
  n.money = money(n.money - c); e.cond = 100; e.spent += c; return { ok: true, s: n, msg: `Genel bakım yapıldı (${c.toLocaleString("tr-TR")} TL)` };
}

// ---------- zaman adımı (chainStep'ten çağrılır) ----------
/** Siparişleri teslim al, otomatik siparişleri ver, ekipman bakım/enerji giderini düş, aşınma + arıza uygula. Ekipman giderini (TL) döner. */
export function supplyStep(s: GameState, dt: number): number {
  let eqExp = 0; const end = s.day + dt;
  for (const b of s.businesses) {
    for (const o of [...(b.orders ?? [])]) if (end >= o.arrive) { PR.addLot(b, o.pid, o.qty, o.unit, o.arrive); const ls = b.inv![o.pid]; (ls[ls.length - 1] as any).q = o.q; b.orders = b.orders!.filter((x) => x.id !== o.id); }
    if (!b.paused) for (const [pid, rule] of Object.entries(b.reorder ?? {})) {
      const have = PR.invCount(b, pid) + inbound(b, pid); if (have >= rule.min) { delete b.reFail?.[pid]; continue; }
      const q = Math.min(rule.qty, PR.warehouseCap(b) - PR.invCount(b) - inbound(b)); const sv = s.day; s.day = end;
      const r = q >= 1 ? placeOrder(s, b, pid, q, rule.sup) : ({ ok: false, error: "Depo dolu" } as const); s.day = sv;
      if (r.ok) delete b.reFail?.[pid]; else (b.reFail = b.reFail ?? {})[pid] = r.error;
    }
    for (const e of b.eq ?? []) {
      const m = EQ_MAP[e.model]; if (!m || e.cond <= 0) continue;
      const day = Math.floor(end), wasDown = e.down > s.day;
      const run = b.paused ? 0 : 1;                               // durmuş işletmede enerji/bakım gideri ve aşınma yok
      const cost = run * (m.maint + m.energy * PR.spot("energy", day)) * dt; const pay = Math.min(cost, freeMoney(s)), paid = pay >= cost - 1e-9;
      s.money = money(s.money - pay); eqExp += pay; e.spent += pay;
      e.cond = Math.max(0, e.cond - run * (100 / m.life) * (paid ? 1 : 3) * dt);          // bakım ödenmezse 3× aşınır
      const age = (end - e.bought) / m.life;
      const p = run * (0.004 + (1 - e.cond / 100) * 0.05 + Math.max(0, age - 1) * 0.1) * Math.min(dt, 3);   // arıza olasılığı: durum kötüleştikçe ve ömür aşıldıkça artar
      if (!wasDown && (hash(b.uid + e.id + day) % 10000) / 10000 < p) { const dur = 1 + (hash(e.id + b.uid + day) % 3), fee = money(m.price * 0.03); const f = Math.min(fee, freeMoney(s)); s.money = money(s.money - f); eqExp += f; e.spent += f; e.down = end + dur + (f < fee ? 2 : 0); }
    }
  }
  return eqExp;
}
