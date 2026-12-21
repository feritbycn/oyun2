import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as ES from "../src/engine/estate";
import * as CF from "../src/engine/clanfin";
import { CONFIG } from "../src/engine/data";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
const clan = (m = 1e9) => { const s = E.newGame("Klan", 1); s.xp = 1e9; s.money = m; return s; };

describe("Aşama 15/20: klan ekonomisi hesapları", () => {
  it("komut beyaz listesi: kredi/banka/lüks/hisse/hediye komutları klan için kapalı; mülk alım/satımı her zaman onaylı", () => {
    for (const c of ["takeLoan", "borrow", "repay", "buyLux", "buyStock", "gift", "transfer", "propBuy", "claimDaily"]) expect(CF.CLAN_CMDS.has(c), c).toBe(false);
    for (const c of ["buyHome", "buyCar", "sellHome", "sellCar", "sell"]) expect(CF.ALWAYS_APPROVE.has(c), c).toBe(true);
    expect(CF.CLAN_CMDS.has("hire")).toBe(true); expect(CF.CLAN_CMDS.has("addLine")).toBe(true);
  });
  it("rapor: boş klan nötr; kasa yetmeyen günlük net negatif → runway ve uyarı", () => {
    const s = clan(1000), r = CF.report(s); expect(r.balance).toBe(1000); expect(r.businesses.length).toBe(0); expect(r.insolvent).toBe(false); expect(r.runwayDays).toBeNull();
    const h = ok(ES.buyHome({ ...clan(), money: 1e9 } as any, "H01", 34, "std", false) as any), r2 = CF.report({ ...h, money: 100 });
    expect(r2.assetCost).toBeGreaterThan(0); expect(r2.runwayDays).not.toBeNull(); expect(r2.insolvent).toBe(true); expect(r2.warnings.some((w) => w.includes("Kasa"))).toBe(true);
  });
  it("prestij: benzersiz ev modeli +150, aynı model ikinci kez sayılmaz; araç model/kademe başına +100; bölge ve şampiyonluk tavanlı", () => {
    let s = clan(); s = ok(ES.buyHome(s, "H01", 34, "std", false) as any); expect(CF.prestige(s).homes).toBe(150);
    s = ok(ES.buyHome(s, "H01", 34, "std", false) as any); expect(CF.prestige(s).homes).toBe(150);
    s = ok(ES.buyHome(s, "H02", 34, "std", false) as any); expect(CF.prestige(s).homes).toBe(300);
    s = ok(ES.buyCar(s, ES.FAMS[0].id, 1) as any); s = ok(ES.buyCar(s, ES.FAMS[0].id, 2) as any); expect(CF.prestige(s).cars).toBe(200);
    expect(CF.prestige(s, 99, 99).terr).toBe(2500); expect(CF.prestige(s, 0, 99).champ).toBe(4000); expect(CF.prestige(s, -3, -3).total).toBe(CF.prestige(s).total);
  });
  it("klan işletmesi: net işletme kârı %25 sınırını aşmaz (aynı motor); kira ödenemezse askıya düşer, kasa negatife inmez", () => {
    let s = clan(5e6); const r: any = E.buyBusiness(s, "cay", 34); s = r.s; for (let i = 0; i < 30; i++) s = E.tick(s, CONFIG.dayRealSec);
    expect(s.money).toBeGreaterThanOrEqual(-1e-6); const rp = CF.report(s); for (const b of rp.businesses) if (b.gross > 0) expect(b.net / b.gross).toBeLessThanOrEqual(0.25 + 1e-6);
  });
});
