/** Aşama 2/20 · Para politikası: tek muhasebe birimi TL, en küçük birim kuruş (tam sayı). Oyun parasıdır, gerçek para değildir.
 *  Kural: tüm yeni muhasebe kayıtları `Minor` (güvenli tam sayı kuruş) olarak tutulur; oranlar baz puan (1/10000) ile tam sayı çarpılır;
 *  yuvarlama tek yerde ve tek yönde (yarıdan yukarı, sıfırdan uzağa). Eski JS-double bakiyeler `toMinor` ile içeri alınır. */
export type Minor = number;
export const MINOR_PER_TL = 100;
/** Güvenli üst sınır: 9e15 kuruş = 90 trilyon TL; üstü taşma sayılır ve reddedilir. */
export const MAX_MINOR = Number.MAX_SAFE_INTEGER;
export class MoneyError extends Error {}
export const isMinor = (x: unknown): x is Minor => typeof x === "number" && Number.isSafeInteger(x);
export function assertMinor(x: unknown, what = "tutar"): Minor { if (!isMinor(x)) throw new MoneyError(`${what}: güvenli tam sayı kuruş olmalı`); return x; }
/** Yarıdan yukarı, sıfırdan uzağa yuvarlama (−2,5 → −3; 2,5 → 3). Tek yuvarlama kuralı. */
export const roundHalfAway = (x: number): number => (x < 0 ? -Math.round(-x) : Math.round(x));
export function toMinor(tl: number): Minor {
  if (!Number.isFinite(tl)) throw new MoneyError("TL değeri sonlu olmalı");
  const m = roundHalfAway(Math.round(tl * 1e6) / 1e4);       // 6 haneli ara hassasiyet: 1,005 gibi ikili kayma yuvarlama açığı yaratmasın
  return assertMinor(m, "toMinor");
}
export const toTL = (m: Minor): number => assertMinor(m) / MINOR_PER_TL;
export function addM(a: Minor, b: Minor): Minor { const s = assertMinor(a) + assertMinor(b); if (!isMinor(s)) throw new MoneyError("taşma"); return s; }
export function subM(a: Minor, b: Minor): Minor { return addM(a, -assertMinor(b)); }
/** Oran uygulama: baz puan (10000 = %100) ile tam sayı çarpım, tek yuvarlama. */
export function mulBp(m: Minor, bp: number): Minor {
  assertMinor(m); if (!Number.isInteger(bp)) throw new MoneyError("baz puan tam sayı olmalı");
  const n = BigInt(m) * BigInt(bp), d = 10000n, half = d / 2n, neg = n < 0n, a = neg ? -n : n, q = (a + half) / d, r = neg ? -q : q;
  if (r > BigInt(MAX_MINOR) || r < -BigInt(MAX_MINOR)) throw new MoneyError("taşma"); return Number(r);
}
/** Parçalara dağıtma: toplam korunur, artık kuruşlar en büyük paylara birer birer verilir (para yaratılmaz/yok olmaz). */
export function allocate(total: Minor, weights: number[]): Minor[] {
  assertMinor(total); const sum = weights.reduce((a, w) => a + w, 0); if (!(sum > 0) || weights.some((w) => w < 0)) throw new MoneyError("ağırlıklar geçersiz");
  const raw = weights.map((w) => (total * w) / sum), out = raw.map(Math.floor); let rest = total - out.reduce((a, v) => a + v, 0);
  const order = raw.map((v, i) => [v - Math.floor(v), i] as const).sort((x, y) => y[0] - x[0] || x[1] - y[1]);
  for (let k = 0; rest > 0; k++, rest--) out[order[k % order.length][1]]++;
  return out;
}
export const fmtTL = (m: Minor, loc = "tr-TR") => toTL(m).toLocaleString(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " TL";
