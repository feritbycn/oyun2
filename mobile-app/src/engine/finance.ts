/**
 * Aşama 6/10: Finans Merkezi verisi. Yalnız OYUNDA GERÇEKTEN KAYDEDİLEN hareketlerden türetilir (uydurma satır yok):
 *  - ev/araç/garaj giderleri: `est.log` (her satırda önce/sonra bakiye, durum, kalem),
 *  - işletme geliri / gideri / maaşlar: günlük defter `s.ledger` (son 400 oyun günü; gün toplamı, bakiye bilgisi yok),
 *  - kredi taksitleri: banka günlüğü (son 80 kayıt).
 * Para birimi hesapları burada yeniden yapılmaz; toplamlar kayıtların toplamıdır.
 */
import type { GameState } from "./types";
import * as ES from "./estate";

export type Period = "gun" | "ay" | "yil";
export const PERIOD_DAYS: Record<Period, number> = { gun: 1, ay: 30, yil: 360 };
export const CAT_LABEL: Record<string, string> = {
  biz_income: "İşletme geliri", biz_opex: "İşletme giderleri", biz_salary: "Maaşlar", bank: "Kredi taksitleri",
  home_monthly: "Ev aylık giderleri", home_tax: "Emlak vergisi", home_insure: "Konut sigortası", car_monthly: "Araç aylık giderleri", car_traffic: "Trafik sigortası", car_kasko: "Kasko", car_tax: "Taşıt vergisi (MTV)", garage: "Garaj işletme", debt_pay: "Gider borcu ödemesi",
};
export type Status = "ödendi" | "bekliyor" | "gecikti";
export interface FinRow { no: string; day: number; type: "gelir" | "gider"; cat: string; label: string; amount: number; asset?: string; before?: number; after?: number; st: Status; ref?: number }

/** Kayıtlı hareketler (yeniden eskiye). `no` oyuncu içinde benzersizdir: EV-<n> (ev/araç/garaj), BK-<gün>-<sıra> (kredi), IS-<gün>-<G|M|O> (işletme gün toplamı). */
export function rows(s: GameState): FinRow[] {
  const out: FinRow[] = [], e = ES.est(s);
  for (const r of e.log ?? []) out.push({ no: `EV-${String(r.n).padStart(6, "0")}`, day: r.d, type: "gider", cat: r.c ?? (r.k === "home" ? "home_monthly" : r.k === "car" ? "car_monthly" : "garage"), label: r.st === "borç" && e.arrears <= 0 ? `${r.what} (borca yazılmıştı, sonradan ödendi)` : r.what, amount: r.a, asset: r.what.split(":")[0], before: r.b, after: r.af, st: r.st === "borç" ? (e.arrears > 0 ? "gecikti" : "ödendi") : "ödendi", ref: r.ref });
  const bl = s.bank?.log ?? []; bl.forEach((b, i) => { if (b.amount < 0 && /taksit/i.test(b.text)) out.push({ no: `BK-${Math.floor(b.day)}-${i}`, day: Math.floor(b.day), type: "gider", cat: "bank", label: b.text, amount: -b.amount, st: "ödendi" }); });
  for (const d of s.ledger ?? []) {
    if (d.income > 0) out.push({ no: `IS-${d.day}-G`, day: d.day, type: "gelir", cat: "biz_income", label: "İşletme geliri (gün toplamı)", amount: d.income, st: "ödendi" });
    if (d.opex > 0) out.push({ no: `IS-${d.day}-O`, day: d.day, type: "gider", cat: "biz_opex", label: "İşletme giderleri (gün toplamı)", amount: d.opex, st: "ödendi" });
    if (d.salary > 0) out.push({ no: `IS-${d.day}-M`, day: d.day, type: "gider", cat: "biz_salary", label: "Maaşlar (gün toplamı)", amount: d.salary, st: "ödendi" });
  }
  return out.sort((a, b) => b.day - a.day || (a.no < b.no ? 1 : -1));
}
/** Bekleyen (vadesi gelecek) ve geciken ödemeler. Gecikmiş = gider borcu kayıtları. */
export function pending(s: GameState, horizon = 90): FinRow[] {
  const e = ES.est(s), out: FinRow[] = [];
  (e.owed ?? []).forEach((o, i) => out.push({ no: `BORC-${i + 1}`, day: o.d, type: "gider", cat: "debt_pay", label: o.what, amount: o.a, st: "gecikti" }));
  ES.dueCalendar(s, horizon).forEach((d, i) => out.push({ no: `VADE-${d.day}-${i}`, day: d.day, type: "gider", cat: d.kind === "yıllık" ? "car_tax" : "home_monthly", label: d.what, amount: d.a, st: "bekliyor", ref: d.ref }));
  return out;
}
export interface Summary { income: Record<string, number>; expense: Record<string, number>; inc: number; exp: number; net: number; from: number; to: number; partial: boolean }
/** Dönem özeti: gün = bugün, ay = son 30 gün, yıl = son 360 gün. `partial`: kayıt geçmişi dönemi tam kapsamıyor (defter 400 gün, kredi günlüğü 80 kayıt). */
export function summary(s: GameState, p: Period, now = Math.floor(s.day)): Summary {
  const to = now, from = now - PERIOD_DAYS[p] + 1, income: Record<string, number> = {}, expense: Record<string, number> = {};
  for (const r of rows(s)) if (r.day >= from && r.day <= to && r.st === "ödendi") { const m = r.type === "gelir" ? income : expense; m[r.cat] = Math.round(((m[r.cat] ?? 0) + r.amount) * 100) / 100; }
  const inc = Object.values(income).reduce((a, b) => a + b, 0), exp = Object.values(expense).reduce((a, b) => a + b, 0), first = (s.ledger ?? [])[0]?.day ?? now;
  return { income, expense, inc, exp, net: inc - exp, from, to, partial: first > from && PERIOD_DAYS[p] > 1 };
}
