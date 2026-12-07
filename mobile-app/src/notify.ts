// Yerel bildirimler (Android, uygulama kapalıyken). Sunucudan gelen anlık bildirim (arkadaş/klan) YOK: bunun için Firebase gerekir.
import { Capacitor } from "@capacitor/core";
import { CONFIG } from "./engine/data";
import type { GameState } from "./engine/types";

export interface NotifPrefs { daily: boolean; loans: boolean; idle: boolean }
const KEY = "patronlar-notify", ASKED = "patronlar-notify-asked";
export const loadPrefs = (): NotifPrefs => { try { return { daily: true, loans: true, idle: true, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { return { daily: true, loans: true, idle: true }; } };
export const savePrefs = (p: NotifPrefs) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* */ } };
export interface Planned { id: number; at: number; title: string; body: string }

const DAILY_MSGS = ["Günlük hediyen seni bekliyor! 🎁", "Hediyeni almayı unutma: bugünkü ödül hazır.", "Serini bozma! Günlük ödülünü al 🎁"];
const at = (now: number, h: number, addDays: number) => { const d = new Date(now); d.setDate(d.getDate() + addDays); d.setHours(h, 0, 0, 0); return d.getTime(); };

/** Uygulama arka plana geçerken planlanacak bildirimler (saf fonksiyon; test edilebilir). */
export function plan(s: GameState, p: NotifPrefs, now: number, dailyClaimed: boolean | null): Planned[] {
  const out: Planned[] = [];
  if (p.daily && dailyClaimed !== null) {
    // alınmadıysa bugün 20:00 (geçtiyse yarın 10:00); alındıysa yarın 10:00
    let t = dailyClaimed ? at(now, 10, 1) : at(now, 20, 0); if (t <= now + 60_000) t = at(now, 10, 1);
    out.push({ id: 1, at: t, title: "Patronlar Savaşı", body: DAILY_MSGS[new Date(t).getDate() % DAILY_MSGS.length] });
  }
  if (p.idle && s.businesses.length > 0) {
    out.push({ id: 2, at: now + s.offlineCapHours * 3600_000, title: "İşletmelerin durdu", body: `${s.offlineCapHours} saattir yoktun; çevrimdışı kazanç sınırına ulaştın. Gel ve topla!` });
    out.push({ id: 4, at: now + 3 * 86_400_000, title: "Seni özledik", body: "İşletmelerin seni bekliyor, imparatorluğuna geri dön." });
  }
  if (p.loans && s.bank) for (const l of s.bank.loans) {
    if (l.left <= 0) continue;
    const secs = (l.nextDue - s.day) * CONFIG.dayRealSec;
    if (secs > 0 && secs < s.offlineCapHours * 3600 && s.money < l.inst * 1.2)
      out.push({ id: 100 + (l.id % 800), at: now + Math.max(0, secs - 5 * CONFIG.dayRealSec) * 1000, title: "Kredi taksiti yaklaşıyor", body: `Taksit ${Math.round(l.inst).toLocaleString("tr-TR")} TL otomatik kesilecek; kasan yetersiz olabilir.` });
  }
  return out.filter((x) => x.at > now + 30_000);
}

const native = () => Capacitor.isNativePlatform();
export async function ensurePermission(ask: boolean): Promise<boolean> {
  if (!native()) return false;
  const { LocalNotifications: L } = await import("@capacitor/local-notifications");
  try { const c = await L.checkPermissions(); if (c.display === "granted") return true; if (!ask) return false; return (await L.requestPermissions()).display === "granted"; } catch { return false; }
}
export async function askOnce() { try { if (localStorage.getItem(ASKED)) return; localStorage.setItem(ASKED, "1"); } catch { /* */ } await ensurePermission(true); }
export async function schedule(list: Planned[]) {
  if (!native() || !(await ensurePermission(false))) return;
  const { LocalNotifications: L } = await import("@capacitor/local-notifications");
  try { await cancelAll(); if (list.length) await L.schedule({ notifications: list.map((x) => ({ id: x.id, title: x.title, body: x.body, schedule: { at: new Date(x.at), allowWhileIdle: true } })) }); } catch { /* */ }
}
export async function cancelAll() {
  if (!native()) return;
  const { LocalNotifications: L } = await import("@capacitor/local-notifications");
  try { const p = await L.getPending(); if (p.notifications.length) await L.cancel({ notifications: p.notifications.map((n) => ({ id: n.id })) }); } catch { /* */ }
}
