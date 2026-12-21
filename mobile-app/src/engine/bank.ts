// Banka sistemi: saf durum işlemleri (economy.ts içe aktarılmaz; döngüsel bağımlılık olmasın).
import type { GameState } from "./types";

export interface Loan {
  id: number; type: string; principal: number; total: number;   // sözleşme: ana para, toplam geri ödeme (değişmez, yalnız yapılandırmada yenilenir)
  n: number; paidN: number; inst: number; left: number;         // taksit sayısı, ödenen, aylık taksit, kalan planlı ödeme (R)
  nextDue: number; takenDay: number; overdue: number; lateFee: number; lateMonths: number;
  restr: number; deferred: boolean; feeHalved: boolean; rate: number; // rate: sözleşmedeki toplam faiz oranı (bilgi)
}
export interface Deposit { id: number; kind: "vadesiz" | "vadeli"; amount: number; days: number; start: number; due: number; interest: number }
export interface BankNote { id: number; day: number; kind: string; text: string }
export interface BankLog { day: number; text: string; amount: number }
export interface BankState {
  score: number; loans: Loan[]; deposits: Deposit[]; log: BankLog[]; notes: BankNote[]; mute: Record<string, boolean>;
  nextId: number; discNext?: boolean; paidTotal: number; completed: number; onTime: number; missed: number; lastOpenReal?: number; lastCloseReal?: number; limitSeen?: number; unlocked?: boolean; depBonusUntil?: number;
}
export const newBank = (): BankState => ({ score: 500, loans: [], deposits: [], log: [], notes: [], mute: {}, nextId: 1, paidTotal: 0, completed: 0, onTime: 0, missed: 0 });

export interface LoanType { id: string; name: string; mult: number; maxTerm: number; minTerm: number; maxPrincipal: number; minTier: number; desc: string }
/** Yönetim panelinden sunucu üzerinden ezilebilir; imzalanmış krediler kendi şartlarını saklar. */
export const BANK_CFG = {
  unlock: { level: 5, worth: 15_000, businesses: 1 },
  startLimit: 10_000,
  interest: { 3: 0.10, 6: 0.25, 12: 0.50, 24: 1.00, 36: 1.50, 48: 2.00 } as Record<number, number>,
  types: [
    { id: "esnaf", name: "Esnaf kredisi", mult: 0.8, minTerm: 3, maxTerm: 12, maxPrincipal: 150_000, minTier: 0, desc: "Küçük işletmeler için düşük faizli, kısa vadeli." },
    { id: "isletme", name: "İşletme kredisi", mult: 1, minTerm: 3, maxTerm: 48, maxPrincipal: 1e15, minTier: 0, desc: "Genel amaçlı; yeni işletme, şube, ekipman, her şey." },
    { id: "personel", name: "Personel finansman kredisi", mult: 0.9, minTerm: 3, maxTerm: 24, maxPrincipal: 500_000, minTier: 1, desc: "Maaş ve personel giderleri için orta faizli." },
    { id: "holding", name: "Holding yatırım kredisi", mult: 1.2, minTerm: 12, maxTerm: 48, maxPrincipal: 1e15, minTier: 4, desc: "Büyük yatırımlar; Platin müşteri ve üstü." },
  ] as LoanType[],
  lateRate: 0.02, lateCap: 0.15, lateBlockMonths: 3, restructureMax: 2, restructureFeeYear: 0.10, earlyInterestDiscount: 0.5,
  scoreOnTime: 8, scoreMiss: -35, scoreLate2: -25, scoreDone: 50, scoreRestructure: -15,
  deposit: { 7: 0.003, 15: 0.009, 30: 0.02, 90: 0.07, 180: 0.16, 0: 0.005 } as Record<number, number>, // vadesiz: 30 günde %0,5
  adInterestDiscount: 0.05, adDeferDays: 30, adLateDiscount: 0.5,
  limit: { worthShare: 0.35, monthlyNetMult: 6 },
  tiers: [
    { id: 0, name: "Standart müşteri", worth: 0, score: 0 }, { id: 1, name: "Bronz müşteri", worth: 25_000, score: 350 },
    { id: 2, name: "Gümüş müşteri", worth: 100_000, score: 400 }, { id: 3, name: "Altın müşteri", worth: 500_000, score: 450 },
    { id: 4, name: "Platin müşteri", worth: 2_500_000, score: 500 }, { id: 5, name: "Elmas müşteri", worth: 25_000_000, score: 550 },
    { id: 6, name: "Özel bankacılık müşterisi", worth: 250_000_000, score: 600 }, { id: 7, name: "Holding müşterisi", worth: 5_000_000_000, score: 650 },
    { id: 8, name: "İmparatorluk müşterisi", worth: 100_000_000_000, score: 700 },
  ] as { id: number; name: string; worth: number; score: number }[],
};
export const MONTH = 30;
export const round2 = (x: number) => Math.round(x * 100) / 100;

/** Sunucudan gelen ayarı güvenli aralıkta birleştirir (bozuk/aşırı değer reddedilir). */
export function applyBankCfg(o: any): boolean {
  if (!o || typeof o !== "object") return false;
  const num = (v: any, lo: number, hi: number, d: number) => (typeof v === "number" && isFinite(v) && v >= lo && v <= hi ? v : d);
  const c = BANK_CFG;
  if (o.unlock) c.unlock = { level: num(o.unlock.level, 1, 100, c.unlock.level), worth: num(o.unlock.worth, 0, 1e12, c.unlock.worth), businesses: num(o.unlock.businesses, 0, 100, c.unlock.businesses) };
  c.startLimit = num(o.startLimit, 0, 1e12, c.startLimit);
  if (o.interest) for (const k of Object.keys(c.interest)) c.interest[+k] = num(o.interest[k], 0, 10, c.interest[+k]);
  if (o.deposit) for (const k of Object.keys(c.deposit)) c.deposit[+k] = num(o.deposit[k], 0, 1, c.deposit[+k]);
  if (Array.isArray(o.types)) for (const t of o.types) { const x = c.types.find((y) => y.id === t.id); if (x) { x.mult = num(t.mult, 0.1, 5, x.mult); x.maxPrincipal = num(t.maxPrincipal, 1000, 1e15, x.maxPrincipal); x.maxTerm = num(t.maxTerm, 3, 48, x.maxTerm); } }
  for (const k of ["lateRate", "lateCap", "restructureFeeYear", "earlyInterestDiscount", "adInterestDiscount", "adLateDiscount"] as const) (c as any)[k] = num(o[k], 0, 1, (c as any)[k]);
  c.lateBlockMonths = num(o.lateBlockMonths, 1, 24, c.lateBlockMonths); c.restructureMax = num(o.restructureMax, 0, 10, c.restructureMax);
  return true;
}

export const depositsTotal = (s: GameState) => (s.bank?.deposits ?? []).reduce((a, d) => a + d.amount, 0);
/** Bir kredinin net servete yansıyan borcu: kalan ana para + vadesi gelmiş borç/ceza + dönem içinde işlemiş faiz. */
export function loanDebt(l: Loan, day: number): number {
  const share = l.principal / l.total, perInst = l.n > 0 ? l.inst : 0;
  const accr = l.left > 0 ? Math.min(1, Math.max(0, 1 - (l.nextDue - day) / MONTH)) * perInst * (1 - share) : 0;
  return l.left * share + accr + l.overdue + l.lateFee;
}
export const debtOf = (s: GameState) => (s.bank?.loans ?? []).reduce((a, l) => a + loanDebt(l, s.day), 0);
export const scoreClass = (x: number) => x < 200 ? "Çok riskli" : x < 400 ? "Riskli" : x < 600 ? "Orta" : x < 800 ? "Güvenilir" : x < 950 ? "Çok güvenilir" : "Prestij müşterisi";
export const scoreMult = (score: number) => 0.4 + (score / 1000) * 0.9;

function note(b: BankState, day: number, kind: string, text: string) {
  b.log.unshift({ day, text, amount: 0 }); b.log.length = Math.min(b.log.length, 80);
  if (b.mute[kind]) return;
  b.notes.unshift({ id: b.nextId++, day, kind, text }); b.notes.length = Math.min(b.notes.length, 30);
}
const setScore = (b: BankState, d: number, day: number) => {
  const old = b.score; b.score = Math.max(0, Math.min(1000, Math.round(b.score + d)));
  if (b.score > old && Math.floor(b.score / 100) > Math.floor(old / 100)) note(b, day, "score_up", `Kredi puanın yükseldi: ${b.score}`);
  if (b.score < old && Math.floor(b.score / 100) < Math.floor(old / 100)) note(b, day, "score_down", `Kredi puanın düştü: ${b.score}`);
};
const money = (n: number) => Math.round(n).toLocaleString("tr-TR") + " TL";

/** Vadesi gelen taksitleri tarih sırasıyla tahsil eder; her taksit yalnızca bir kez işlenir (paidN/nextDue ilerler). */
export function bankStep(s: GameState): number {
  const b = s.bank; if (!b || (b.loans.length === 0 && b.deposits.length === 0)) return 0;
  let paid = 0, guard = 0;
  for (;;) {
    if (guard++ > 5000) break;
    let l: Loan | null = null;
    for (const x of b.loans) if (x.left > 1e-9 && x.paidN < x.n && x.nextDue <= s.day + 1e-9 && (!l || x.nextDue < l.nextDue)) l = x;
    if (!l) break;
    // önce önceki gecikmeye ay işle
    if (l.overdue > 0) { l.lateMonths++; l.lateFee = Math.min(l.lateFee + l.overdue * BANK_CFG.lateRate, l.total * BANK_CFG.lateCap); if (l.lateMonths === 2) setScore(b, BANK_CFG.scoreLate2, s.day); }
    const last = l.paidN + 1 >= l.n;
    const amt = Math.min(l.left, last ? l.left : l.inst);
    const pay = Math.max(0, Math.min(amt, s.money));
    s.money -= pay; paid += pay; b.paidTotal += pay; l.left = round2(l.left - amt); l.paidN++; l.nextDue += MONTH;
    if (pay >= amt - 1e-6) { b.onTime++; setScore(b, BANK_CFG.scoreOnTime, s.day); b.log.unshift({ day: s.day, text: `Taksit otomatik ödendi (${l.paidN}/${l.n})`, amount: -pay }); if (b.log.length > 80) b.log.length = 80;
      if (!b.mute.installment_paid) note(b, s.day, "installment_paid", `${money(pay)} taksit otomatik ödendi (${l.paidN}/${l.n}).`); }
    else { const miss = amt - pay; l.overdue = round2(l.overdue + miss); b.missed++; setScore(b, BANK_CFG.scoreMiss, s.day);
      note(b, s.day, "installment_missed", `Yetersiz bakiye: ${money(miss)} taksit ödenemedi, gecikmiş borç olarak kaydedildi.`); }
  }
  // yeni gelen para: gecikmiş borç ve cezayı otomatik tahsil et
  for (const l of b.loans) if ((l.overdue > 0 || l.lateFee > 0) && s.money > 0) {
    const f = Math.min(l.lateFee, s.money); l.lateFee = round2(l.lateFee - f); s.money -= f; paid += f; b.paidTotal += f;
    const o = Math.min(l.overdue, s.money); l.overdue = round2(l.overdue - o); s.money -= o; paid += o; b.paidTotal += o;
    if (l.overdue <= 1e-6) { l.overdue = 0; l.lateMonths = 0; }
  }
  const done = b.loans.filter((l) => l.left <= 1e-6 && l.overdue <= 1e-6 && l.lateFee <= 1e-6);
  for (const l of done) { b.completed++; setScore(b, BANK_CFG.scoreDone, s.day); note(b, s.day, "closed", `Kredi tamamen kapandı (${money(l.principal)}).`); }
  if (done.length) { b.loans = b.loans.filter((l) => !done.includes(l)); b.lastCloseReal = s.lastReal; }
  // vadesi dolan mevduatlar
  for (const d of b.deposits.filter((x) => x.kind === "vadeli" && x.due <= s.day + 1e-9)) {
    s.money += d.amount + d.interest; note(b, s.day, "deposit_done", `Vadeli hesap doldu: ${money(d.amount + d.interest)} kasana aktarıldı.`);
    b.deposits = b.deposits.filter((x) => x !== d);
  }
  return paid;
}
