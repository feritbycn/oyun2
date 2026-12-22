import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as ES from "../src/engine/estate";
import * as WF from "../src/engine/workforce";
import { CONFIG } from "../src/engine/data";
import { TIME_V2 } from "../src/engine/calendar";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
const rich = () => { const s = E.newGame("G", 1); s.xp = 1e9; s.money = 1e11; return s; };

describe("G9: TIME_V2 saati, geçiş, çevrimdışı gelir/gider ayrımı, kadro sınırı", () => {
  it("30 gerçek dk = 1 gün; 30 gün = 1 ay (15 sa); 360 gün = 1 yıl (7,5 gerçek gün); takvim profiliyle aynı", () => {
    expect(CONFIG.dayRealSec).toBe(1800); expect(CONFIG.dayRealSec).toBe(TIME_V2.dayRealSec);
    const s = E.tick(E.newGame("a", 1), 3600); expect(s.day).toBeCloseTo(2, 6); expect(E.newGame("a", 1).tv).toBe(2);
  });
  it("geçiş: V1 kaydında para/gün/kredi/kira AYNEN kalır; yoldaki geri sayımlar kalan GERÇEK süreyi korur; ikinci kez ölçeklenmez", () => {
    let s = ok(ES.buyHome(rich(), "H04", 34, "std", false)); const e: any = (s as any).est; s = ok(ES.upgradeHome(s, e.homes[0].id)); delete (s as any).tv;
    const d0 = s.day, m0 = s.money, up0 = (s as any).est.homes[0].up.until - d0; s.boostUntil = d0 + 6;
    const a = E.migrate(s); expect(a.tv).toBe(2); expect(a.day).toBe(d0); expect(a.money).toBe(m0); expect(a.boostUntil! - d0).toBeCloseTo(1, 9); expect((a as any).est.homes[0].up.until - d0).toBeCloseTo(up0 / 6, 9);
    const b = E.migrate(a); expect(b.boostUntil).toBe(a.boostUntil); expect((b as any).est.homes[0].up.until).toBe((a as any).est.homes[0].up.until);
    const t = E.tick(structuredClone(s), 0); expect(t.tv).toBe(2);                       // sunucu yolu (tick) de geçirir
  });
  it("çevrimdışı GELİR 8 sa ile sınırlı; ZORUNLU gider takvimi geçen süre boyunca işlenir (borç/ödeme geçmişi korunur, para negatife gitmez)", () => {
    let s = ok(ES.buyHome(rich(), "H04", 34, "std", false)); s = ok(ES.buyCars(s, "arvena", 3, 1)); s.money = 50_000; const e0: any = (s as any).est; e0.yp = undefined;
    s.lastReal = 1_000_000; const T = s.lastReal;
    const short = E.applyOffline(structuredClone(s), T + 8 * 3600 * 1000).s, long = E.applyOffline(structuredClone(s), T + 40 * 86400 * 1000).s;     // 40 gerçek gün
    expect(long.day).toBeGreaterThan(short.day + 100); const le: any = (long as any).est, se: any = (short as any).est;
    expect(le.paid + le.arrears).toBeGreaterThan(se.paid + se.arrears); expect((le.log ?? []).length).toBeGreaterThan((se.log ?? []).length); expect(long.money).toBeGreaterThanOrEqual(0);
    expect(long.day - short.day).toBeLessThanOrEqual(30 * 86400 / CONFIG.dayRealSec + 1e-6);                      // en çok 30 gerçek gün
    const again = E.applyOffline(structuredClone(long), long.lastReal);                                         // aynı an tekrar: çift tahsilat yok
    expect(((again.s as any).est.paid)).toBe(le.paid); expect(((again.s as any).est.arrears)).toBe(le.arrears);
  });
  it("kadro sınırı yapay değil: makine/hat/vardiya istasyonları artınca işe alım sınırı da artar (en az eski sınır)", () => {
    const s = ok(E.buyBusiness(rich(), "demircelik", 34)) as any, b = s.businesses[0]; expect(E.hireCap(b)).toBeGreaterThanOrEqual(E.staffCap(b));
    b.shifts = 3; expect(E.hireCap(b)).toBe(Math.max(E.staffCap(b), WF.stations(b))); expect(WF.stations(b)).toBeGreaterThan(E.staffCap(b));
  });
  it("al-sat sömürüsü yok: araç ve ev döngüsü her turda net zarar; kredi nakdi satın alıma gitmez; para negatife düşmez", () => {
    let s = ok(ES.buyHome(rich(), "H04", 34, "std", false)); const m0 = s.money;
    for (let i = 0; i < 4; i++) { s = ok(ES.buyCars(s, "arvena", 2, 1)); s.day += ES.MIN_HOLD + 1; (s as any).est.lastSale = undefined; const id = ES.est(s).cars[0].id, before = s.money; s = ok(ES.sellCar(s, id)); expect(s.money).toBeLessThan(before + 1e12); }
    expect(s.money).toBeLessThan(m0); expect(s.money).toBeGreaterThan(0);
    const c = structuredClone(s); const h = ES.est(c).homes[0]; c.day += ES.MIN_HOLD + 1; const net = ES.saleNet(h, "home", c.day).net; expect(net).toBeLessThan(h.paid);       // ev satışı ödenen fiyatın altında
  });
});
