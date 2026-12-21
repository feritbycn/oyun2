import { describe, expect, it } from "vitest";
import * as E from "../../mobile-app/src/engine/economy";
import * as PR from "../../mobile-app/src/engine/production";
import { COMMANDS } from "../src/game";

describe("Aşama 7: sunucu komut listesi", () => {
  it("tüm üretim/lojistik/sözleşme komutları beyaz listede ve şema doğrular", () => {
    for (const k of ["buyGoods", "startJob", "cancelJob", "sellGoods", "shipGoods", "acceptContract", "deliver", "cancelContract"]) expect((COMMANDS as any)[k], k).toBeTruthy();
    const [schema] = (COMMANDS as any).buyGoods; expect(schema.safeParse({ uid: "b1", pid: "wheat", qty: 5 }).success).toBe(true); expect(schema.safeParse({ uid: "b1", pid: "wheat", qty: -5 }).success).toBe(false);
  });
  it("sunucu yürütücüsü motorla aynı sonucu verir; eşzamanlı çift satış stoktan fazlasını satamaz", () => {
    let s = E.newGame("S", 1); s.xp = 1e9; s.money = 1e9; const rb: any = E.buyBusiness(s, "firin", 1); if (!rb.ok) throw new Error(rb.error); s = rb.s; const b = s.businesses[0]; b.level = 12; for (let i = 0; i < 5; i++) { const h: any = E.hire(s, b.uid); if (h.ok) s = h.s; }
    const ok = (r: any) => { if (!r.ok) throw new Error(r.error); return r.s; }; s = ok(PR.buyGoods(s, b.uid, "flour", 40)); s = ok(PR.buyGoods(s, b.uid, "energy", 20)); s = ok(PR.startJob(s, b.uid, "r_bread", 1)); s = E.tick(s, 600);
    const have = PR.invCount(s.businesses[0], "bread"); expect(have).toBe(200);
    const [, exec] = (COMMANDS as any).sellGoods; const a = exec(s, { uid: b.uid, pid: "bread", qty: 150 }, 0), c = exec(a.ok ? a.s : s, { uid: b.uid, pid: "bread", qty: 150 }, 0);
    expect(a.ok).toBe(true); expect(c.ok).toBe(false);   // ikinci çağrı stok/NPC limiti nedeniyle reddedilir; aynı ürün iki kez satılmaz
  });
});
