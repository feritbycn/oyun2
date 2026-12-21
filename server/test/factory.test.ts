import { describe, expect, it } from "vitest";
import { COMMANDS } from "../src/game";
import * as E from "../../mobile-app/src/engine/economy";

describe("Aşama 12/20: fabrika komutları sunucu tarafındadır", () => {
  it("beyaz listede hat/filo/geri çağırma komutları var; üretim/stok/fire değerini doğrudan yazan komut yok", () => {
    for (const k of ["addLine", "recallLot", "buyTruck", "serviceTruck", "sellTruck", "dispatch"]) expect(COMMANDS[k], k).toBeTruthy();
    expect(Object.keys(COMMANDS).filter((k) => /setStock|setOutput|setProduction|setScrap|setLines|setCap/i.test(k))).toEqual([]);
  });
  it("istemci maliyet/kapasite gönderemez; hat komutu yalnız işletme kimliği alır", () => {
    const p: any = (COMMANDS.addLine[0] as any).safeParse({ uid: "a", cost: 0, lines: 99 }); expect(p.success).toBe(true); expect(p.data.cost).toBeUndefined(); expect(p.data.lines).toBeUndefined();
    expect((COMMANDS.dispatch[0] as any).safeParse({ from: "a", to: "b", pid: "flour", qty: -5, truck: 1 }).success).toBe(false);
  });
  it("komut gerçek durumda çalışır: hat kurulur ve ücret düşer; üretim dışı işletmede reddedilir", () => {
    let s = E.newGame("R", 1); s.xp = 1e9; s.money = 1e10; s = (E.buyBusiness(s, "un", 34) as any).s; s.businesses[0].level = 30;
    const r: any = (COMMANDS.addLine[1] as any)(s, { uid: s.businesses[0].uid }, Date.now()); expect(r.ok, r.error).toBe(true); expect(r.s.money).toBeLessThan(s.money);
    let t = E.newGame("R", 1); t.xp = 1e9; t.money = 1e10; t = (E.buyBusiness(t, "restoran", 34) as any).s; t.businesses[0].level = 30; expect(((COMMANDS.addLine[1] as any)(t, { uid: t.businesses[0].uid }, Date.now())).ok).toBe(false);
  });
});
