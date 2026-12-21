/**
 * Aşama 8: marka, holding (şirket kasası), franchise komisyon tahakkuku.
 * Marka değeri net servete EKLENMEZ (çift sayım ve şişirme yok); yalnız küçük, sınırlı gelir bonusu verir.
 * Holding kasası net servette bir kez sayılır; iştirak işletmelerin değeri zaten işletme listesindedir.
 * Başka oyuncuyla franchise/ortaklık sunucu tarafındadır (server/src/franchise.ts).
 */
import type { Business, GameState } from "./types";
import * as E from "./economy";
import { ownBrandBlockers, valuation } from "./bayi";
import { SECTOR_MAP } from "./data";

export const BRAND_COLORS = ["#e0682d", "#3b6fe0", "#2f9e6f", "#8a4fe0", "#e0a216", "#16a8c7", "#c63d5a", "#4a5568"] as const;
export const BRAND_LOGOS = ["🏢", "⭐", "🦅", "🔷", "🌿", "🔥", "⚙️", "🛒", "🍞", "🚚", "💎", "🌐"] as const;   // hazır kütüphane; dosya yükleme yok
export const BRAND = { minLevel: 15, cost: 250_000, minLen: 3, maxLen: 24, maxBonus: 0.06, adMax: 0.02, qualitySat: 60, adMin: 1000 };
export const HOLDING = { minLevel: 30, minBiz: 5, minSectors: 3, minCash: 20_000_000, fee: 2_000_000, outCap: 0.25, outGapDays: 1, ceoFee: 500_000, ceoBonus: 0.03, ceoDaily: 0.00005 };
const BAD = ["amk", "orospu", "sik", "piç", "yarrak", "fuck", "shit", "nazi", "hitler", "bitch", "porn", "admin", "moderat", "claude", "anthropic", "official"];
/** İsim moderasyonu: uzunluk, izinli karakter, küfür/taklit listesi. Sunucu aynı kontrolü tekrarlar. */
export function nameProblem(name: string): string | null {
  const n = name.trim();
  if (n.length < BRAND.minLen || n.length > BRAND.maxLen) return `İsim ${BRAND.minLen}–${BRAND.maxLen} karakter olmalı`;
  if (!/^[\p{L}\p{N} .&'-]+$/u.test(n)) return "İsimde yalnız harf, rakam, boşluk ve . & ' - kullanılabilir";
  const low = n.toLocaleLowerCase("tr").replace(/[\s.&'-]/g, "");
  if (BAD.some((w) => low.includes(w))) return "Bu isim uygun değil";
  return null;
}
/** Benzersiz marka kodu için aday: büyük harf/rakam; sunucu benzersizliği garanti eder (çakışmada reddeder). */
export function codeOf(name: string): string { return name.toLocaleUpperCase("tr").normalize("NFD").replace(/[^A-Z0-9]/g, "").slice(0, 8).padEnd(3, "X"); }

type R = E.Result; const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const clone = <T,>(x: T): T => structuredClone(x);
export function createBrand(s: GameState, name: string, color: string, logo: string): R {
  if (s.brand) return fail("Zaten bir markan var");
  const bl = ownBrandBlockers(s); if (bl.length) return fail(bl[0]);
  if (s.businesses.length < 1) return fail("Marka için en az 1 işletme gerekli");
  const pr = nameProblem(name); if (pr) return fail(pr);
  if (!BRAND_COLORS.includes(color as any) || !BRAND_LOGOS.includes(logo as any)) return fail("Geçersiz renk/logo");
  if (s.money < BRAND.cost) return fail("Yetersiz nakit");
  const n = clone(s); n.money -= BRAND.cost; n.brand = { name: name.trim(), code: codeOf(name), color, logo, since: Math.floor(s.day), ad: 0 };
  return { ok: true, s: n, msg: `Marka kuruldu: ${n.brand.name} (${n.brand.code})` };
}
export function linkBranch(s: GameState, uid: string, on: boolean): R {
  if (!s.brand) return fail("Önce marka kur"); const n = clone(s), b = n.businesses.find((x) => x.uid === uid); if (!b) return fail("İşletme bulunamadı");
  if (b.fr) return fail("Franchise alınan şube kendi markana bağlanamaz"); if (b.co && on) return fail("Ortak şirket işletmesi markaya bağlanamaz");
  b.brand = on || undefined; return { ok: true, s: n, msg: on ? "Şube markaya bağlandı" : "Şube markadan ayrıldı" };
}
export const adBonus = (s: GameState) => Math.min(BRAND.adMax, (s.brand?.ad ?? 0) / 1e7);
/** Reklam: harcanan para marka reklam puanına eklenir; günlük %3 söner (sürekli harcama gerekir). */
export function brandAd(s: GameState, amount: number): R {
  if (!s.brand) return fail("Önce marka kur"); const a = Math.floor(amount); if (a < BRAND.adMin) return fail(`En az ${BRAND.adMin} TL`); if (a > s.money) return fail("Yetersiz nakit");
  const n = clone(s); n.money -= a; n.brand!.ad += a; return { ok: true, s: n, msg: "Reklam bütçesi eklendi" };
}
/** Marka gelir bonusu (sınırlı): kalite standardını (memnuniyet) sağlayan bağlı şubeler ve reklam. En çok %6 + %2. */
export function brandBonus(s: GameState): number {
  if (!s.brand) return 0; const linked = s.businesses.filter((b) => b.brand && !b.paused);
  if (!linked.length) return 0; const ok = linked.filter((b) => E.satisfaction(b, s.unpaid) >= BRAND.qualitySat && b.staff >= SECTOR_MAP[b.type].minStaff).length;
  const q = ok / linked.length; return Math.min(BRAND.maxBonus, 0.012 * Math.sqrt(linked.length)) * q + (ok > 0 ? adBonus(s) : 0);
}
export function chainReport(s: GameState) {
  const rows = s.businesses.filter((b) => b.brand).map((b) => ({ uid: b.uid, name: b.name, type: b.type, gross: E.grossPerDay(b, s.day, s.unpaid, 1), net: E.netPerDay(b, s.day, s.unpaid, 1), sat: E.satisfaction(b, s.unpaid) }));
  return { rows, gross: rows.reduce((a, r) => a + r.gross, 0), net: rows.reduce((a, r) => a + r.net, 0), bonus: brandBonus(s) };
}
/** Marka değeri yalnız bilgi amaçlı (net servete eklenmez): bağlı şubelerin yıllık net kârının %50'si, işletme değerlerinin %10'unu aşamaz. */
export function brandValue(s: GameState): number { return valuation(s); }
export function brandValueOld(s: GameState): number { const r = chainReport(s), cap = 0.1 * s.businesses.filter((b) => b.brand).reduce((a, b) => a + E.businessValue(b), 0); return Math.floor(Math.min(Math.max(0, r.net) * 180, cap)); }

// ---------- holding ----------
export function holdingCheck(s: GameState): string[] {
  const r: string[] = []; if (E.playerLevel(s.xp) < HOLDING.minLevel) r.push(`Seviye ${HOLDING.minLevel} gerekli`);
  if (s.businesses.length < HOLDING.minBiz) r.push(`En az ${HOLDING.minBiz} işletme gerekli`);
  if (new Set(s.businesses.map((b) => b.type)).size < HOLDING.minSectors) r.push(`En az ${HOLDING.minSectors} farklı sektör gerekli`);
  if (s.money < HOLDING.minCash) r.push(`Likidite: kasada en az ${HOLDING.minCash} TL`); return r;
}
export function createHolding(s: GameState, name: string): R {
  if (s.holding) return fail("Zaten bir holdingin var"); const pr = nameProblem(name); if (pr) return fail(pr);
  const bl = holdingCheck(s); if (bl.length) return fail(bl[0]);
  const n = clone(s); n.money -= HOLDING.fee; n.holding = { name: name.trim(), cash: 0, since: Math.floor(s.day), ceo: false }; n.hlog = [{ day: Math.floor(s.day), kind: "kurulus", amount: -HOLDING.fee }];
  return { ok: true, s: n, msg: `Holding kuruldu: ${n.holding.name}` };
}
export function holdAssign(s: GameState, uid: string, on: boolean): R {
  if (!s.holding) return fail("Önce holding kur"); const n = clone(s), b = n.businesses.find((x) => x.uid === uid); if (!b) return fail("İşletme bulunamadı");
  if (b.fr) return fail("Franchise alınan şube iştirak yapılamaz"); if (b.co && on) return fail("Ortak şirket işletmesi iştirak yapılamaz"); b.hold = on || undefined; return { ok: true, s: n, msg: on ? "İştirak yapıldı: net kazanç holding kasasına akar" : "İştirakten çıkarıldı" };
}
const pushLog = (n: GameState, kind: string, amount: number) => { n.hlog = [...(n.hlog ?? []), { day: Math.floor(n.day), kind, amount }].slice(-50); };
/** Kişisel ↔ holding kasası aktarımı. Holding → kişisel: kasanın en çok %25'i, en erken 1 oyun günü arayla (kasa boşaltma/çoklu aktarım koruması). */
export function holdTransfer(s: GameState, dir: "in" | "out", amount: number): R {
  if (!s.holding) return fail("Önce holding kur"); const a = Math.floor(amount); if (!(a >= 1)) return fail("Tutar gir"); const n = clone(s);
  if (dir === "in") { if (a > n.money) return fail("Yetersiz nakit"); n.money -= a; n.holding!.cash += a; pushLog(n, "kisisel→holding", a); return { ok: true, s: n, msg: "Holding kasasına aktarıldı" }; }
  const last = [...(n.hlog ?? [])].reverse().find((x) => x.kind === "holding→kisisel");
  if (last && n.day - last.day < HOLDING.outGapDays) return fail("Holding çıkışı için en az 1 oyun günü beklenmeli");
  if (a > Math.floor(n.holding!.cash * HOLDING.outCap)) return fail(`Tek seferde en çok kasanın %${HOLDING.outCap * 100}'i çekilebilir`);
  n.holding!.cash -= a; n.money += a; pushLog(n, "holding→kisisel", a); return { ok: true, s: n, msg: "Kişisel kasaya aktarıldı" };
}
export function hireCeo(s: GameState): R {
  if (!s.holding) return fail("Önce holding kur"); if (s.holding.ceo) return fail("CEO zaten atanmış"); if (s.holding.cash < HOLDING.ceoFee) return fail("Holding kasasında yeterli nakit yok");
  const n = clone(s); n.holding!.cash -= HOLDING.ceoFee; n.holding!.ceo = true; pushLog(n, "ceo", -HOLDING.ceoFee); return { ok: true, s: n, msg: "CEO atandı: iştiraklerde +%3 gelir, günlük CEO maaşı" };
}
export function holdingReport(s: GameState) {
  const subs = s.businesses.filter((b) => b.hold), gross = subs.reduce((a, b) => a + E.grossPerDay(b, s.day, s.unpaid, 1), 0), net = subs.reduce((a, b) => a + E.netPerDay(b, s.day, s.unpaid, 1), 0), assets = subs.reduce((a, b) => a + E.businessValue(b), 0);
  return { subs: subs.length, gross, net, assets, cash: s.holding?.cash ?? 0, ceoDaily: s.holding?.ceo ? assets * HOLDING.ceoDaily : 0 };
}
export const ceoBonus = (s: GameState, b: Business) => (s.holding?.ceo && b.hold ? HOLDING.ceoBonus : 0);

/** Franchise komisyonu: net kâr (pozitifse) × yüzde, franchise alandan düşer ve sözleşme için biriktirilir (sunucuda marka sahibine tahsil edilir). */
export function frCommission(s: GameState, b: Business, net: number): number {
  if (!b.fr || net <= 0 || b.fr.until < s.day) return 0; const c = Math.round(net * b.fr.pct * 100) / 100;
  s.frAccrued = s.frAccrued ?? {}; s.frAccrued[b.fr.id] = (s.frAccrued[b.fr.id] ?? 0) + c; return c;
}

/** Ortak şirket payı: ortak şirket işletmesinin net kârı (pozitifse) ortaklara baz puan oranında ayrılır ve ortak başına biriktirilir; kurucuyu düşürür, para YARATMAZ. */
export const CO_MAX_BP = 4900;
export function coCommission(s: GameState, b: Business, net: number): number {
  if (!b.co || net <= 0) return 0; let tot = 0; const ac = (s.coAccrued = s.coAccrued ?? {});
  for (const p of b.co.p) { const c = Math.round(net * Math.min(p.bp, CO_MAX_BP) / 10000 * 100) / 100; ac[`${b.co.id}:${p.u}`] = (ac[`${b.co.id}:${p.u}`] ?? 0) + c; tot += c; }
  return tot;
}
