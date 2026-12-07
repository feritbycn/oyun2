import { CONFIG } from "./data";
export function tl(n: number): string {
  const sign = n < 0 ? "-" : "";
  const a = Math.abs(n);
  if (a >= 1e12) return `${sign}${(a / 1e12).toFixed(2)} Tn ₺`;
  if (a >= 1e9) return `${sign}${(a / 1e9).toFixed(2)} Mr ₺`;
  if (a >= 1e7) return `${sign}${(a / 1e6).toFixed(1)} Mn ₺`;
  return `${sign}${Math.floor(a).toLocaleString("tr-TR")} ₺`;
}
const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
export function gameDate(day: number): string {
  const d = new Date(CONFIG.startDate + Math.floor(day) * 86400000);
  return `${d.getUTCDate()} ${AYLAR[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
export function dur(sec: number): string {
  const s = Math.floor(sec);
  if (s < 60) return `${s} sn`;
  if (s < 3600) return `${Math.floor(s / 60)} dk`;
  return `${Math.floor(s / 3600)} sa ${Math.floor((s % 3600) / 60)} dk`;
}
