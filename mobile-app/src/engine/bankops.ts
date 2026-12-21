// Banka işlemleri (oyuncu eylemleri). Hepsi ya tamamen uygulanır ya hiç (kopya üzerinde çalışıp döner).
import { BANK_CFG, MONTH, bankStep, debtOf, depositsTotal, newBank, round2, scoreMult, type BankState, type Loan } from "./bank";
import * as E from "./economy";
import { ECON, playerLevel } from "./xp";
import type { GameState } from "./types";

type R = E.Result;
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const clone = <T,>(x: T): T => structuredClone(x);
const bank = (s: GameState): BankState => s.bank ?? newBank();
const fmt = (n: number) => Math.round(n).toLocaleString("tr-TR") + " TL";

export function unlockStatus(s: GameState) {
  const u = BANK_CFG.unlock, lvl = E.playerLevel(s.xp), w = E.netWorth(s), nb = s.businesses.length;
  const items = [
    { label: `Oyuncu seviyesi ${u.level}`, have: lvl, need: u.level, ok: lvl >= u.level },
    { label: `Net servet ${fmt(u.worth)}`, have: w, need: u.worth, ok: w >= u.worth },
    { label: `Aktif işletme ${u.businesses}`, have: nb, need: u.businesses, ok: nb >= u.businesses },
  ];
  return { items, open: items.every((x) => x.ok) || !!s.bank?.unlocked };
}
export function monthlyNet(s: GameState) { return s.businesses.reduce((a, b) => a + E.netPerDay(b, s.day, s.unpaid), 0) * MONTH; }
export function tierOf(s: GameState) {
  const w = E.netWorth(s), sc = bank(s).score; let t = BANK_CFG.tiers[0];
  for (const x of BANK_CFG.tiers) if (w >= x.worth && sc >= x.score) t = x;
  return t;
}
/** Oyuncu seviyesine bağlı mutlak kredi tavanı: 5.000 × seviye^2,2 (varlık/kâr kuralları bunun altında kalır). */
export const levelLoanCap = (lvl: number) => Math.round(5000 * Math.pow(Math.max(1, lvl), 2.2) * ECON.loanLimitMult);
export const INST_MAX_RATIO = 0.40, LOAN_COOLDOWN_REAL_MS = 24 * 3600 * 1000;
/** 20 aşama/Aşama 5: seviye bazlı kredi tavanı (başlangıç; ekonomi simülasyonuyla aşağı ayarlanabilir). 1–4 kapalı; 100+ dinamik. */
export const TIER_CAPS: [number, number][] = [[100, 500_000], [75, 500_000], [50, 250_000], [30, 100_000], [20, 50_000], [10, 25_000], [5, 10_000]];
export const tierCapOf = (lvl: number) => lvl >= 100 ? 500_000 + (lvl - 99) * 50_000 : (TIER_CAPS.find(([l]) => lvl >= l)?.[1] ?? 0);
/** Kilitli tutar: proje fonu + kefil escrow. Serbest nakit = nakit − kilitli. Lüks/yatırım/bağış/mevduat/borç kapatma yalnız serbest nakitle. */
export const lockedFunds = (s: GameState) => Math.min(Math.max(0, s.money), Math.max(0, (s.pf ?? 0) + (s.gesc ?? 0)));
export const freeCash = (s: GameState) => Math.max(0, s.money - lockedFunds(s));
/** Doğrulanmış son 30 oyun günü işletme neti: ciro − işletme gideri − dengeleme katkısı − maaş. Borç, bağış, hediye, varlık satışı ve kredi girmez. */
export function trailingNet30(s: GameState): { net: number; days: number } {
  let net = 0, days = 0; for (const d of s.ledger) if (d.day > Math.floor(s.day) - 30) { net += d.income - d.opex - (d.bal ?? 0) - d.salary; if (d.income > 0) days++; }
  return { net, days };
}
/** Kazanılmış özkaynak: yaşam boyu doğrulanmış baz net kâr (ödünç para, escrow, klan kasası, bonus, hediye, değerleme ve kiralık mülk sayılmaz). */
export const earnedEquity = (s: GameState) => Math.max(0, s.core ?? 0);
export function creditLimit(s: GameState) {
  const lvl = playerLevel(s.xp), tier = tierOf(s), tn = trailingNet30(s), cap = tierCapOf(lvl), eq = earnedEquity(s);
  const curInst = bank(s).loans.reduce((a, l) => a + l.inst, 0), room = Math.max(0, tn.net * INST_MAX_RATIO - curInst);
  const capacity = Math.floor((room * 12) / (1 + (BANK_CFG.interest[12] ?? 0.5)));       // 12 aylık referans vade: taksit toplamı ≤ aylık net kârın %40'ı
  const debt = debtOf(s), exposure = Math.max(0, cap - debt);
  const limit = lvl < 5 || tn.net <= 0 || s.businesses.length === 0 ? 0 : Math.max(0, Math.min(cap, eq, capacity, Math.round(cap * ECON.loanLimitMult)));
  return { limit, lvlCap: cap, debt, available: Math.max(0, Math.min(limit, exposure)), tier, equity: eq, capacity, trailingNet: tn.net, incomeDays: tn.days };
}
export const blocked = (s: GameState) => (bank(s).loans.some((l) => l.lateMonths >= BANK_CFG.lateBlockMonths) ? `Gecikmiş borcun ${BANK_CFG.lateBlockMonths}+ aydır ödenmedi: yeni kredi kapalı. Önce borcunu kapat veya yapılandır.` : null);
export function interestRate(s: GameState, type: string, months: number, discNext: boolean) {
  const base = BANK_CFG.interest[months], ty = BANK_CFG.types.find((x) => x.id === type);
  if (base === undefined || !ty) return null;
  const scoreAdj = 1.15 - bank(s).score / 1000 * 0.35;             // puan 0 → ×1,15 · puan 1000 → ×0,80
  const tierDisc = Math.min(0.12, tierOf(s).id * 0.015);
  return base * ty.mult * scoreAdj * (1 - tierDisc) * (discNext ? 1 - BANK_CFG.adInterestDiscount : 1);
}
export function quoteLoan(s: GameState, type: string, amount: number, months: number) {
  const ty = BANK_CFG.types.find((x) => x.id === type); const b = bank(s);
  const rate = interestRate(s, type, months, !!b.discNext);
  const principal = Math.floor(amount / 10) * 10;
  const err: string[] = [];
  if (!unlockStatus(s).open) err.push("Banka henüz açılmadı");
  const bl = blocked(s); if (bl) err.push(bl);
  if (!ty || rate === null) err.push("Geçersiz kredi türü veya vade");
  else {
    if (months < ty.minTerm || months > ty.maxTerm) err.push(`${ty.name} ${ty.minTerm}–${ty.maxTerm} ay vadelidir`);
    if (principal > ty.maxPrincipal) err.push(`${ty.name} en fazla ${fmt(ty.maxPrincipal)}`);
    if (BANK_CFG.tiers[ty.minTier].id > tierOf(s).id) err.push(`${ty.name} için ${BANK_CFG.tiers[ty.minTier].name} gerekir`);
  }
  const cl = creditLimit(s), lvl = playerLevel(s.xp);
  if (lvl < 5) err.push("Kredi için oyuncu seviyesi 5 gerekir");
  if (s.businesses.length === 0) err.push("Kredi için en az bir kurulu işletme gerekir");
  if (cl.trailingNet <= 0) err.push("Son 30 oyun gününde doğrulanmış net kâr yok; yeni kredi verilmez");
  else if (cl.incomeDays < 3) err.push("Yeterli gelir geçmişi yok (en az 3 gelirli gün)");
  if (lvl < 10 && b.loans.length >= 1) err.push("Yeni oyuncular tek aktif krediyle sınırlıdır; önce mevcut krediyi kapat");
  const lastReal = Math.max(b.lastOpenReal ?? 0, b.lastCloseReal ?? 0);
  if (lastReal > 0 && s.lastReal - lastReal < LOAN_COOLDOWN_REAL_MS) err.push(`Yeni kredi için ${Math.ceil((LOAN_COOLDOWN_REAL_MS - (s.lastReal - lastReal)) / 3600000)} gerçek saat beklemelisin (son açılış/kapanıştan 24 saat)`);
  if (principal < 1000) err.push("En az 1.000 TL");
  if (principal > cl.available) err.push(`Kullanılabilir limit ${fmt(cl.available)}`);
  const r = rate ?? 0, total = round2(principal * (1 + r)), inst = round2(total / months);
  const mn = cl.trailingNet, curInst = b.loans.reduce((a, l) => a + l.inst, 0);
  if (curInst + inst > mn * INST_MAX_RATIO) err.push(`Toplam taksit aylık net kârın %${Math.round(INST_MAX_RATIO * 100)}'ini geçemez (bu kredi ile %${mn > 0 ? Math.round((curInst + inst) / mn * 100) : "∞"})`);
  return { ok: err.length === 0, err, principal, rate: r, interest: round2(total - principal), total, months, inst, last: round2(total - inst * (months - 1)),
    firstDue: s.day + MONTH, lastDue: s.day + MONTH * months, monthlyNet: mn, ratio: mn > 0 ? (curInst + inst) / mn : Infinity, cashAfter: s.money + principal, adApplied: !!b.discNext };
}
function addLoan(n: GameState, type: string, q: ReturnType<typeof quoteLoan>) {
  const b = (n.bank = bank(n)); const l: Loan = { id: b.nextId++, type, principal: q.principal, total: q.total, n: q.months, paidN: 0, inst: q.inst, left: q.total,
    nextDue: n.day + MONTH, takenDay: n.day, overdue: 0, lateFee: 0, lateMonths: 0, restr: 0, deferred: false, feeHalved: false, rate: q.rate };
  b.loans.push(l); b.discNext = false; n.money += q.principal; n.pf = (n.pf ?? 0) + q.principal; b.lastOpenReal = n.lastReal;       // proje fonu: kilitli, yalnız kurulum/ekipman/stok/kira/personel için
  b.log.unshift({ day: n.day, text: `Kredi çekildi (${BANK_CFG.types.find((x) => x.id === type)?.name})`, amount: q.principal });
  b.notes.unshift({ id: b.nextId++, day: n.day, kind: "approved", text: `${fmt(q.principal)} kredi onaylandı; taksitler her 30 günde otomatik tahsil edilir.` });
  return l;
}
export function takeLoan(s: GameState, type: string, amount: number, months: number): R {
  const q = quoteLoan(s, type, amount, months); if (!q.ok) return fail(q.err[0]);
  const n = clone(s); addLoan(n, type, q); return { ok: true, s: n, msg: `${fmt(q.principal)} kredi hesaba geçti` };
}
/** Nakit yetmeyen işletmeyi eksik tutar kadar işletme kredisi (12 ay) ile açar. Tek adım: ya ikisi de olur ya hiçbiri. */
export function buyOnCredit(s: GameState, typeId: string, city: number, name?: string): R {
  const need = E.setupCost(typeId, city), short = Math.ceil((need - s.money) / 100) * 100;
  if (short <= 0) return fail("Nakdin yeterli; kredi gerekmiyor");
  const q = quoteLoan(s, "isletme", Math.max(1000, short), 12); if (!q.ok) return fail(q.err[0]);
  const n = clone(s); addLoan(n, "isletme", q);
  const r = E.buyBusiness(n, typeId, city, name); if (!r.ok) return r;
  return { ok: true, s: r.s, msg: `İşletme kuruldu; ${fmt(q.principal)} kredi çekildi` };
}
export const payoffOf = (l: Loan) => { const share = l.principal / l.total, intr = l.left * (1 - share); return round2(l.left * share + intr * (1 - BANK_CFG.earlyInterestDiscount) + l.overdue + l.lateFee); };
const find = (n: GameState, id: number) => n.bank?.loans.find((l) => l.id === id);
export function payEarly(s: GameState, id: number, amount: number | "full", mode: "installment" | "term" = "installment"): R {
  const n = clone(s), l = find(n, id), b = n.bank; if (!l || !b) return fail("Kredi bulunamadı");
  if (amount === "full") {
    const c = payoffOf(l); if (n.money < c) return fail(`Kapatmak için ${fmt(c)} gerekir`);
    if (c > freeCash(n)) return fail("Kredi fonu (proje fonu) ile başka krediyi kapatamazsın; serbest nakit gerekir");
    n.money -= c; b.paidTotal += c; l.left = 0; l.overdue = 0; l.lateFee = 0; b.log.unshift({ day: n.day, text: "Kredi erken kapatıldı", amount: -c });
    bankStep(n); return { ok: true, s: n, msg: `Kredi kapandı; ${fmt(c)} ödendi` };
  }
  const a = Math.floor(amount); if (a < 1000) return fail("En az 1.000 TL");
  if (a > n.money) return fail("Yetersiz nakit");
  if (a > freeCash(n)) return fail("Kredi fonu (proje fonu) ile erken ödeme yapılamaz; serbest nakit gerekir");
  if (a >= payoffOf(l)) return fail("Bu tutar borcu kapatır; 'Tam kapat'ı kullan");
  let rest = a; for (const k of ["lateFee", "overdue"] as const) { const x = Math.min(l[k], rest); l[k] = round2(l[k] - x); rest -= x; }
  n.money -= a; b.paidTotal += a; l.left = round2(Math.max(0, l.left - rest));
  const remN = l.n - l.paidN;
  if (mode === "installment") l.inst = round2(l.left / remN); else { const k = Math.max(1, Math.ceil(l.left / l.inst)); l.n = l.paidN + Math.min(remN, k); }
  b.log.unshift({ day: n.day, text: `Kısmi erken ödeme (${mode === "installment" ? "taksit azaldı" : "vade kısaldı"})`, amount: -a });
  return { ok: true, s: n, msg: "Ödeme yapıldı" };
}
export function restructureQuote(l: Loan, months: number) {
  const base = l.left + l.overdue + l.lateFee, total = round2(base * (1 + BANK_CFG.restructureFeeYear * months / 12));
  return { base, total, inst: round2(total / months), cost: round2(total - base) };
}
export function restructure(s: GameState, id: number, months: number): R {
  const n = clone(s), l = find(n, id), b = n.bank; if (!l || !b) return fail("Kredi bulunamadı");
  if (![6, 12, 24, 36].includes(months)) return fail("Geçersiz vade");
  if (l.restr >= BANK_CFG.restructureMax) return fail(`Bu kredi en fazla ${BANK_CFG.restructureMax} kez yapılandırılabilir`);
  const q = restructureQuote(l, months), share = l.principal / l.total;
  l.principal = round2(l.left * share + l.overdue + l.lateFee); l.total = q.total; l.left = q.total; l.n = months; l.paidN = 0; l.inst = q.inst;
  l.overdue = 0; l.lateFee = 0; l.lateMonths = 0; l.nextDue = n.day + MONTH; l.restr++;
  b.score = Math.max(0, b.score + BANK_CFG.scoreRestructure);
  b.log.unshift({ day: n.day, text: `Borç yapılandırıldı (${months} ay)`, amount: 0 });
  return { ok: true, s: n, msg: "Yapılandırıldı" };
}
// ---- mevduat ----
export function openDeposit(s: GameState, amount: number, days: number): R {
  const a = Math.floor(amount); if (!(days in BANK_CFG.deposit)) return fail("Geçersiz vade");
  if (a < 1000) return fail("En az 1.000 TL"); if (a > s.money) return fail("Yetersiz nakit");
  if (!unlockStatus(s).open) return fail("Banka henüz açılmadı");
  const n = clone(s), b = (n.bank = bank(n));
  const interest = days === 0 ? 0 : round2(a * BANK_CFG.deposit[days]);
  b.deposits.push({ id: b.nextId++, kind: days === 0 ? "vadesiz" : "vadeli", amount: a, days, start: n.day, due: n.day + days, interest });
  n.money -= a; b.log.unshift({ day: n.day, text: days === 0 ? "Vadesiz hesaba yatırıldı" : `${days} günlük vadeli hesap açıldı`, amount: -a });
  return { ok: true, s: n, msg: "Hesap açıldı" };
}
export function withdrawDeposit(s: GameState, id: number): R {
  const n = clone(s), b = n.bank, d = b?.deposits.find((x) => x.id === id); if (!b || !d) return fail("Hesap bulunamadı");
  let gain = 0;
  if (d.kind === "vadesiz") gain = round2(d.amount * BANK_CFG.deposit[0] * Math.min(1, (n.day - d.start) / MONTH));
  n.money += d.amount + gain; b.deposits = b.deposits.filter((x) => x !== d);
  b.log.unshift({ day: n.day, text: d.kind === "vadeli" ? "Vadeli hesap erken bozuldu (faiz kaybedildi)" : "Vadesiz hesaptan çekildi", amount: d.amount + gain });
  return { ok: true, s: n, msg: d.kind === "vadeli" ? "Para çekildi, faiz kaybedildi" : "Para çekildi" };
}
// ---- isteğe bağlı reklam avantajları (DEMO reklam; hepsi isteğe bağlı) ----
export function adLoanDiscount(s: GameState, now: number): R {
  if (s.bank?.discNext) return fail("İndirim zaten hazır: sonraki kredinde uygulanır");
  const g = E.adGateOpen(s, now); if (g) return fail(g);
  const n = clone(s), b = (n.bank = bank(n)); b.discNext = true; E.adMarkOpen(n, now); return { ok: true, s: n, msg: "Sonraki kredinde faiz %5 indirimli" };
}
export function adDefer(s: GameState, now: number, id: number): R {
  const l0 = find(s, id); if (!l0) return fail("Kredi bulunamadı"); if (l0.deferred) return fail("Bu kredi için erteleme kullanıldı");
  const g = E.adGateOpen(s, now); if (g) return fail(g);
  const n = clone(s), l = find(n, id)!; l.nextDue += BANK_CFG.adDeferDays; l.deferred = true; E.adMarkOpen(n, now); return { ok: true, s: n, msg: "Taksit 30 gün ertelendi (borç silinmez)" };
}
export function adLateHalf(s: GameState, now: number, id: number): R {
  const l0 = find(s, id); if (!l0) return fail("Kredi bulunamadı"); if (l0.lateFee <= 0) return fail("Gecikme cezası yok"); if (l0.feeHalved) return fail("İndirim zaten kullanıldı");
  const g = E.adGateOpen(s, now); if (g) return fail(g);
  const n = clone(s), l = find(n, id)!; l.lateFee = round2(l.lateFee * (1 - BANK_CFG.adLateDiscount)); l.feeHalved = true; E.adMarkOpen(n, now); return { ok: true, s: n, msg: "Gecikme cezası yarıya indi" };
}
export function setMute(s: GameState, kind: string, on: boolean): GameState { const n = clone(s); const b = (n.bank = bank(n)); b.mute[kind] = on; return n; }
export function clearNotes(s: GameState): GameState { const n = clone(s); if (n.bank) n.bank.notes = []; return n; }
/** Patron Asistanı: yalnızca öneri verir, kendi başına işlem yapmaz. */
export function assistantTips(s: GameState): string[] {
  const b = s.bank, out: string[] = []; if (!b) return ["Banka açıldığında kredi ve birikim önerilerini burada görürsün."];
  const next = b.loans.filter((l) => l.left > 0).sort((a, c) => a.nextDue - c.nextDue)[0];
  if (next) {
    const d = Math.max(0, Math.ceil(next.nextDue - s.day)); out.push(`Bir sonraki taksite ${d} oyun günü kaldı (${fmt(next.inst)}).`);
    if (s.money < next.inst) out.push("Kasan yaklaşan taksit için yetersiz; ödenemeyen kısım gecikmiş borç olur.");
    if (s.money > payoffOf(next) * 1.5) out.push(`Krediyi şimdi kapatırsan faiz tasarrufu sağlarsın (kapatma bedeli ${fmt(payoffOf(next))}).`);
    if (next.inst > Math.max(1, monthlyNet(s)) * 0.8) out.push("Aylık taksitlerin aylık net kârına göre yüksek; yapılandırarak aylık yükü azaltabilirsin.");
  }
  const debt = debtOf(s), w = E.netWorth(s);
  if (debt > Math.max(1, w) * 0.6) out.push("Borç oranın yüksek; yeni kredi çekmek riskli olabilir.");
  if (b.loans.some((l) => l.overdue > 0)) out.push("Gecikmiş borcun var; kasana para girince otomatik tahsil edilir.");
  const idle = s.money - (next?.inst ?? 0) * 2;
  if (!b.deposits.length && idle > 20_000 && b.loans.length === 0) out.push("Kullanmadığın nakdin bir kısmını vadeli hesaba yatırabilirsin (not: işletme yatırımı genelde daha kazançlıdır).");
  const cl = creditLimit(s); if (b.limitSeen && cl.limit > b.limitSeen * 1.5) out.push("Kredi limitin belirgin şekilde yükseldi.");
  return out.length ? out : ["Finansal durumun dengeli görünüyor."];
}
/** Şartlar bir kez sağlanınca banka kalıcı olarak açık kalır (servet sonradan düşse bile). */
export function syncBank(n: GameState) {
  if (n.bank?.unlocked) return;
  if (unlockStatus(n).open) { const b = (n.bank = bank(n)); b.unlocked = true; b.limitSeen = creditLimit(n).limit; b.log.unshift({ day: n.day, text: "Banka sistemi açıldı", amount: 0 }); b.notes.unshift({ id: b.nextId++, day: n.day, kind: "unlock", text: "Banka açıldı! Kredi, mevduat ve kampanyalar artık kullanılabilir." }); }
}
