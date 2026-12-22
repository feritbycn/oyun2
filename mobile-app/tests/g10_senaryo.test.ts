import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as ES from "../src/engine/estate";
import { screenOf } from "../src/ui/notif_ui";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
const rich = () => { const s = E.newGame("G", 1); s.xp = 1e9; s.money = 1e11; return s; };

describe("G10: uçtan uca senaryolar (motor düzeyi)", () => {
  it("eski (V1) kayıt: işletme/ev/araç/bakiye korunur; yıllık gider çift tahsil edilmez; geçiş sonrası uzun çevrimdışı güvenli", () => {
    let s = ok(ES.buyCars(ok(ES.buyHome(rich(), "H04", 34, "std", false)), "arvena", 2, 3)); s = ok(E.buyBusiness(Object.assign(s, { money: 1e8 }), "cay", 34));
    delete (s as any).tv; const e: any = (s as any).est; for (const x of [...e.homes, ...e.cars]) delete x.yp; delete e.gar;      // V1 / G5 öncesi kayıt biçimi
    const homes = e.homes.length, cars = e.cars.length, biz = s.businesses.length; s.lastReal = 5e6;
    const a = E.applyOffline(structuredClone(s), s.lastReal + 3 * 86400_000).s, ae: any = (a as any).est;
    expect(a.tv).toBe(2); expect(ae.homes.length).toBe(homes); expect(ae.cars.length).toBe(cars); expect(a.businesses.length).toBe(biz); expect(a.money).toBeGreaterThan(0);
    const yearly = (ae.log ?? []).filter((r: any) => r.per === "yıllık"); expect(yearly.length).toBe(0);        // eski kayıtlarda yıl dönümü geçiş gününden başlar: 3 günde yıllık tahsilat yok
  });
  it("10 aynı araç: kapasite varsa toplu alınır, kimlikler benzersiz; kapasite yoksa tamamı reddedilir (kısmi alım yok)", () => {
    const s = ok(ES.buyHome(rich(), "H09", 34, "std", false)); const r = ES.buyCars(s, "arvena", 1, 10); expect(r.ok).toBe(true); const c = ES.est((r as any).s).cars; expect(new Set(c.map((x) => x.id)).size).toBe(10);
    const t = ok(ES.buyHome(rich(), "H02", 34, "std", false)); const bad = ES.buyCars(t, "arvena", 1, 10); expect(bad.ok).toBe(false); expect(ES.est(t).cars.length).toBe(0);
  });
  it("garaj 100 üstü paketlerle büyür; bildirime dokunma doğru ekranı seçer (estate, finance, garage linkleri)", () => {
    const s = rich(); (s as any).est = { homes: [], cars: [], seq: 0, arrears: 0, paid: 0, gar: { lvl: 6, packs: 2 } }; expect(ES.garageCap(ES.est(s))).toBe(150);
    expect(screenOf("patronlar://estate")).toBe("estate"); expect(screenOf("patronlar://finance/pay")).toBe("finance"); expect(screenOf("")).toBe("home");
  });
});
