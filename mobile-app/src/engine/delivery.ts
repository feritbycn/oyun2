/**
 * 20 aşama / Aşama 9: online sipariş, hazırlık, paketleme, kurye filosu ve teslimat. Tamamı SİMÜLASYONDUR: müşteriler "NPC"dir, gerçek restoran/ödeme yoktur.
 * Zaman: oyun dakikası (1 gün = 1440 dk). Sipariş akışı: pending → accepted → prepared → packed → enroute → delivered (| canceled | rejected | refunded).
 * Muhasebe: online sipariş talebi, işletmenin soyut cirosunun bir PAYIDIR (ONLINE_SHARE). Online AÇIKKEN bu pay soyut ciroda yoktur; yalnız teslim edilen siparişler kazandırır → para ÇOĞALMAZ,
 * gelir %25 marj tavanı yoluna (economy.advance) girer. Kurye/araç giderleri aynı yoldan gider olarak düşer.
 * Otomasyon yalnız ilgili personel rolü varsa çalışır (online sorumlusu, paketleyici, kurye); çevrimdışıyken yalnız otomasyon ilerler, elle adımlar bekler ve süre dolunca iptal olur.
 */
import { SECTOR_MAP } from "./data";
import { CONSUMES, PRODUCTS, invCount, take } from "./production";
import { errorRate, cohortsOf } from "./workforce";
import { addReview, makeReview, REV_PROB } from "./reviews";
import { grossPerDay } from "./economy";
import type { Business, GameState } from "./types";

type R = { ok: true; s: GameState; msg?: string } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const money = (n: number) => Math.round(n * 100) / 100;
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const u01 = (s: string) => (hash(s) % 100000) / 100000;
const biz = (n: GameState, uid: string) => n.businesses.find((b) => b.uid === uid);
export const DAY_MIN = 1440;

export type OStatus = "pending" | "accepted" | "prepared" | "packed" | "enroute" | "delivered" | "canceled" | "rejected" | "refunded";
export interface Order { id: string; cust: string; item: string; qty: number; value: number; dist: number; t0: number; prep: number; promise: number; st: OStatus; tA?: number; tP?: number; tK?: number; tS?: number; tD?: number; veh?: number; ext?: boolean; fee?: number; need?: [string, number]; late?: number; used?: boolean; refund?: number; score?: number; wrong?: boolean; why?: string }
export interface Vehicle { id: number; lvl: number; cond: number; free: number; down: number; trips: number; bought: number }
export interface OnlineState { on: boolean; auto: { accept: boolean; pack: boolean; assign: boolean; ext: boolean }; seq: number; t: number; q: Order[]; hist: Order[]; res: Record<string, number>; veh: Vehicle[]; rating: number; rev: number; cost: number; st: { n: number; del: number; late: number; wrong: number; cancel: number; rej: number; ref: number; sumMin: number } }

/** Kurye motor seviyeleri (başlangıç simülasyon parametresi; gerçek motor performansı iddiası değildir). */
export const COURIER_MODELS = [
  { lvl: 1, name: "Ekonomik scooter", price: 30000, base: 60, img: "m1" }, { lvl: 2, name: "Şehir scooter", price: 60000, base: 50, img: "m2" }, { lvl: 3, name: "Profesyonel motor", price: 100000, base: 40, img: "m3" },
  { lvl: 4, name: "Premium elektrikli", price: 200000, base: 30, img: "m4" }, { lvl: 5, name: "Üst seviye filo motoru", price: 350000, base: 20, img: "m5" },
];
export const MIN_ROUTE = 20, REF_KM = 3, PATIENCE = 240, HOLD = 180, EXPIRE = 480, ONLINE_SHARE = 0.25, MAX_VEH = 200, MAX_ACTIVE = 80;
export const EXT_ROUTE = 75, EXT_FEE = 0.3;      // dış kurye hizmeti: sabit 75 dk, sipariş bedelinin %30'u (min 15 TL): masraflı alternatif
export const ONLINE_SECTORS = new Set(["restoran", "kafe", "fastfood", "lokanta", "kofte", "firin", "market", "manav", "bakkal", "kasap", "balik", "dondurma", "cicek", "giyim", "butik", "ayakkabi", "elektronik", "telefon", "aksesuar", "beyazesya", "mobilya", "eczane", "optik", "eticaret", "yedekparca"]);
export const eligible = (type: string) => ONLINE_SECTORS.has(type);
const FOOD = new Set(["restoran", "kafe", "fastfood", "lokanta", "kofte", "firin", "dondurma"]);
export const prepMin = (type: string) => FOOD.has(type) ? 15 : type === "eticaret" ? 20 : type === "market" || type === "manav" || type === "bakkal" ? 10 : 8;
export const newOnline = (): OnlineState => ({ on: false, auto: { accept: false, pack: false, assign: false, ext: false }, seq: 0, t: 0, q: [], hist: [], res: {}, veh: [], rating: 4, rev: 0, cost: 0, st: { n: 0, del: 0, late: 0, wrong: 0, cancel: 0, rej: 0, ref: 0, sumMin: 0 } });
const O = (b: Business): OnlineState => (b.onl as OnlineState | undefined) ?? newOnline();
export const staffRole = (b: Business, role: string) => cohortsOf(b).filter((c) => c.role === role).reduce((a, c) => a + c.n, 0);
export const driverCount = (b: Business) => staffRole(b, "kurye");
const driverStars = (b: Business) => { const c = cohortsOf(b).filter((x) => x.role === "kurye"); const n = c.reduce((a, x) => a + x.n, 0); return n ? c.reduce((a, x) => a + x.n * x.stars, 0) / n : 1; };
/** Talep çarpanı: puan 4 → 1.0; her puan ±%10 (ör. 5 → 1.10, 3 → 0.90). Teslim hızı memnuniyeti/tekrar siparişi etkiler, marjı değil. */
export const demandMult = (rating: number) => Math.min(1.2, Math.max(0.6, 0.6 + 0.1 * rating));
export const onShare = (b: Business) => (b.onl as OnlineState | undefined)?.on ? ONLINE_SHARE : 0;

// ---------- ETA ----------
const traffic = (t: number) => { const h = (t % DAY_MIN) / 60; return (h >= 12 && h < 14) || (h >= 18 && h < 21) ? 1.3 : h >= 0 && h < 6 ? 0.85 : 1; };
export const distFactor = (km: number) => Math.min(2.5, Math.max(0.5, km / REF_KM));
const maintFactor = (cond: number) => cond < 25 ? 1.4 : cond < 50 ? 1.2 : 1;
/** Rota süresi (dk) = baz × mesafe × trafik × sürücü × bakım; en az 20. Motor yükseltmesi YALNIZ rota kısmını iyileştirir. */
export function routeMin(lvl: number, km: number, t: number, drvStars: number, cond: number): number {
  const base = COURIER_MODELS[lvl - 1].base; return Math.max(MIN_ROUTE, base * distFactor(km) * traffic(t) * (1 - 0.03 * (drvStars - 1)) * maintFactor(cond));
}
const bestLvl = (b: Business) => Math.max(0, ...O(b).veh.map((v) => v.lvl));
export const promiseMin = (b: Business, prep: number, km: number) => { const l = bestLvl(b); return Math.round(prep + 10 + (l ? Math.max(MIN_ROUTE, COURIER_MODELS[l - 1].base * distFactor(km)) : EXT_ROUTE * distFactor(km))); };

// ---------- sipariş üretimi (deterministik) ----------
const CUSTS = ["Ayşe K.", "Mehmet T.", "Zeynep A.", "Can B.", "Elif S.", "Burak Y.", "Selin D.", "Emre C.", "Deniz M.", "Fatma G."];
export function ordersOfDay(s: GameState, b: Business, d: number): Order[] {
  const o = O(b), sec = SECTOR_MAP[b.type] as any, ticket = Math.max(10, sec.ticket ?? 100);
  const rev = grossPerDay(b, d, s.unpaid, 1) * ONLINE_SHARE;      // talep çarpanı (yorum puanı) grossPerDay içinde if (!(rev > 0)) return [];
  const n = Math.min(MAX_ACTIVE, Math.max(1, Math.round(rev / (ticket * 1.5)))), per = rev / n, out: Order[] = [], cons = CONSUMES[b.type]?.[0];
  for (let i = 0; i < n; i++) {
    const id = `${b.uid}:${d}:${i}`, qty = 1 + (hash(id + "q") % 3), t0 = d * DAY_MIN + Math.floor(u01(id + "t") * DAY_MIN), dist = Math.round((0.5 + u01(id + "d") * 8.5) * 10) / 10;
    const value = money(per * (0.7 + 0.6 * u01(id + "v"))), prep = prepMin(b.type) + qty * 2;
    out.push({ id, cust: "NPC " + CUSTS[hash(id) % CUSTS.length], item: `${qty} × ${sec.name} siparişi`, qty, value, dist, t0, prep, promise: promiseMin(b, prep, dist), st: "pending", need: cons ? [cons[0], qty] : undefined });
  }
  return out.sort((a, c) => a.t0 - c.t0);
}

// ---------- yardımcılar ----------
const avail = (b: Business, pid: string) => invCount(b, pid) - (O(b).res[pid] ?? 0);
const worker = (b: Business, role: string) => staffRole(b, role) > 0;
function setScore(o: OnlineState, ord: Order, sc: number) { ord.score = sc; o.rating = Math.round((o.rating * 0.95 + sc * 0.05) * 1000) / 1000; }
function archive(o: OnlineState, ord: Order) { o.q = o.q.filter((x) => x.id !== ord.id); o.hist.unshift(ord); if (o.hist.length > 20) o.hist.length = 20; }
function release(o: OnlineState, ord: Order) { if (ord.need && ord.st !== "pending" && !ord.used) { o.res[ord.need[0]] = Math.max(0, (o.res[ord.need[0]] ?? 0) - ord.need[1]); if (!o.res[ord.need[0]]) delete o.res[ord.need[0]]; } }
/** Siparişi kapat (iptal/ret/süre aşımı): rezerve bırakılır, puan düşer. */
function closeOrder(o: OnlineState, ord: Order, st: "canceled" | "rejected", sc: number, why: string) {
  release(o, ord); ord.st = st; ord.why = why; setScore(o, ord, sc); st === "rejected" ? o.st.rej++ : o.st.cancel++; archive(o, ord);
}
function doAccept(b: Business, ord: Order, t: number): string | null {
  const o = O(b); if (ord.need) { if (avail(b, ord.need[0]) < ord.need[1]) return `Stok yetersiz: ${PRODUCTS[ord.need[0]].name}`; o.res[ord.need[0]] = (o.res[ord.need[0]] ?? 0) + ord.need[1]; }
  ord.st = "accepted"; ord.tA = t; ord.tP = t + ord.prep; return null;
}
function doPack(b: Business, ord: Order, t: number): string | null {
  const o = O(b); if (ord.need) { const [pid, q] = ord.need; o.res[pid] = Math.max(0, (o.res[pid] ?? 0) - q); if (!o.res[pid]) delete o.res[pid]; ord.used = true; if (!take(b, pid, q, true)) return `Stok bitti: ${PRODUCTS[pid].name}`; }
  ord.st = "packed"; ord.tK = t; return null;
}
const upVeh = (b: Business, t: number) => { const dr = driverCount(b); return O(b).veh.filter((v) => v.down <= t && v.cond > 0).sort((a, c) => c.lvl - a.lvl).slice(0, dr); };
function startRoute(s: GameState, b: Business, ord: Order, v: Vehicle | "ext", start: number) {
  const o = O(b); ord.st = "enroute"; ord.tS = start;
  if (v === "ext") { ord.ext = true; ord.fee = money(Math.max(15, ord.value * EXT_FEE)); ord.tD = start + EXT_ROUTE * distFactor(ord.dist) * traffic(start); }
  else { const r = routeMin(v.lvl, ord.dist, start, driverStars(b), v.cond); ord.veh = v.id; ord.tD = start + r; v.free = ord.tD + r * 0.5; v.trips++; v.cond = Math.max(0, v.cond - 0.8); crashCheck(s, b, v, ord); }
  void o;
}
/** Arıza/kaza simülasyonu (grafik şiddet yok): koşula bağlı olasılık; araç kısa süre servis dışı kalır, onarım gideri ödenir. */
function crashCheck(_s: GameState, b: Business, v: Vehicle, ord: Order) {
  const o = O(b), p = 0.004 + (1 - v.cond / 100) * 0.03; if (u01(ord.id + "x" + v.trips) < p) { v.down = (ord.tD ?? 0) + 240; const m = COURIER_MODELS[v.lvl - 1]; o.cost += money(m.price * 0.02); v.cond = Math.max(0, v.cond - 10); }
}
function finish(s: GameState, b: Business, ord: Order) {
  const o = O(b), dur = (ord.tD ?? 0) - ord.t0, late = dur - ord.promise; ord.late = Math.round(late);
  ord.wrong = u01(ord.id + "w") < errorRate(s, b); let refund = 0, sc = 5;
  if (ord.wrong) { refund = ord.value; sc = 1; o.st.wrong++; ord.why = "Yanlış ürün: tam iade"; }
  else if (late > ord.promise) { refund = ord.value * 0.25; sc = 2; o.st.late++; ord.why = "Çok geç: %25 iade"; }
  else if (late > ord.promise * 0.5) { refund = ord.value * 0.1; sc = 3; o.st.late++; ord.why = "Geç: %10 iade"; }
  else if (late > 0) { sc = 4; }
  { const rid = "o:" + ord.id; if (u01(rid + "p") < Math.min(1, REV_PROB + 0.15)) addReview(s, b, makeReview(s, b, rid, "sipariş", { late: late > ord.promise * 0.5, wrong: ord.wrong })); }      // sipariş başına en çok bir yorum (kimlik tekil)
  refund = money(refund); ord.refund = refund; if (refund > 0) o.st.ref++;
  o.rev += money(ord.value - refund); o.cost += ord.fee ?? 0; o.st.del++; o.st.sumMin += dur; ord.st = "delivered"; setScore(o, ord, sc); archive(o, ord);
}

// ---------- zaman adımı ----------
/** [t, t+dt] aralığında: yeni siparişler, otomasyon, hazırlık/teslim tamamlanması, bekleme süresi dolumları ve araç giderleri. Deterministik. */
export function onlineStep(s: GameState, dt: number) {
  for (const b of s.businesses) {
    const o = b.onl as OnlineState | undefined; if (!o?.on) continue;
    const t0 = o.t || s.day * DAY_MIN, t1 = (s.day + dt) * DAY_MIN; o.t = t1;
    if (!b.paused && b.staff > 0) for (let d = Math.floor(t0 / DAY_MIN); d <= Math.floor((t1 - 1e-6) / DAY_MIN); d++) for (const ord of ordersOfDay(s, b, d)) if (ord.t0 >= t0 && ord.t0 < t1 && o.q.length < MAX_ACTIVE * 2) o.q.push(ord);
    for (let guard = 0; guard < 5000; guard++) {
      let best: { t: number; ord: Order; act: string } | null = null;
      const aw = worker(b, "online"), pw = worker(b, "paket");
      for (const ord of o.q) {
        let ev: { t: number; act: string } | null = null;
        if (ord.st === "pending") ev = o.auto.accept && aw ? { t: ord.t0 + 2, act: "accept" } : { t: ord.t0 + PATIENCE, act: "expire" };
        else if (ord.st === "accepted") ev = { t: ord.tP!, act: "prepared" };
        else if (ord.st === "prepared") ev = o.auto.pack && pw ? { t: ord.tP! + 3, act: "pack" } : { t: ord.tP! + HOLD, act: "expire" };
        else if (ord.st === "packed") { if (o.auto.assign) { const up = upVeh(b, ord.tK!); const fv = up.length ? Math.min(...up.map((v) => Math.max(v.free, ord.tK!))) : Infinity; ev = { t: o.auto.ext && fv - ord.tK! > 20 ? ord.tK! + 5 : Math.min(fv, ord.tK! + EXPIRE), act: "assign" }; } else ev = { t: ord.tK! + EXPIRE, act: "expire" }; }
        else if (ord.st === "enroute") ev = { t: ord.tD!, act: "deliver" };
        if (ev && ev.t <= t1 && (!best || ev.t < best.t)) best = { ...ev, ord };
      }
      if (!best) break; const { t, ord, act } = best;
      if (act === "accept") { const e = doAccept(b, ord, t); if (e) closeOrder(o, ord, "canceled", 2, e); }
      else if (act === "prepared") ord.st = "prepared";
      else if (act === "pack") { const e = doPack(b, ord, t); if (e) closeOrder(o, ord, "canceled", 1.5, e); }
      else if (act === "assign") {
        const up = upVeh(b, ord.tK!).map((v) => ({ v, st: Math.max(v.free, ord.tK!) })).sort((x, y) => x.st - y.st)[0];
        if (o.auto.ext && (!up || up.st - ord.tK! > 20)) startRoute(s, b, ord, "ext", Math.max(t, ord.tK! + 5)); else if (up) startRoute(s, b, ord, up.v, up.st); else { closeOrder(o, ord, "canceled", 1.5, "Kurye bulunamadı"); }
      }
      else if (act === "deliver") finish(s, b, ord);
      else if (act === "expire") { if (ord.st === "pending") closeOrder(o, ord, "canceled", 2, "Müşteri bekleme süresi doldu"); else { ord.used = ord.st === "packed" || ord.used; closeOrder(o, ord, "canceled", 1.5, "Hazır sipariş bekletildi, iptal"); } }
    }
    // araç giderleri: yakıt/şarj + bakım + sigorta (günlük, fiyatın %0,35'i); amortisman yalnız defter değeri (nakit gideri değil)
    const days = (t1 - t0) / DAY_MIN; for (const v of o.veh) { o.cost += COURIER_MODELS[v.lvl - 1].price * 0.0035 * days; v.cond = Math.max(0, v.cond - 0.15 * days); }
    o.st.n = o.st.del + o.st.cancel + o.st.rej;
  }
}
/** economy.advance'ın çağırdığı kova: son adımdan beri teslim gelir/giderini verir ve sıfırlar. */
export function onlineTake(b: Business): { rev: number; cost: number } { const o = b.onl as OnlineState | undefined; if (!o) return { rev: 0, cost: 0 }; const r = { rev: o.rev, cost: o.cost }; o.rev = 0; o.cost = 0; return r; }

// ---------- komutlar ----------
function ctx(s: GameState, uid: string): { n: GameState; b: Business; o: OnlineState } | string { const n = structuredClone(s), b = biz(n, uid); if (!b) return "İşletme bulunamadı"; if (!eligible(b.type)) return "Bu sektör online sipariş almaz"; const o = (b.onl as OnlineState | undefined); if (!o) return "Online sipariş kapalı"; return { n, b, o }; }
const now = (s: GameState) => s.day * DAY_MIN;
export function setOnline(s: GameState, uid: string, on: boolean): R {
  const n = structuredClone(s), b = biz(n, uid); if (!b) return fail("İşletme bulunamadı"); if (!eligible(b.type)) return fail("Bu sektör online sipariş almaz");
  if (on && b.staff < SECTOR_MAP[b.type].minStaff) return fail("Önce minimum kadroyu tamamla");
  const o = ((b.onl as OnlineState | undefined) ?? newOnline()); if (on && !o.on) o.t = now(n); o.on = on; b.onl = o; return { ok: true, s: n, msg: on ? "Online sipariş açıldı (talebin %25'i bu kanaldan gelir)" : "Online sipariş kapatıldı" };
}
export function setAuto(s: GameState, uid: string, key: "accept" | "pack" | "assign" | "ext", on: boolean): R {
  const c = ctx(s, uid); if (typeof c === "string") return fail(c); const { n, b, o } = c; if (!["accept", "pack", "assign", "ext"].includes(key)) return fail("Geçersiz ayar");
  if (on && key === "accept" && !worker(b, "online")) return fail("Otomatik kabul için 'Online sipariş sorumlusu' rolünde personel gerekli");
  if (on && key === "pack" && !worker(b, "paket")) return fail("Otomatik paketleme için 'Paketleyici' rolünde personel gerekli");
  if (on && key === "assign" && !o.veh.length && !o.auto.ext) return fail("Önce kurye motoru al ya da dış kurye hizmetini aç");
  o.auto[key] = on; return { ok: true, s: n, msg: "Otomasyon güncellendi" };
}
const find = (o: OnlineState, id: string) => o.q.find((x) => x.id === id);
export function acceptOrder(s: GameState, uid: string, id: string): R {
  const c = ctx(s, uid); if (typeof c === "string") return fail(c); const { n, b, o } = c, ord = find(o, id); if (!ord || ord.st !== "pending") return fail("Sipariş kabul edilemez");
  if (now(n) > ord.t0 + PATIENCE) return fail("Müşteri bekleme süresi doldu"); const e = doAccept(b, ord, now(n)); if (e) return fail(e); return { ok: true, s: n, msg: "Sipariş kabul edildi, hazırlanıyor" };
}
export function rejectOrder(s: GameState, uid: string, id: string): R {
  const c = ctx(s, uid); if (typeof c === "string") return fail(c); const { n, o } = c, ord = find(o, id); if (!ord || ord.st !== "pending") return fail("Yalnız bekleyen sipariş reddedilir"); closeOrder(o, ord, "rejected", 3, "Reddedildi"); return { ok: true, s: n, msg: "Sipariş reddedildi" };
}
export function cancelOrder(s: GameState, uid: string, id: string): R {
  const c = ctx(s, uid); if (typeof c === "string") return fail(c); const { n, o } = c, ord = find(o, id); if (!ord || !["accepted", "prepared", "packed"].includes(ord.st)) return fail("Yolda/teslim edilmiş sipariş iptal edilemez");
  if (ord.st === "packed") ord.used = true; closeOrder(o, ord, "canceled", 1.5, "İşletme iptal etti"); return { ok: true, s: n, msg: "Sipariş iptal edildi" };
}
export function packOrder(s: GameState, uid: string, id: string): R {
  const c = ctx(s, uid); if (typeof c === "string") return fail(c); const { n, b, o } = c, ord = find(o, id); if (!ord || ord.st === "pending" || ord.st === "accepted") return fail("Sipariş henüz hazır değil");
  if (ord.st !== "prepared") return fail("Zaten paketlendi"); const e = doPack(b, ord, now(n)); if (e) { closeOrder(o, ord, "canceled", 1.5, e); return fail(e); } return { ok: true, s: n, msg: "Paketlendi" };
}
/** Elle kurye ataması: araç şu an boş ve sürücüsü olmalı (bir kurye iki yere atanamaz); vid = araç no ya da "ext" (dış hizmet, masraflı). */
export function assignOrder(s: GameState, uid: string, id: string, vid: number | "ext"): R {
  const c = ctx(s, uid); if (typeof c === "string") return fail(c); const { n, b, o } = c, ord = find(o, id), t = now(n); if (!ord || ord.st !== "packed") return fail("Sipariş paketli değil");
  if (vid === "ext") { startRoute(n, b, ord, "ext", t); return { ok: true, s: n, msg: `Dış kuryeye verildi (ücret ${ord.fee} TL)` }; }
  const v = upVeh(b, t).find((x) => x.id === vid); if (!v) return fail("Araç yok, serviste ya da sürücüsü yok"); if (v.free > t) return fail("Bu kurye meşgul");
  startRoute(n, b, ord, v, t); return { ok: true, s: n, msg: `Kuryeye verildi, tahmini ${Math.round((ord.tD! - t))} dk` };
}
/** Teslim edilmiş ama sorunlu (geç/yanlış) siparişi gönüllü tam iade et: bedel geri ödenir, o siparişin puanı 4'e çekilir. Sorunsuz siparişte iade yok (puan sömürüsü engeli). */
export function refundOrder(s: GameState, uid: string, id: string): R {
  const c = ctx(s, uid); if (typeof c === "string") return fail(c); const { n, o } = c, ord = o.hist.find((x) => x.id === id); if (!ord || ord.st !== "delivered") return fail("Teslim edilmiş sipariş bulunamadı (son 20)");
  if (!ord.wrong && !((ord.late ?? 0) > 0)) return fail("Sorunsuz teslimat iade edilmez"); const left = money(ord.value - (ord.refund ?? 0)); if (left <= 0) return fail("Zaten tam iade");
  o.rev -= left; ord.refund = ord.value; ord.st = "refunded"; ord.why = "Gönüllü iade"; if ((ord.score ?? 0) < 4) { o.rating = Math.round((o.rating + (4 - (ord.score ?? 4)) * 0.05) * 1000) / 1000; ord.score = 4; } return { ok: true, s: n, msg: `${left} TL iade edildi` };
}
export function buyVehicle(s: GameState, uid: string, lvl: number): R {
  const n = structuredClone(s), b = biz(n, uid); if (!b || !eligible(b.type)) return fail("Bu işletme online sipariş almaz"); const m = COURIER_MODELS[lvl - 1]; if (!m) return fail("Geçersiz seviye");
  const o = ((b.onl as OnlineState | undefined) ?? newOnline()); if (o.veh.length >= MAX_VEH) return fail("Filo sınırı"); const free = Math.max(0, n.money - Math.min(n.money, (n.pf ?? 0) + (n.gesc ?? 0)));
  if (m.price > free) return fail("Yetersiz serbest nakit"); n.money = money(n.money - m.price); b.invested += m.price; o.seq++; o.veh.push({ id: o.seq, lvl, cond: 100, free: 0, down: 0, trips: 0, bought: n.day }); b.onl = o;
  return { ok: true, s: n, msg: `${m.name} alındı. Çalışması için 'Kurye' rolünde personel gerekir` };
}
/** Yükseltme: eski aracı defter değeriyle (%60) takas ederek bir üst seviyeye geç; yalnız rota süresi iyileşir. */
export function upgradeVehicle(s: GameState, uid: string, vid: number): R {
  const n = structuredClone(s), b = biz(n, uid), o = b?.onl as OnlineState | undefined, v = o?.veh.find((x) => x.id === vid); if (!b || !o || !v) return fail("Araç bulunamadı"); if (v.lvl >= 5) return fail("En üst seviye");
  if (v.free > n.day * DAY_MIN) return fail("Araç yolda"); const cost = money(COURIER_MODELS[v.lvl].price - COURIER_MODELS[v.lvl - 1].price * 0.6); const free = Math.max(0, n.money - Math.min(n.money, (n.pf ?? 0) + (n.gesc ?? 0)));
  if (cost > free) return fail("Yetersiz serbest nakit"); n.money = money(n.money - cost); b.invested += cost; v.lvl++; v.cond = 100; return { ok: true, s: n, msg: `${COURIER_MODELS[v.lvl - 1].name} seviyesine yükseltildi (${cost.toLocaleString("tr-TR")} TL)` };
}
export function serviceVehicle(s: GameState, uid: string, vid: number): R {
  const n = structuredClone(s), b = biz(n, uid), o = b?.onl as OnlineState | undefined, v = o?.veh.find((x) => x.id === vid); if (!b || !o || !v) return fail("Araç bulunamadı"); const t = n.day * DAY_MIN;
  if (v.free > t) return fail("Araç yolda"); const c = money(COURIER_MODELS[v.lvl - 1].price * 0.03); const free = Math.max(0, n.money - Math.min(n.money, (n.pf ?? 0) + (n.gesc ?? 0))); if (c > free) return fail("Yetersiz serbest nakit");
  n.money = money(n.money - c); v.cond = 100; v.down = Math.max(v.down, t + 60); return { ok: true, s: n, msg: "Bakım yapıldı (60 dk serviste)" };
}
export function sellVehicle(s: GameState, uid: string, vid: number): R {
  const n = structuredClone(s), b = biz(n, uid), o = b?.onl as OnlineState | undefined, v = o?.veh.find((x) => x.id === vid); if (!b || !o || !v) return fail("Araç bulunamadı"); if (v.free > n.day * DAY_MIN) return fail("Araç yolda");
  const m = COURIER_MODELS[v.lvl - 1], book = m.price * Math.max(0.1, 1 - (n.day - v.bought) / 720), got = money(book * 0.5); n.money = money(n.money + got); o.veh = o.veh.filter((x) => x.id !== vid); return { ok: true, s: n, msg: `Araç satıldı: ${got.toLocaleString("tr-TR")} TL` };
}
/** Filo özeti: günlük tahmini gider, boş/yolda/serviste, aktif sürücü. */
export function fleetView(s: GameState, b: Business) {
  const o = O(b), t = s.day * DAY_MIN, dr = driverCount(b), up = new Set(upVeh(b, t).map((v) => v.id));
  return { vehicles: o.veh.map((v) => ({ ...v, status: v.down > t ? "serviste" : !up.has(v.id) ? "sürücüsüz" : v.free > t ? "yolda" : "boş", day: money(COURIER_MODELS[v.lvl - 1].price * 0.0035) })), drivers: dr, dailyCost: money(o.veh.reduce((a, v) => a + COURIER_MODELS[v.lvl - 1].price * 0.0035, 0)) };
}
