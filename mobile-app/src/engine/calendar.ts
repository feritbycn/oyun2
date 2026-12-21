/** Aşama 2/20 · Oyun takvimi (yeni zaman profili). Eski profil `CONFIG.dayRealSec=300` (5 gerçek dk = 1 gün) mevcut kayıtlar için KORUNUR;
 *  yeni profil yalnız `lease_model`/`time_v2` bayrağı açık hesaplarda kullanılır. Gösterilen her süre "gerçek" ya da "oyun" etiketi taşımalıdır. */
export interface TimeProfile { id: string; dayRealSec: number; daysPerMonth: number; daysPerYear: number }
export const TIME_V1: TimeProfile = { id: "v1", dayRealSec: 300, daysPerMonth: 30, daysPerYear: 360 };
/** Yavaşlatılmış profil: 30 gerçek dk = 1 gün; 30 gün = 1 ay (15 gerçek saat); 360 gün = 1 yıl (180 gerçek saat = 7,5 gün). */
export const TIME_V2: TimeProfile = { id: "v2", dayRealSec: 1800, daysPerMonth: 30, daysPerYear: 360 };
const MS = 1000;
export const dayMs = (p: TimeProfile) => p.dayRealSec * MS;
/** Epoch'tan beri geçen (kesirli) oyun günü. Epoch sunucu tarafından hesap açılışında sabitlenir; istemci saati kullanılmaz. */
export const gameDays = (p: TimeProfile, epochMs: number, nowMs: number) => Math.max(0, (nowMs - epochMs) / dayMs(p));
export const monthIndex = (p: TimeProfile, days: number) => Math.floor(days / p.daysPerMonth);
export const yearIndex = (p: TimeProfile, days: number) => Math.floor(days / p.daysPerYear);
/** Dönem anahtarları (kira/maaş/zam faturaları için benzersiz): aynı anahtar iki kez tahsil edilmez. */
export const periodKey = (p: TimeProfile, kind: "day" | "month" | "year", days: number) => `${p.id}:${kind}:${kind === "day" ? Math.floor(days) : kind === "month" ? monthIndex(p, days) : yearIndex(p, days)}`;
/** Süre etiketi: kullanıcıya "gerçek" mi "oyun" mu olduğu her zaman söylenir. */
export function realLabel(sec: number, lang: "tr" | "en" = "tr"): string {
  const t = lang === "tr" ? { s: "sn", m: "dk", h: "sa", d: "gün", real: "gerçek" } : { s: "s", m: "min", h: "h", d: "d", real: "real" };
  const v = sec < 60 ? `${Math.round(sec)} ${t.s}` : sec < 3600 ? `${Math.round(sec / 60)} ${t.m}` : sec < 86400 ? `${Math.round(sec / 360) / 10} ${t.h}` : `${Math.round(sec / 8640) / 10} ${t.d}`;
  return `${v} (${t.real})`;
}
export function gameLabel(p: TimeProfile, days: number, lang: "tr" | "en" = "tr"): string {
  const t = lang === "tr" ? { d: "oyun günü", m: "oyun ayı", y: "oyun yılı" } : { d: "game days", m: "game months", y: "game years" };
  return days >= p.daysPerYear ? `${Math.round((days / p.daysPerYear) * 10) / 10} ${t.y}` : days >= p.daysPerMonth ? `${Math.round((days / p.daysPerMonth) * 10) / 10} ${t.m}` : `${Math.round(days * 10) / 10} ${t.d}`;
}
export const gameDaysToRealSec = (p: TimeProfile, days: number) => days * p.dayRealSec;
/** Gerçek haftalık sıralama takvimi: Pazartesi 00:00 Türkiye saati (sabit UTC+3) = Pazar 21:00 UTC; oyuncuya yerel gösterilir. */
const WEEK = 7 * 86400000, TR_OFF = 3 * 3600000;
export const weekStartTR = (ms: number) => { const local = ms + TR_OFF, day = Math.floor(local / 86400000), dow = (new Date(day * 86400000).getUTCDay() + 6) % 7; return (day - dow) * 86400000 - TR_OFF; };
export const weekEndTR = (ms: number) => weekStartTR(ms) + WEEK;
/** Saat geri sarma koruması: sunucu zamanı tek kaynak; istemci zamanı yalnız gösterimdir. Önceki tanınan zamandan geriye giden zaman reddedilir. */
export const monotonic = (lastMs: number, nowMs: number) => Math.max(lastMs, nowMs);
