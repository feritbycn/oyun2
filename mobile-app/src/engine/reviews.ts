/**
 * 20 aşama / Aşama 10: memnuniyet bileşenleri, simüle (NPC) yorumlar, Bayesian puan, talep çarpanı, şikâyet trendi ve iyileştirme önerileri.
 * Yorumlar "Oyun içi simüle müşteri yorumu"dur (gerçek Google/Maps yorumu değildir; marka/logo kullanılmaz). Oyuncu yorum yazamaz, satın alamaz, silemez:
 * böyle bir komut YOKTUR. Yorum kimliği sipariş/gün+sıra tohumludur; aynı kimlik ikinci kez eklenmez.
 */
import { SECTOR_MAP } from "./data";
import { CONSUMES, invCount } from "./production";
import { errorRate, cohortsOf, effStaff } from "./workforce";
import * as E from "./economy";
import type { Business, GameState } from "./types";
const staffRole = (b: Business, role: string) => cohortsOf(b).filter((c) => c.role === role).reduce((a, c) => a + c.n, 0);

const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const u01 = (s: string) => (hash(s) % 100000) / 100000;
export const LABEL = "Oyun içi simüle müşteri yorumu";

export type Comp = "staff" | "service" | "stock" | "clean" | "equip" | "wait" | "price";
export const COMPS: Comp[] = ["staff", "service", "stock", "clean", "equip", "wait", "price"];
export const COMP_NAME: Record<Comp, string> = { staff: "Çalışanlar", service: "Servis", stock: "Ürün/stok kalitesi", clean: "Temizlik", equip: "Ekipman", wait: "Bekleme/teslim", price: "Fiyat adaleti" };
/** Sektör bazlı ağırlıklar (toplam 100). Yemek: şartname örneği 25/20/15/15/10/10/5. */
export const WEIGHTS: Record<string, Record<Comp, number>> = {
  food: { staff: 25, service: 20, stock: 15, clean: 15, equip: 10, wait: 10, price: 5 },
  retail: { staff: 25, service: 20, stock: 20, clean: 5, equip: 5, wait: 10, price: 15 },
  service: { staff: 25, service: 30, stock: 5, clean: 20, equip: 15, wait: 5, price: 0 },
  industry: { staff: 30, service: 10, stock: 25, clean: 5, equip: 20, wait: 5, price: 5 },
};
const FOOD = new Set(["restoran", "kafe", "fastfood", "lokanta", "kofte", "firin", "dondurma", "cay", "kasap", "balik", "manav"]);
export const weightKey = (type: string) => FOOD.has(type) ? "food" : (SECTOR_MAP[type]?.group === "Üretim") ? "industry" : (SECTOR_MAP[type]?.group === "Sağlık" || SECTOR_MAP[type]?.group === "Hizmet") ? "service" : "retail";
export const weightsOf = (type: string) => WEIGHTS[weightKey(type)];

export interface Review { id: string; day: number; stars: number; tags: string[]; src: "mağaza" | "sipariş" }
/** Gün kaydı sayısal dizi (klon maliyeti için): [gün, yorum sayısı, yıldız toplamı, ...NEG_TAGS sırasıyla ≤2★ şikâyet sayıları]. */
export type RvDay = number[];
const W = 12;      // gün kaydı genişliği (3 + NEG_TAGS.length); kayıtlar tek düz dizide tutulur (klon maliyeti)
export const NEG_TAGS = ["staff_low", "service_bad", "product_missing", "clean_bad", "equip_broken", "wait_slow", "price_high", "late", "wrong"];
export interface RvState { cc?: { d: number; S: number; mean: number; c: Record<Comp, number>; act: Comp[] }; wn: number; ws: number; n: number; sum: number; last: Review[]; days: number[]; seen: string[]; day?: number }

export const MAX_DAY = 6;      // mağaza başına günlük en çok yorum (performans + spam sınırı)
export const PRIOR_MEAN = 4.0, PRIOR_N = 15, HALF_LIFE = 30, MIN_PUBLIC = 20, REV_PROB = 0.3;
const rvOf = (b: Business) => b.rv as RvState | undefined;

// ---------- bileşenler ----------
export function components(s: GameState, b: Business): Record<Comp, number> {
  const sec = SECTOR_MAP[b.type], min = sec.minStaff;
  const st = effStaff(b), q = E.avgQ(b);
  const staff = (st < min ? 0.4 * (st / min) : Math.min(1, 0.8 + 0.1 * (st - min))) * (0.9 + 0.1 * Math.min(1, Math.max(0, (q - 1) / 0.5)));
  const err = errorRate(s, b), fat = 1 - 0.3 * shiftFat(b);
  const service = Math.max(0, 1 - Math.min(1, err * 3)) * fat;
  let stock = 0.8; const cons = CONSUMES[b.type];
  if (cons) { const per = cons.map(([pid, perDay]) => { const need = perDay * (1 + 0.1 * (b.level - 1)); return Math.min(1, invCount(b, pid) / Math.max(1, need)); }); stock = 0.5 + 0.5 * (per.reduce((a, x) => a + x, 0) / per.length); }
  const gr = gradeAvg(b); stock = Math.min(1, stock * gr);
  const cleaners = staffRole(b, "temizlik"), clean = 0.55 + 0.45 * Math.min(1, cleaners / Math.max(1, Math.ceil(b.staff / 8)));
  const eqs = b.eq ?? [], eqCond = eqs.length ? eqs.reduce((a, e) => a + (e.down > s.day ? 0.2 : e.cond / 100), 0) / eqs.length : 0, equip = Math.min(1, Math.max(0.55 + 0.09 * E.equipOf(b), eqs.length ? 0.6 + 0.4 * eqCond : 0));
  const on = b.onl as { st?: { del: number; late: number; wrong: number } } | undefined; let wait = 0.8 - 0.3 * shiftFat(b);
  if (on?.st && on.st.del >= 5) wait = Math.max(0.2, 1 - 1.5 * (on.st.late + on.st.wrong) / on.st.del);
  return { staff, service, stock, clean, equip, wait, price: 0.8 };
}
const shiftFat = (b: Business) => ({ 1: 0, 2: 0.15, 3: 0.4 } as Record<number, number>)[Math.min(3, Math.max(1, b.shifts ?? 1))];
function gradeAvg(b: Business): number { let n = 0, v = 0; for (const ls of Object.values(b.inv ?? {})) for (const l of ls) { n += l.n; v += l.n * (l.q === "A" ? 1 : l.q === "C" ? 0.8 : 0.92); } return n ? v / n : 1; }
/** Memnuniyet puanı 0–100 = Σ ağırlık × bileşen. */
export function score(s: GameState, b: Business): number { const w = weightsOf(b.type), c = components(s, b); return Math.max(0, Math.min(100, COMPS.reduce((a, k) => a + w[k] * c[k], 0))); }
/** Memnuniyet → ortalama yıldız (kalibrasyon noktaları; doğrusal ara değer). 10 yorumdan ~8–9'u olumlu: S≥85. Garanti değil: gerçek sipariş sonucu ve tohum belirler. */
const ANCH: [number, number][] = [[0, 1.2], [15, 1.6], [30, 2.2], [50, 3.3], [60, 3.9], [66, 4.2], [80, 4.6], [90, 4.8], [100, 4.95]];
export function meanStars(S: number): number { for (let i = 1; i < ANCH.length; i++) if (S <= ANCH[i][0]) { const [x0, y0] = ANCH[i - 1], [x1, y1] = ANCH[i]; return y0 + ((S - x0) / (x1 - x0)) * (y1 - y0); } return 4.95; }

// ---------- yorum üretimi ----------
const POS: Record<Comp, string> = { staff: "staff_ok", service: "service_ok", stock: "product_good", clean: "clean_good", equip: "equip_ok", wait: "fast", price: "price_ok" };
const NEG: Record<Comp, string> = { staff: "staff_low", service: "service_bad", stock: "product_missing", clean: "clean_bad", equip: "equip_broken", wait: "wait_slow", price: "price_high" };
export const TEXT: Record<string, { tr: string; en: string }> = {
  staff_ok: { tr: "Çalışanlar ilgiliydi", en: "Staff were attentive" }, service_ok: { tr: "Servis düzgündü", en: "Service was solid" }, product_good: { tr: "Ürün kalitesi iyiydi", en: "Product quality was good" }, clean_good: { tr: "Mekân temizdi", en: "The place was clean" },
  equip_ok: { tr: "Her şey çalışıyordu", en: "Everything worked fine" }, fast: { tr: "Sipariş hızlı geldi", en: "Order came fast" }, price_ok: { tr: "Fiyatlar makuldü", en: "Fair prices" },
  staff_low: { tr: "Çalışan sayısı azdı", en: "Too few staff" }, service_bad: { tr: "Hatalı servis yapıldı", en: "Service had mistakes" }, product_missing: { tr: "Eksik ürün vardı", en: "Items were missing" }, clean_bad: { tr: "Temizlik yetersizdi", en: "Cleanliness was lacking" },
  equip_broken: { tr: "Cihazlar arızalıydı", en: "Equipment was broken" }, wait_slow: { tr: "Bekleme uzundu", en: "Long wait" }, price_high: { tr: "Fiyat pahalıydı", en: "Overpriced" },
  late: { tr: "Sipariş geç geldi", en: "Order arrived late" }, wrong: { tr: "Yanlış ürün geldi", en: "Wrong item delivered" },
};
export const reviewText = (r: Review, lang: "tr" | "en" = "tr") => r.tags.map((t) => TEXT[t]?.[lang] ?? t).join(". ") + ".";
/** Tek yorum: yıldız = ortalama(S) ± tohumlu gürültü; sipariş sonucu (geç/yanlış) üst sınır koyar. Etiketler yıldızla tutarlı: olumlu → güçlü bileşen, olumsuz → zayıf bileşen. */
export function makeReview(s: GameState, b: Business, id: string, src: Review["src"], outcome?: { late?: boolean; wrong?: boolean }, pre?: { S: number; c: Record<Comp, number>; act?: Comp[]; mean?: number }): Review {
  const c = pre?.c ?? components(s, b), w = weightsOf(b.type), S = pre?.S ?? COMPS.reduce((a, k) => a + w[k] * c[k], 0); let x = (pre?.mean ?? meanStars(S)) + (u01(id + "n") - 0.5) * 2.6 + (u01(id + "m") - 0.5) * 0.6;
  let stars = Math.min(5, Math.max(1, Math.round(x))); const tags: string[] = [];
  if (outcome?.wrong) { stars = 1; tags.push("wrong"); } else if (outcome?.late) { stars = Math.min(stars, 2); tags.push("late"); }
  const act = pre?.act ?? COMPS.filter((k) => w[k] > 0).sort((a, k) => c[a] - c[k]);
  if (stars >= 4) { const best = [...act].reverse().slice(0, 2); tags.push(...best.filter((k) => c[k] >= 0.7).map((k) => POS[k])); if (!tags.length) tags.push("service_ok"); }
  else if (stars <= 2) { const worst = act.slice(0, 2).filter((k) => c[k] < 0.85).map((k) => NEG[k]); tags.push(...worst); if (!tags.length) tags.push("wait_slow"); }
  else { tags.push(c[act[0]] < 0.8 ? NEG[act[0]] : POS[act[act.length - 1]]); }
  return { id, day: Math.floor(s.day), stars, tags: [...new Set(tags)].slice(0, 3), src };
}

// ---------- kayıt ve puan ----------
const decay = (d: number) => Math.pow(0.5, d / HALF_LIFE);
export function addReview(s: GameState, b: Business, r: Review): boolean {
  const v = (b.rv = (b.rv as RvState | undefined) ?? { wn: 0, ws: 0, n: 0, sum: 0, last: [], days: [], seen: [] }) as RvState;
  if (v.seen.includes(r.id)) return false;      // aynı sipariş/gün+sıra iki kez yorumlanamaz
  v.seen.push(r.id); if (v.seen.length > 24) v.seen.shift(); v.wn += 1; v.ws += r.stars; v.n++; v.sum += r.stars;
  v.last.unshift(r); if (v.last.length > 6) v.last.length = 6;
  let o = -1; for (let i = v.days.length - W; i >= 0; i -= W) if (v.days[i] === r.day) { o = i; break; }
  if (o < 0) { v.days.push(r.day, 0, 0, ...NEG_TAGS.map(() => 0)); if (v.days.length > 31 * W) v.days.splice(0, W); o = v.days.length - W; }
  v.days[o + 1]++; v.days[o + 2] += r.stars; if (r.stars <= 2) for (const tg of r.tags) { const i = NEG_TAGS.indexOf(tg); if (i >= 0) v.days[o + 3 + i]++; }
  return true;
}
/** Bayesian puan: ön değer 4.0 × 15 sanal yorum; ağırlıklar 30 günlük yarı ömürle sönümlenir (kötü puan toparlanabilir; ham sayaçlar silinmez). */
export const rating = (b: Business) => { const v = rvOf(b); return v ? (PRIOR_MEAN * PRIOR_N + v.ws) / (PRIOR_N + v.wn) : PRIOR_MEAN; };
export const reviewCount = (b: Business) => rvOf(b)?.n ?? 0;
export const isPublic = (b: Business) => reviewCount(b) >= MIN_PUBLIC;     // sıralamalarda yer alma için asgari örnek
/** Talep çarpanı (şartname bantları; sınırlar yumuşatılır): 1.45→.40 · 2.45→.65 · 3.45→.85 · 4.2→1.00 · 4.7→1.15 · 5.0→1.25. */
const MULT: [number, number][] = [[1, 0.40], [1.45, 0.40], [2.45, 0.65], [3.45, 0.85], [4.0, 1.0], [4.4, 1.0], [4.7, 1.15], [5, 1.25]];
export function demand(r: number): number { r = Math.max(1, Math.min(5, r)); for (let i = 1; i < MULT.length; i++) if (r <= MULT[i][0]) { const [x0, y0] = MULT[i - 1], [x1, y1] = MULT[i]; return x1 === x0 ? y1 : y0 + ((r - x0) / (x1 - x0)) * (y1 - y0); } return 1.25; }
export const revMult = (b: Business) => rvOf(b) ? demand(rating(b)) : 1;
export function trend(b: Business, today: number, days: number) { const v = rvOf(b); let n = 0, sum = 0; const a = v?.days ?? []; for (let i = 0; i < a.length; i += W) if (a[i] > today - days) { n += a[i + 1]; sum += a[i + 2]; } return { n, avg: n ? sum / n : 0 }; }
export const complaints = (b: Business, today: number, days: number) => { const m: Record<string, number> = {}; const a = rvOf(b)?.days ?? []; for (let i = 0; i < a.length; i += W) if (a[i] > today - days) NEG_TAGS.forEach((tg, k) => { if (a[i + 3 + k]) m[tg] = (m[tg] ?? 0) + a[i + 3 + k]; }); return Object.entries(m).sort((x, c) => c[1] - x[1]); };

// ---------- zaman adımı ----------
const SUGG: Record<Comp, string> = { staff: "Kadroyu tamamla ve eğit (yıldız/seviye)", service: "Hata oranını düşür: eğitim, vardiya yükünü azalt", stock: "Stoğu tamamla; otomatik sipariş eşiği kur; yüksek kalite tedarikçi", clean: "'Temizlik' rolünde personel al", equip: "Ekipman bakımı yap, arızalıyı değiştir, ekipman kur", wait: "Personel/kurye ekle, otomasyonu aç", price: "—" };
/** Mağaza yorumları: tamamlanan her gün için bir kez (rv.day ile idempotent). Müşteri sayısı = ciro/bilet; yorum sayısı = müşteri × olasılık (tohumlu kesir). */
export function reviewStep(s: GameState, dt: number) {
  const end = Math.floor(s.day + dt) - 1;
  for (const b of s.businesses) {
    const v = ((b.rv as RvState | undefined) ?? undefined); let last = v?.day ?? Math.floor(s.day) - 1; if (b.paused || b.staff <= 0) { if (v) v.day = Math.max(last, end); else if (end > last) { (b.rv = { wn: 0, ws: 0, n: 0, sum: 0, last: [], days: [], seen: [], day: end } as RvState); } continue; }
    const st = (b.rv = (b.rv as RvState | undefined) ?? { wn: 0, ws: 0, n: 0, sum: 0, last: [], days: [], seen: [] }) as RvState; last = st.day ?? last;
    const ticket = Math.max(10, (SECTOR_MAP[b.type] as any).ticket ?? 100);
    for (let d = last + 1; d <= Math.min(end, last + 31); d++) {
      const f = decay(1); st.wn *= f; st.ws *= f;
      const cust = Math.min(80, Math.max(0, Math.round(E.grossPerDay(b, d, s.unpaid, 1) / ticket))), x = cust * REV_PROB, k = Math.floor(x) + (u01(b.uid + "|rv|" + d) < x - Math.floor(x) ? 1 : 0);
      if (k > 0) {
        if (!st.cc || d - st.cc.d >= 3) { const c = components(s, b), w = weightsOf(b.type), S = Math.max(0, Math.min(100, COMPS.reduce((a, q) => a + w[q] * c[q], 0))); st.cc = { d, S, mean: meanStars(S), c, act: COMPS.filter((q) => w[q] > 0).sort((a, q) => c[a] - c[q]) }; }      // bileşenler 3 günde bir yenilenir (performans)
        const sd = { day: d } as GameState, pre = st.cc; for (let i = 0; i < Math.min(k, MAX_DAY); i++) addReview(sd, b, makeReview(sd, b, `${b.uid}:${d}:${i}`, "mağaza", undefined, pre));
      }
    }
    st.day = Math.max(last, end);
  }
}
/** Rapor (ekran): bileşen puanı, ağırlık, katkı kaybı, neden listesi ve iyileştirme önerileri; 7/30 gün eğilim; şikâyet trendi. */
export function report(s: GameState, b: Business) {
  const c = components(s, b), w = weightsOf(b.type), S = score(s, b), rows = COMPS.filter((k) => w[k] > 0).map((k) => ({ k, name: COMP_NAME[k], w: w[k], v: c[k], lost: w[k] * (1 - c[k]) })).sort((a, d) => d.lost - a.lost);
  const day = Math.floor(s.day); return { S, mean: meanStars(S), rating: rating(b), n: reviewCount(b), public: isPublic(b), mult: revMult(b), rows, suggestions: rows.filter((r) => r.lost > 2.5 && r.k !== "price").slice(0, 3).map((r) => `${r.name}: ${SUGG[r.k]} (−${r.lost.toFixed(1)} puan)`), t7: trend(b, day, 7), t30: trend(b, day, 30), c7: complaints(b, day, 7), c30: complaints(b, day, 30), last: rvOf(b)?.last ?? [] };
}
