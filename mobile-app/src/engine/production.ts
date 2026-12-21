/**
 * Aşama 7: üretim, depo, lojistik, tedarik zinciri ve ticari sözleşme.
 * Ürün/tarif/fiyatlar OYUN DENGESİ verisidir (gerçek piyasa verisi değildir). Alıcılar "NPC" olarak etiketlidir; sözleşmeler gerçek para değildir.
 * Mevcut sektör geliri (soyut ciro) korunur; üretim bunun ÜSTÜNE isteğe bağlı, kapasiteyle sınırlı ek faaliyettir. Girdi/enerji/taşıma maliyeti gerçek düşer.
 */
import { CITY_MAP } from "./cities";
import { countryOfCity } from "./world";
import { SECTOR_MAP } from "./data";
import type { Business, GameState, Contract } from "./types";
import { lineBatches, batchDays, applyScrap } from "./factory";
import { eqSlots, eqSpeed, supplyStep, GRADE_YIELD } from "./supply";

export type Kind = "ham" | "yari" | "mamul";
export interface Product { id: string; name: string; kind: Kind; unit: string; price: number; shelf: number; weight: number }
const P = (id: string, name: string, kind: Kind, unit: string, price: number, shelf = 0, weight = 1): Product => ({ id, name, kind, unit, price, shelf, weight });
export const PRODUCTS: Record<string, Product> = Object.fromEntries([
  P("energy", "Enerji", "ham", "kWh", 5, 0, 0), P("wheat", "Buğday", "ham", "kg", 10), P("seed", "Tohum", "ham", "kg", 20), P("milk", "Çiğ süt", "ham", "lt", 10, 3), P("feed", "Yem", "ham", "kg", 6),
  P("cotton", "Pamuk", "ham", "kg", 25), P("iron", "Demir cevheri", "ham", "kg", 8),
  P("timber", "Kereste", "ham", "m³", 120), P("paper", "Kâğıt hamuru", "ham", "kg", 9), P("chips", "Elektronik komponent", "ham", "adet", 55),
  P("flour", "Un", "yari", "kg", 15), P("fabric", "Kumaş", "yari", "m", 36), P("steel", "Çelik", "yari", "kg", 20),
  P("furniture", "Mobilya", "mamul", "adet", 1100, 0, 20), P("packaging", "Ambalaj", "mamul", "adet", 4.5, 0, 0.5), P("electronics", "Elektronik cihaz", "mamul", "adet", 140, 0, 1.5), P("bread", "Ekmek", "mamul", "adet", 4.2, 3, 0.3), P("dairy", "Süt ürünleri", "mamul", "kg", 14, 7), P("garment", "Hazır giyim", "mamul", "adet", 90, 0, 0.4), P("carparts", "Araç parçası", "mamul", "adet", 52, 0, 2),
].map((x) => [x.id, x]));
export interface Recipe { id: string; sector: string; name: string; inputs: [string, number][]; out: [string, number]; days: number; yieldVar?: number }
export const RECIPES: Recipe[] = [
  { id: "r_wheat", sector: "tarim", name: "Buğday hasadı", inputs: [["seed", 25], ["energy", 10]], out: ["wheat", 60], days: 1, yieldVar: 0.25 },
  { id: "r_milk", sector: "hayvancilik", name: "Süt üretimi", inputs: [["feed", 50], ["energy", 10]], out: ["milk", 40], days: 0.5 },
  { id: "r_flour", sector: "un", name: "Un öğütme", inputs: [["wheat", 100], ["energy", 10]], out: ["flour", 80], days: 0.5 },
  { id: "r_bread", sector: "firin", name: "Ekmek pişirme", inputs: [["flour", 40], ["energy", 20]], out: ["bread", 200], days: 0.25 },
  { id: "r_dairy", sector: "gidafab", name: "Süt işleme", inputs: [["milk", 90], ["energy", 20]], out: ["dairy", 90], days: 0.5 },
  { id: "r_fabric", sector: "tekstil", name: "Kumaş dokuma", inputs: [["cotton", 100], ["energy", 30]], out: ["fabric", 80], days: 1 },
  { id: "r_garment", sector: "tekstil", name: "Hazır giyim dikimi", inputs: [["fabric", 50], ["energy", 10]], out: ["garment", 25], days: 1 },
  { id: "r_steel", sector: "demircelik", name: "Çelik üretimi", inputs: [["iron", 200], ["energy", 200]], out: ["steel", 150], days: 1 },
  { id: "r_furn", sector: "mobfab", name: "Mobilya üretimi", inputs: [["timber", 100], ["energy", 40]], out: ["furniture", 12], days: 1 },
  { id: "r_pack", sector: "ambalaj", name: "Ambalaj üretimi", inputs: [["paper", 120], ["energy", 30]], out: ["packaging", 300], days: 0.5 },
  { id: "r_elec", sector: "elekfab", name: "Elektronik montaj", inputs: [["chips", 40], ["energy", 80]], out: ["electronics", 20], days: 1 },
  { id: "r_oparca", sector: "otoparca", name: "Otomotiv parça üretimi", inputs: [["steel", 120], ["energy", 60]], out: ["carparts", 60], days: 1 },
  { id: "r_parts", sector: "demircelik", name: "Araç parçası dökümü", inputs: [["steel", 100], ["energy", 50]], out: ["carparts", 50], days: 1 },
];
export const RECIPE_MAP: Record<string, Recipe> = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
/** Aşağı akış tüketimi: sektör → [ürün, gün başına 1. seviye ihtiyaç]. Stok varsa tüketilir ve satın alma gideri düşer (üst sınır: opex'in %30'u). */
export const CONSUMES: Record<string, [string, number][]> = {
  market: [["bread", 60], ["dairy", 20]], restoran: [["flour", 12], ["dairy", 8]], kafe: [["dairy", 6], ["bread", 20]], fastfood: [["bread", 50]],
  giyim: [["garment", 3]], butik: [["garment", 1]], mobilya: [["furniture", 1]], lokanta: [["flour", 10], ["dairy", 6]], kofte: [["flour", 6]], galeri: [["carparts", 2]], tamir: [["carparts", 6]], yedekparca: [["carparts", 10]], luxgaleri: [["carparts", 1]],
};
export const producesSector = (type: string) => RECIPES.some((r) => r.sector === type);
export const chainSector = (type: string) => producesSector(type) || !!CONSUMES[type];

const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
/** Piyasa fiyatı: deterministik ±%10 dalga (gün, ürün). Enerji sabit değil, hafif oynak. */
export const spot = (pid: string, day: number) => { const p = PRODUCTS[pid], h = hash(pid); return Math.round(p.price * (1 + 0.07 * Math.sin(day / 9 + h) + 0.03 * Math.sin(day / 3.1 + h * 2)) * 100) / 100; };
export const BUY_PREMIUM = 1.05, NPC_DISCOUNT = 0.92;
export const warehouseCap = (b: Business) => 500 + 100 * b.level;
export const invCount = (b: Business, pid?: string) => Object.entries(b.inv ?? {}).reduce((a, [k, l]) => a + (pid && k !== pid ? 0 : l.reduce((x, y) => x + y.n, 0)), 0);
const transitTo = (s: GameState, uid: string) => (s.ships ?? []).filter((x) => x.to === uid).reduce((a, x) => a + x.lots.reduce((y, z) => y + z.n, 0), 0);
export const slots = (b: Business, s?: GameState) => 1 + Math.floor(b.level / 6) + (s ? eqSlots(s, b) : 0) + lineBatches(b);      // Aşama 12: hat başına +4 eşzamanlı parti
export const jobBatches = (b: Business) => (b.jobs ?? []).reduce((a, j) => a + j.batches, 0);

type R = { ok: true; s: GameState; msg?: string } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const money = (n: number) => Math.round(n * 100) / 100;
const biz = (n: GameState, uid: string) => n.businesses.find((b) => b.uid === uid);
export function addLot(b: Business, pid: string, n: number, unitCost: number, day: number, ref?: string) { b.inv = b.inv ?? {}; (b.inv[pid] = b.inv[pid] ?? []).push(ref ? { n, cost: unitCost, day, ref } : { n, cost: unitCost, day }); }
/** FIFO ile adet çeker; toplam maliyeti döner (yetersizse null). */
export function take(b: Business, pid: string, qty: number, ignoreReserve = false): { cost: number; lots: { n: number; cost: number; day: number; q?: "A" | "B" | "C"; ref?: string }[] } | null {
  const have = invCount(b, pid) - (ignoreReserve ? 0 : ((b.onl as any)?.res?.[pid] ?? 0)); if (have + 1e-9 < qty) return null;      // online siparişe ayrılmış (rezerve) stok başka işe verilmez
  const lots = (b.inv?.[pid] ?? []).sort((a, c) => a.day - c.day); let need = qty, cost = 0; const out: { n: number; cost: number; day: number; q?: "A" | "B" | "C" }[] = [];
  while (need > 1e-9 && lots.length) { const l = lots[0], u = Math.min(l.n, need); out.push({ n: u, cost: l.cost, day: l.day, q: l.q, ref: (l as any).ref } as any); cost += u * l.cost; need -= u; l.n -= u; if (l.n <= 1e-9) lots.shift(); }
  if (b.inv && !lots.length) delete b.inv[pid]; return { cost, lots: out };
}

/** Ham madde/ara ürünü piyasadan al (NPC tedarikçi, spot × %5 prim). */
export function buyGoods(s: GameState, uid: string, pid: string, qty: number): R {
  const n = structuredClone(s), b = biz(n, uid), p = PRODUCTS[pid]; if (!b || !p) return fail("Ürün/işletme bulunamadı");
  if (p.kind === "mamul") return fail("Mamul ürün piyasadan alınmaz; üret ya da başka şubeden sevk et");
  const q = Math.floor(qty); if (!(q >= 1)) return fail("Adet gir"); if (b.paused) return fail("Faaliyet durdurulmuş");
  if (pid !== "energy" && invCount(b) + transitTo(n, uid) + q > warehouseCap(b)) return fail(`Depo kapasitesi ${warehouseCap(b)} (dolu ${invCount(b)})`);
  const unit = money(spot(pid, n.day) * BUY_PREMIUM), cost = money(unit * q); if (cost > n.money) return fail("Yetersiz nakit");
  n.money = money(n.money - cost); addLot(b, pid, q, unit, n.day); return { ok: true, s: n, msg: `${q} ${p.unit} ${p.name} alındı` };
}
export function startJob(s: GameState, uid: string, rid: string, batches: number): R {
  const n = structuredClone(s), b = biz(n, uid), r = RECIPE_MAP[rid]; if (!b || !r) return fail("İşletme/tarif bulunamadı");
  if (b.type !== r.sector) return fail("Bu tarif bu işletmede yapılamaz"); if (b.paused) return fail("Faaliyet durdurulmuş");
  const k = Math.floor(batches); if (!(k >= 1)) return fail("Parti sayısı gir");
  if (b.staff < SECTOR_MAP[b.type].minStaff) return fail("Önce minimum kadroyu tamamla");
  if (jobBatches(b) + k > slots(b, n)) return fail(`Üretim kapasitesi ${slots(b, n)} parti (şu an ${jobBatches(b)})`);
  const outN = r.out[1] * k; if (invCount(b) + transitTo(n, uid) + outN > warehouseCap(b) + r.inputs.reduce((a, [pid, q]) => a + (pid === "energy" ? 0 : q * k), 0)) return fail("Depo kapasitesi yetmez: ürün sığmayacak");
  let cost = 0; for (const [pid, q] of r.inputs) { if (invCount(b, pid) < q * k) return fail(`${PRODUCTS[pid].name} yetersiz (${q * k} ${PRODUCTS[pid].unit} gerekli)`); }
  let qn = 0, qs = 0;
  for (const [pid, q] of r.inputs) { const tk = take(b, pid, q * k)!; cost += tk.cost; if (pid !== "energy") for (const l of tk.lots) { qn += l.n; qs += l.n * GRADE_YIELD[l.q ?? "B"]; } }      // atomik rezerve: ya hepsi ya hiçbiri (önce kontrol edildi); girdi kalite derecesi verimi etkiler
  const yq = qn > 0 ? qs / qn : 1;
  n.chainSeq = (n.chainSeq ?? 0) + 1; (b.jobs = b.jobs ?? []).push({ id: n.chainSeq, rid, batches: k, end: n.day + batchDays(n, b, rid, jobBatches(b) + k), ref: `${b.uid.slice(-4)}-${n.chainSeq}`, cost: money(cost), yq });
  return { ok: true, s: n, msg: `${r.name} başladı (${k} parti)` };
}
/** İptal: girdilerin %90'ı (parti maliyetiyle) depoya döner; %10 fire. Enerji iade edilmez. */
export function cancelJob(s: GameState, uid: string, id: number): R {
  const n = structuredClone(s), b = biz(n, uid); const j = b?.jobs?.find((x) => x.id === id); if (!b || !j) return fail("İş bulunamadı");
  const r = RECIPE_MAP[j.rid]; for (const [pid, q] of r.inputs) if (pid !== "energy") addLot(b, pid, Math.floor(q * j.batches * 0.9), (j.cost / Math.max(1, r.inputs.filter(([x]) => x !== "energy").reduce((a, [, y]) => a + y * j.batches, 0))), n.day);
  b.jobs = b.jobs!.filter((x) => x.id !== id); return { ok: true, s: n, msg: "Üretim iptal edildi (%10 fire)" };
}
/** NPC alıcıya sat: spot × %92; ürün/gün/işletme için sınırlı talep (gerçek alıcı değil, açıkça NPC). */
export const npcDemand = (b: Business, pid: string) => Math.floor((8000 / PRODUCTS[pid].price) * (1 + 0.1 * b.level));
export function sellGoods(s: GameState, uid: string, pid: string, qty: number): R {
  const n = structuredClone(s), b = biz(n, uid), p = PRODUCTS[pid]; if (!b || !p) return fail("Ürün/işletme bulunamadı"); if (pid === "energy") return fail("Enerji satılmaz");
  const q = Math.floor(qty); if (!(q >= 1)) return fail("Adet gir"); const d = Math.floor(n.day);
  const rec = (b.sold = b.sold ?? {})[pid] ?? { d, n: 0 }; const used = rec.d === d ? rec.n : 0, room = npcDemand(b, pid) - used;
  if (q > room) return fail(`NPC alıcı bugün en fazla ${Math.max(0, room)} ${p.unit} alır`);
  const t = take(b, pid, q); if (!t) return fail("Yetersiz stok");
  const rev = money(spot(pid, n.day) * NPC_DISCOUNT * q); n.money = money(n.money + rev); b.sold[pid] = { d, n: used + q }; b.totalEarned += rev - t.cost;
  return { ok: true, s: n, msg: `${q} ${p.unit} ${p.name} NPC alıcıya satıldı: ${rev.toLocaleString("tr-TR")} TL` };
}

// ---------- lojistik ----------
export function route(from: Business, to: Business): { days: number; mult: number; customs: number; label: string } {
  const a = from.city ?? 0, c = to.city ?? 0;
  if (countryOfCity(a).id !== countryOfCity(c).id) return { days: 5, mult: 3, customs: 0.04, label: "Ülkeler arası" };
  if (a === c) return { days: 0.25, mult: 0.2, customs: 0, label: "Aynı şehir" };
  if (CITY_MAP[a]?.region === CITY_MAP[c]?.region) return { days: 0.6, mult: 0.5, customs: 0, label: "Aynı bölge" };
  return { days: 1.5, mult: 1, customs: 0, label: "Şehirler arası" };
}
export const SHIP_RATE = 0.6;   // TL / (kg × rota çarpanı)
export function shipQuote(s: GameState, from: Business, to: Business, pid: string, qty: number) {
  const r = route(from, to), p = PRODUCTS[pid], hasLog = s.businesses.some((x) => x.type === "lojistik" && !x.paused);
  const fuel = qty * p.weight * SHIP_RATE * r.mult * (hasLog ? 0.7 : 1), customs = qty * p.price * r.customs;
  return { ...r, cost: money(fuel + customs), fuel: money(fuel), customsFee: money(customs), hasLog };
}
export function shipGoods(s: GameState, fromUid: string, toUid: string, pid: string, qty: number): R { return shipGoodsRaw(s, fromUid, toUid, pid, qty); }
/** forceCost verilirse taşıma bedeli olarak o tutar (kendi araç yakıtı) kullanılır; verilmezse taşıyıcı (carrier) tarifesi. */
export function shipGoodsRaw(s: GameState, fromUid: string, toUid: string, pid: string, qty: number, forceCost?: number): R {
  const n = structuredClone(s), a = biz(n, fromUid), c = biz(n, toUid), p = PRODUCTS[pid]; if (!a || !c || !p) return fail("İşletme/ürün bulunamadı");
  if (fromUid === toUid) return fail("Aynı işletmeye sevk edilemez"); if (pid === "energy") return fail("Enerji sevk edilmez");
  const q = Math.floor(qty); if (!(q >= 1)) return fail("Adet gir");
  if (invCount(c) + transitTo(n, toUid) + q > warehouseCap(c)) return fail(`Hedef depo kapasitesi yetmez (${warehouseCap(c)})`);
  const quote = shipQuote(n, a, c, pid, q); if (forceCost !== undefined) { quote.cost = forceCost; quote.customsFee = shipQuote(n, a, c, pid, q).customsFee; quote.cost = money(forceCost + quote.customsFee); } if (quote.cost > n.money) return fail("Yetersiz nakit: taşıma/gümrük ödenemez");
  const t = take(a, pid, q); if (!t) return fail("Kaynakta yetersiz stok");
  n.money = money(n.money - quote.cost); n.chainSeq = (n.chainSeq ?? 0) + 1;
  if ((a.city ?? 0) >= 1000 !== ((c.city ?? 0) >= 1000) || Math.floor(((a.city ?? 0) - 1) / 1000) !== Math.floor(((c.city ?? 0) - 1) / 1000)) n.shipN = (n.shipN ?? 0) + 1;     // sınır ötesi sevkiyat = ihracat rozeti
  (n.ships = n.ships ?? []).push({ id: n.chainSeq, from: fromUid, to: toUid, pid, lots: t.lots.map((l) => ({ ...l, cost: l.cost + quote.cost / q })), arrive: n.day + quote.days });
  return { ok: true, s: n, msg: `${q} ${p.unit} ${p.name} yolda (${quote.label}, ${quote.days} gün, ${quote.cost.toLocaleString("tr-TR")} TL)` };
}

// ---------- sözleşmeler (NPC toptan alıcı; gerçek para değil) ----------
export interface Offer { id: string; buyer: string; pid: string; qty: number; price: number; due: number; deposit: number }
const BUYERS = ["NPC Toptan A.Ş.", "NPC Gıda Dağıtım", "NPC Tekstil Pazarı", "NPC Sanayi Tedarik"];
export const PEN_LATE = 1, PEN_CANCEL = 0.5;
/** Teklifler günden deterministik türer (10 günde bir yenilenir); kabul edilmiş olanlar listeden düşer. */
export function offers(s: GameState): Offer[] {
  const per = Math.floor(s.day / 10), pids = Object.values(PRODUCTS).filter((p) => p.kind !== "ham");
  const out: Offer[] = pids.map((p, i) => {
    const h = hash(p.id + per), qty = Math.max(20, Math.round((6000 / p.price) * (1 + (h % 5) * 0.4))), price = money(spot(p.id, per * 10) * 1.1), due = per * 10 + 8 + (h % 5);
    return { id: `o${per}-${p.id}`, buyer: BUYERS[h % BUYERS.length], pid: p.id, qty, price, due, deposit: money(qty * price * 0.1) };
  });
  const taken = new Set((s.contracts ?? []).map((c) => c.id)); return out.filter((o) => !taken.has(o.id) && o.due > s.day);
}
export function acceptContract(s: GameState, id: string): R {
  const o = offers(s).find((x) => x.id === id); if (!o) return fail("Teklif yok ya da süresi doldu");
  const n = structuredClone(s); if ((n.contracts ?? []).filter((c) => c.status === "acik").length >= 5) return fail("En fazla 5 açık sözleşme");
  if (o.deposit > n.money) return fail("Teminat için yetersiz nakit"); n.money = money(n.money - o.deposit);
  (n.contracts = n.contracts ?? []).push({ id: o.id, pid: o.pid, qty: o.qty, done: 0, price: o.price, due: o.due, deposit: o.deposit, status: "acik" });
  return { ok: true, s: n, msg: `Sözleşme kabul: ${o.qty} ${PRODUCTS[o.pid].unit} ${PRODUCTS[o.pid].name}` };
}
/** Kısmi teslimat: ödeme teslim edilen kadar, teminat orantılı iade. Kalan miktar aşılamaz (aynı ürün iki kez satılamaz). */
export function deliver(s: GameState, id: string, uid: string, qty: number): R {
  const n = structuredClone(s), c = n.contracts?.find((x) => x.id === id), b = biz(n, uid); if (!c || !b) return fail("Sözleşme/işletme bulunamadı");
  if (c.status !== "acik" && c.status !== "gecikti") return fail("Sözleşme kapalı"); const q = Math.floor(qty), left = c.qty - c.done;
  if (!(q >= 1)) return fail("Adet gir"); if (q > left) return fail(`Kalan teslimat ${left}`);
  const t = take(b, c.pid, q); if (!t) return fail("Yetersiz stok");
  const pay = money(q * c.price * (c.status === "gecikti" ? 0.85 : 1)), back = money(c.deposit * (q / c.qty) * (c.status === "gecikti" ? 0 : 1));
  n.money = money(n.money + pay + back); c.done += q; if (c.done >= c.qty) c.status = "tamam"; b.totalEarned += pay - t.cost;
  return { ok: true, s: n, msg: `${q} teslim edildi: ${pay.toLocaleString("tr-TR")} TL${back ? ` + teminat ${back.toLocaleString("tr-TR")} TL` : ""}` };
}
/** Kontrollü iptal: kalan teminatın %50'si kaybedilir, kalanı iade. */
export function cancelContract(s: GameState, id: string): R {
  const n = structuredClone(s), c = n.contracts?.find((x) => x.id === id); if (!c || c.status === "tamam" || c.status === "iptal") return fail("İptal edilemez");
  const rem = c.deposit * ((c.qty - c.done) / c.qty); n.money = money(n.money + (c.status === "gecikti" ? 0 : rem * (1 - PEN_CANCEL))); c.status = "iptal";
  return { ok: true, s: n, msg: "Sözleşme iptal edildi (teminatın yarısı kaybedildi)" };
}

/** Zaman adımı: işleri bitir, sevkiyatları ulaştır, bozulmayı uygula, vadesi geçen sözleşmeleri işaretle, aşağı akış tüketimi (opex tasarrufu). Tasarrufu (TL) döner. */
export function chainStep(s: GameState, dt: number, opexOf: (b: Business) => number, out?: { eq: number }): number {
  let saved = 0; const eqx = supplyStep(s, dt); if (out) out.eq = eqx;
  for (const b of s.businesses) {
    for (const j of [...(b.jobs ?? [])]) if (s.day + dt >= j.end) {
      const r = RECIPE_MAP[j.rid], yv = r.yieldVar ? 1 + r.yieldVar * Math.sin(hash(b.uid) + Math.floor(j.end) * 1.3) : 1;
      const q0 = Math.max(1, Math.floor(r.out[1] * j.batches * yv * (j.yq ?? 1))), qty = Math.max(1, applyScrap(s, b, q0, money(j.cost / q0))); addLot(b, r.out[0], qty, money(j.cost / q0), s.day + dt, (j as any).ref);
      b.jobs = b.jobs!.filter((x) => x.id !== j.id); b.totalEarned += 0;
    }
    for (const [pid, lots] of Object.entries(b.inv ?? {})) { const sh = PRODUCTS[pid].shelf; if (sh > 0) { const keep = lots.filter((l) => s.day + dt - l.day <= sh); for (const l of lots) if (!keep.includes(l)) { const w = (b.waste = b.waste ?? { n: 0, value: 0 }); w.n += l.n; w.value = money(w.value + l.n * l.cost); } b.inv![pid] = keep; if (!keep.length) delete b.inv![pid]; } }      // bozulan lot COGS değil, ayrı fire kaydı
    const need = CONSUMES[b.type];
    if (need && !b.paused) for (const [pid, per] of need) {
      const want = per * (1 + 0.1 * (b.level - 1)) * dt, have = invCount(b, pid), use = Math.min(want, have); if (use <= 0) continue;
      const val = use * spot(pid, s.day), cap = 0.3 * opexOf(b) * dt, sv = Math.min(val, cap);
      if (sv < val) { const frac = sv / val; take(b, pid, use * frac); } else take(b, pid, use);
      s.money = money(s.money + sv); saved += sv;
    }
  }
  for (const sh of [...(s.ships ?? [])]) if (s.day + dt >= sh.arrive) {
    const d = biz(s, sh.to); if (d) for (const l of sh.lots) { addLot(d, sh.pid, l.n, l.cost, l.day, (l as any).ref); const lt = d.inv![sh.pid][d.inv![sh.pid].length - 1]; if ((l as any).q) lt.q = (l as any).q; }
    s.ships = s.ships!.filter((x) => x.id !== sh.id);
  }
  for (const c of s.contracts ?? []) if (c.status === "acik" && s.day + dt > c.due) { c.status = "gecikti"; }
  return saved;
}
export function lateContracts(s: GameState): Contract[] { return (s.contracts ?? []).filter((c) => c.status === "gecikti"); }
