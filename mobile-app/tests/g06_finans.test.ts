import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as ES from "../src/engine/estate";
import * as F from "../src/engine/finance";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
const rich = (m = 1e12) => { const s = E.newGame("G", 1); s.xp = 1e9; s.money = m; return s; };
const adv = (s: GameState, d: number) => { ES.estateStep(s, d); s.day += d; return s; };
const setup = () => { let s = rich(); s = ok(ES.buyHome(s, "H08", 34, "std", false)); s = ok(ES.buyCars(s, "arvena", 3, 2)); return s; };

describe("G6: finans merkezi verisi", () => {
  it("yıllık kalemler ayrı satır: kasko, trafik sigortası, MTV, emlak vergisi, konut sigortası; önce/sonra bakiye ve benzersiz işlem no", () => {
    const s = setup(); adv(s, 361); const r = F.rows(s).filter((x) => x.no.startsWith("EV-")); const cats = new Set(r.map((x) => x.cat));
    for (const c of ["car_kasko", "car_traffic", "car_tax", "home_tax", "home_insure", "home_monthly", "car_monthly"]) expect(cats.has(c), c).toBe(true);
    expect(new Set(r.map((x) => x.no)).size).toBe(r.length); expect(r.every((x) => x.before !== undefined && x.after !== undefined && x.before >= x.after && x.st === "ödendi")).toBe(true);
    expect(r.find((x) => x.cat === "car_kasko")!.label).toMatch(/Kasko/); expect(r.find((x) => x.cat === "home_insure")!.label).toMatch(/Konut sigortası/);
  });
  it("özet: gün/ay/yıl dönemleri kayıtların toplamıdır; kategori etiketleri tanımlı", () => {
    const s = setup(); for (let i = 0; i < 400; i++) adv(s, 1); const y = F.summary(s, "yil"), m = F.summary(s, "ay"), g = F.summary(s, "gun");
    expect(y.exp).toBeGreaterThan(m.exp); expect(m.exp).toBeGreaterThanOrEqual(g.exp); const sum = Object.values(y.expense).reduce((a, b) => a + b, 0); expect(Math.abs(sum - y.exp)).toBeLessThan(0.01);
    for (const k of Object.keys(y.expense)) expect(F.CAT_LABEL[k], k).toBeTruthy();
    expect(Math.abs(y.exp - ES.est(s).log!.filter((r) => r.st === "ödendi" && r.d > s.day - 361).reduce((a, r) => a + r.a, 0))).toBeLessThan(0.05);
  });
  it("işletme defteri: gelir/gider/maaş gün satırları; kayıt olmayan hiçbir gelir uydurulmaz", () => {
    const s = rich(); s.ledger = [{ day: 5, income: 1000, salary: 100, opex: 200, collected: 700 } as any]; const r = F.rows(s); expect(r.map((x) => x.cat).sort()).toEqual(["biz_income", "biz_opex", "biz_salary"]);
    const empty = rich(); empty.ledger = []; expect(F.rows(empty).length).toBe(0); expect(F.summary(empty, "yil").net).toBe(0);
  });
  it("borç = gecikti; vade = bekliyor; borç ödenince gecikti kalmaz; borç satırı log'da kalıcı", () => {
    let s = setup(); s.money = 100; adv(s, 40); const pd = F.pending(s, 60); expect(pd.some((x) => x.st === "gecikti")).toBe(true); expect(pd.some((x) => x.st === "bekliyor")).toBe(true);
    expect(F.rows(s).some((x) => x.st === "gecikti")).toBe(true); s.money = 1e9; s = ok(ES.payArrears(s)); expect(F.pending(s, 60).some((x) => x.st === "gecikti")).toBe(false); expect(F.rows(s).some((x) => x.cat === "debt_pay")).toBe(true); expect(F.rows(s).some((x) => x.st === "gecikti")).toBe(false); expect(F.rows(s).some((x) => /sonradan ödendi/.test(x.label))).toBe(true);
  });
  it("kredi taksiti satırı yalnız banka günlüğünde olan taksitten gelir", () => {
    const s = rich(); expect(F.rows(s).some((x) => x.cat === "bank")).toBe(false); s.bank = { log: [{ day: 3, text: "Taksit otomatik ödendi (1/6)", amount: -500 }, { day: 3, text: "Kredi açıldı", amount: 3000 }] } as any; const r = F.rows(s).filter((x) => x.cat === "bank"); expect(r.length).toBe(1); expect(r[0].amount).toBe(500);
  });
});
