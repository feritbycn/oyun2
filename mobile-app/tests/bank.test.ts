import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as K from "../src/engine/bankops";
import { BANK_CFG, newBank } from "../src/engine/bank";
import { season } from "./season";

const T0 = 1_700_000_000_000;
function rich(cash = 200_000) {
  let s = E.newGame("B", T0); s.xp = 1e6; s.money = 100_000;
  const r = E.buyBusiness(s, "bakkal", 6); if (!r.ok) throw new Error(r.error); s = r.s; s.money = cash; s.businesses[0].staff = 1; s.businesses[0].level = 80;
  return season(s);
}
const ok = <T extends E.Result>(r: T) => { if (!r.ok) throw new Error((r as any).error); return r.s; };

describe("banka kilidi ve limit", () => {
  it("şartlar eksikse kapalı, tamamlanınca açık; eksik şartlar listelenir", () => {
    const s = E.newGame("B", T0); const u = K.unlockStatus(s);
    expect(u.open).toBe(false); expect(u.items.some((x) => !x.ok)).toBe(true);
    expect(K.takeLoan(s, "isletme", 5000, 6).ok).toBe(false);
    expect(K.unlockStatus(rich()).open).toBe(true);
  });
  it("limit seviye tavanı, kazanılmış özkaynak ve doğrulanmış net kâr kapasitesinin en küçüğüdür; borçla azalır", () => {
    const a = rich(100_000); const cl = K.creditLimit(a);
    expect(cl.limit).toBe(Math.max(0, Math.min(cl.lvlCap, cl.equity, cl.capacity)));
    const poorEq = rich(1e6); poorEq.core = 5000; expect(K.creditLimit(poorEq).limit).toBeLessThanOrEqual(5000);       // özkaynak yetmiyorsa limit düşer
    const s2 = ok(K.takeLoan(a, "isletme", 5_000, 12)); expect(K.creditLimit(s2).available).toBeLessThan(cl.available);
  });
  it("nakit/varlık servet limiti büyütmez (ödünç para ve brüt varlık girdi değil)", () => { expect(K.creditLimit(rich(1e12)).limit).toBe(K.creditLimit(rich(100_000)).limit); });
  it("seviye 1–4 kapalı; net kâr ≤ 0 veya gelir geçmişi yok → yeni kredi yok", () => {
    const low = rich(); low.xp = 0; expect(K.creditLimit(low).limit).toBe(0); expect(K.quoteLoan(low, "isletme", 5000, 12).ok).toBe(false);
    const neg = rich(); neg.ledger = neg.ledger.map((d) => ({ ...d, income: 100, opex: 5000, salary: 0 })); expect(K.creditLimit(neg).limit).toBe(0); expect(K.quoteLoan(neg, "isletme", 5000, 12).err.join()).toMatch(/net kâr yok/);
    const none = rich(); none.ledger = []; expect(K.quoteLoan(none, "isletme", 5000, 12).ok).toBe(false);
  });
  it("seviye kademeleri: 5–9 → 10k, 10–19 → 25k, 20–29 → 50k, 30–49 → 100k, 50–74 → 250k, 75–99 → 500k, 100+ dinamik", () => {
    expect([1, 4, 5, 9, 10, 19, 20, 29, 30, 49, 50, 74, 75, 99, 100, 101].map(K.tierCapOf)).toEqual([0, 0, 10000, 10000, 25000, 25000, 50000, 50000, 100000, 100000, 250000, 250000, 500000, 500000, 550000, 600000]);
  });
});
describe("kredi kuralları (denge)", () => {
  it("taksit toplamı doğrulanmış aylık net kârın %40'ını geçemez", () => {
    const s = rich(1e9); s.core = 1e9; s.xp = 1e9; const r = K.quoteLoan(s, "isletme", 400_000, 3); expect(r.ok).toBe(false); expect(r.err.join()).toMatch(/%40|limit/);
  });
  it("art arda kredi 24 GERÇEK saat bekleme süresine takılır (oyun günü değil); süre sonra çekilebilir", () => {
    const s = ok(K.takeLoan(rich(1e7), "isletme", 5_000, 12)); s.xp = 1e9; const r = K.quoteLoan(s, "isletme", 5_000, 12);
    expect(r.err.join()).toMatch(/gerçek saat/); const t = structuredClone(s); t.day += 400; expect(K.quoteLoan(t, "isletme", 5_000, 12).err.join()).toMatch(/gerçek saat/);       // oyun günü beklemek atlatmaz
    const u = structuredClone(s); u.lastReal += 24 * 3600 * 1000 + 1; expect(K.quoteLoan(u, "isletme", 5_000, 12).err.join()).not.toMatch(/gerçek saat/);
  });
  it("seviye <10: tek aktif kredi; kredi proje fonuna girer (kilitli) ve fonla başka kredi kapatılamaz", () => {
    const s0 = rich(1e7); s0.xp = 20000; const s = ok(K.takeLoan(s0, "isletme", 5_000, 12)); expect(s.pf).toBe(5_000); expect(K.lockedFunds(s)).toBe(5_000); expect(K.freeCash(s)).toBe(s.money - 5_000);
    const poor = structuredClone(s); poor.money = 5_000; expect(K.payEarly(poor, 1, "full").ok).toBe(false);       // borçla borç kapatma döngüsü yok
  });
  it("düşük seviyede limit seviye tavanıyla sınırlı", () => {
    const s = rich(1e12); s.xp = 0; expect(K.creditLimit(s).limit).toBeLessThanOrEqual(K.levelLoanCap(1));
  });
});
describe("kredi çekme ve faiz", () => {
  it("vade uzadıkça aylık taksit düşer, toplam geri ödeme artar; ana para kasaya geçer", () => {
    const s = rich(); const q3 = K.quoteLoan(s, "isletme", 10_000, 3), q24 = K.quoteLoan(s, "isletme", 10_000, 24);
    expect(q24.inst).toBeLessThan(q3.inst); expect(q24.total).toBeGreaterThan(q3.total);
    const r = ok(K.takeLoan(s, "isletme", 10_000, 12)); expect(r.money).toBeCloseTo(s.money + 10_000, 2);
    const l = r.bank!.loans[0]; expect(l.total).toBeCloseTo(K.quoteLoan(s, "isletme", 10_000, 12).total, 2);
  });
  it("limit aşımı, kısa/uzun vade ve tür sınırları reddedilir", () => {
    const s = rich(); expect(K.takeLoan(s, "isletme", 1e9, 12).ok).toBe(false);
    expect(K.takeLoan(s, "esnaf", 5000, 48).ok).toBe(false); expect(K.takeLoan(s, "holding", 5000, 12).ok).toBe(false);
  });
  it("net servet kredi çekmekle yapay artmaz", () => {
    const s = rich(), w0 = E.netWorth(s), r = ok(K.takeLoan(s, "isletme", 10_000, 12));
    expect(Math.abs(E.netWorth(r) - w0)).toBeLessThan(5);
  });
  it("taksit toplamı sözleşme toplamına eşit (yuvarlama son taksitte)", () => {
    let s = ok(K.takeLoan(rich(10_000_000), "isletme", 10_007, 6)); s.businesses = []; const tot = s.bank!.loans[0].total, m0 = s.money;
    E.advance(s, 30 * 7); expect(s.bank!.loans.length).toBe(0); expect(m0 - s.money).toBeCloseTo(tot, 1);
  });
});
describe("otomatik taksit tahsilatı", () => {
  it("her 30 günde bir, tam bir kez kesilir; parçalı ilerleme aynı sonucu verir", () => {
    const base = ok(K.takeLoan(rich(1_000_000), "isletme", 12_000, 12)); base.businesses = [];
    const a = structuredClone(base), b = structuredClone(base);
    E.advance(a, 30.5); for (let i = 0; i < 61; i++) E.advance(b, 0.5);
    expect(a.bank!.loans[0].paidN).toBe(1); expect(b.bank!.loans[0].paidN).toBe(1); expect(a.money).toBeCloseTo(b.money, 2);
    E.advance(a, 0.1); expect(a.bank!.loans[0].paidN).toBe(1);
    expect(a.bank!.notes.some((n) => n.kind === "installment_paid")).toBe(true); expect(a.bank!.score).toBeGreaterThan(500);
  });
  it("çevrimdışıyken de taksitler işlenir (işletmesiz bile)", () => {
    let s = ok(K.takeLoan(rich(1_000_000), "isletme", 12_000, 12)); s.businesses = []; s.lastReal = T0;
    const r1 = E.applyOffline(s, T0 + 8 * 3600 * 1000), r = E.applyOffline(r1.s, T0 + 16 * 3600 * 1000);   // V2: 8 sa = 16 oyun günü; iki kapanış = 32 gün
    expect(r.s.bank!.loans[0].paidN).toBeGreaterThanOrEqual(1); expect((r1.report?.loanPaid ?? 0) + (r.report?.loanPaid ?? 0)).toBeGreaterThan(0);
  });
  it("saat geri alınınca ilerleme/tahsilat geriye gitmez", () => {
    let s = ok(K.takeLoan(rich(), "isletme", 12_000, 12)); const r = E.applyOffline(s, s.lastReal - 3 * 3600 * 1000);
    expect(r.s.bank!.loans[0].paidN).toBe(0); expect(r.s.day).toBe(s.day);
  });
});
describe("yetersiz bakiye, gecikme, puan, yapılandırma", () => {
  function broke() { let s = ok(K.takeLoan(rich(30_000), "isletme", 20_000, 12)); s.businesses = []; s.money = 0; return s; }
  it("ödenemeyen taksit gecikmiş borç olur; ceza sınırlıdır; yeni para gelince tahsil edilir", () => {
    const s = broke(); E.advance(s, 31); const l = s.bank!.loans[0];
    expect(l.overdue).toBeGreaterThan(0); expect(s.bank!.score).toBeLessThan(500); expect(s.bank!.notes.some((n) => n.kind === "installment_missed")).toBe(true);
    E.advance(s, 30 * 5); expect(s.bank!.loans[0].lateFee).toBeLessThanOrEqual(l.total * BANK_CFG.lateCap + 0.01);
    expect(K.takeLoan(s, "isletme", 5000, 6).ok).toBe(false);          // 3+ ay gecikme: yeni kredi kapalı
    s.money = 1e7; E.advance(s, 0.1); expect(s.bank!.loans[0].overdue).toBe(0);
  });
  it("yapılandırma aylık yükü düşürür, maliyeti gösterilir, tekrar sınırlıdır", () => {
    let s = broke(); E.advance(s, 31); const l = s.bank!.loans[0], q = K.restructureQuote(l, 24);
    expect(q.inst).toBeLessThan(l.inst); expect(q.cost).toBeGreaterThan(0);
    s = ok(K.restructure(s, l.id, 24)); expect(s.bank!.loans[0].overdue).toBe(0);
    s = ok(K.restructure(s, l.id, 36)); expect(K.restructure(s, l.id, 12).ok).toBe(false);
  });
  it("erken ödeme: tam kapama faiz indirimli; kısmi ödeme taksiti ya da vadeyi azaltır", () => {
    const s = rich(1_000_000), t = ok(K.takeLoan(s, "isletme", 100_000, 24)), l = t.bank!.loans[0];
    expect(K.payoffOf(l)).toBeLessThan(l.total); expect(K.payoffOf(l)).toBeGreaterThan(l.principal);
    const a = ok(K.payEarly(t, l.id, 50_000, "installment")); expect(a.bank!.loans[0].inst).toBeLessThan(l.inst);
    const b = ok(K.payEarly(t, l.id, 50_000, "term")); expect(b.bank!.loans[0].n).toBeLessThan(l.n);
    const c = ok(K.payEarly(t, l.id, "full")); expect(c.bank!.loans.length).toBe(0); expect(c.bank!.completed).toBe(1);
    const poor = structuredClone(t); poor.money = 10; expect(K.payEarly(poor, l.id, "full").ok).toBe(false);
  });
});
describe("reklam avantajları, mevduat, istismar", () => {
  it("reklam: sonraki kredide %5 faiz indirimi (ana parayı değiştirmez), tek seferlik, birikmez", () => {
    const s = rich(), n = Date.now(), a = ok(K.adLoanDiscount(s, n));
    const q0 = K.quoteLoan(s, "isletme", 10_000, 12), q1 = K.quoteLoan(a, "isletme", 10_000, 12);
    expect(q1.interest / q0.interest).toBeCloseTo(0.95, 2); expect(q1.principal).toBe(q0.principal);
    expect(K.adLoanDiscount(a, n + 60_000).ok).toBe(false);
    const t = ok(K.takeLoan(a, "isletme", 10_000, 12)); expect(t.bank!.discNext).toBe(false);
  });
  it("reklam: taksit erteleme borcu silmez ve bir kez kullanılır", () => {
    const t = ok(K.takeLoan(rich(), "isletme", 10_000, 12)), l = t.bank!.loans[0], d = ok(K.adDefer(t, Date.now(), l.id));
    expect(d.bank!.loans[0].nextDue).toBe(l.nextDue + 30); expect(d.bank!.loans[0].left).toBe(l.left); expect(K.adDefer(d, Date.now() + 99_000, l.id).ok).toBe(false);
  });
  it("mevduat: vade sonunda faizle döner; erken bozunca faiz kaybedilir; krediyle mevduat kâr ettirmez", () => {
    const s = rich(), d = ok(K.openDeposit(s, 100_000, 30)); expect(E.netWorth(d)).toBeCloseTo(E.netWorth(s), 0);
    const w = structuredClone(d); const e = ok(K.withdrawDeposit(w, w.bank!.deposits[0].id)); expect(e.money).toBeCloseTo(s.money, 2);
    d.businesses = []; E.advance(d, 31); expect(d.money).toBeCloseTo(s.money + 2_000, 0); expect(d.bank!.deposits.length).toBe(0);
    let x = ok(K.takeLoan(rich(1_000_000), "isletme", 100_000, 6)); x = ok(K.openDeposit(x, 100_000, 180)); x.businesses = [];
    const before = x.money + 100_000; E.advance(x, 181); expect(x.money).toBeLessThan(before + 0);   // faiz geliri < kredi maliyeti
  });
  it("banka tick ile kalıcı açılır; servet sonradan düşse de açık kalır", () => {
    let s = rich(); s = E.tick(s, 1); expect(s.bank?.unlocked).toBe(true); s.money = 0; s.businesses = []; expect(K.unlockStatus(s).open).toBe(true);
  });
  it("kredi puanı sınıfları ve müşteri seviyesi", () => { expect(K.tierOf(rich()).id).toBeGreaterThanOrEqual(0); });
  it("kredi ile işletme açma: eksik tutar kadar kredi, atomik", () => {
    const s = rich(); s.money = 2000; s.bank = { ...newBank(), unlocked: true }; const need = E.setupCost("kafe", 6);
    s.xp = 1e6; const r = K.buyOnCredit(s, "kafe", 6); if (need - 2000 > K.creditLimit(s).available) expect(r.ok).toBe(false);
    else { const n = ok(r); expect(n.businesses.length).toBe(2); expect(n.bank!.loans.length).toBe(1); }
    expect(K.buyOnCredit(rich(1e9), "bakkal", 6).ok).toBe(false);
  });
});

describe("20 aşama · Aşama 5: kredi ile zenginleşme yok", () => {
  it("kredi çekip erken kapatmak net serveti artırmaz; kredi nakdi kilitli proje fonudur", () => {
    const s0 = rich(1e7); s0.xp = 20000; const w0 = E.netWorth(s0), s = ok(K.takeLoan(s0, "isletme", 5_000, 12));
    expect(s.pf).toBe(5_000); expect(K.freeCash(s)).toBe(s.money - 5_000); expect(E.netWorth(s)).toBeLessThanOrEqual(w0 + 1);       // borç düşüldüğü için net servet artmaz
    const rich2 = structuredClone(s); rich2.money += 100_000; const q = K.payoffOf(rich2.bank!.loans[0]); const paid = ok(K.payEarly(rich2, 1, "full")); expect(paid.money).toBeLessThan(rich2.money);       // kapatmak maliyetlidir
    expect(q).toBeGreaterThan(5_000 * 0.9);
  });
});
