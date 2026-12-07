import { CONFIG } from "./data";
const UNITS: [number, string][] = [[1e21, "Seksilyon"], [1e18, "Kentilyon"], [1e15, "Katrilyon"], [1e12, "Trilyon"], [1e9, "Milyar"], [1e6, "Milyon"]];
/** Okunabilir para biçimi: 1.250 TL · 1,25 Milyon TL · 1,25 Milyar TL · 1,25 Trilyon TL … (gerçek bakiye yuvarlanmaz; yalnızca gösterim). */
export function tl(n: number): string {
  const sign = n < 0 ? "-" : "";
  const a = Math.abs(n);
  for (const [v, name] of UNITS) if (a >= v) return `${sign}${(a / v).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${name} TL`;
  return `${sign}${Math.floor(a).toLocaleString("tr-TR")} TL`;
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
