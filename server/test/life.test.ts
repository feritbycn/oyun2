import { describe, expect, it } from "vitest";
import * as E from "../../mobile-app/src/engine/economy";
import { COMMANDS } from "../src/game";

describe("Aşama 10: sunucu komutları", () => {
  it("borsa/emlak/lüks komutları beyaz listede, şema geçersiz girdiyi reddeder, yürütücü sunucuda çalışır", () => {
    for (const k of ["stockBuy", "stockSell", "propBuy", "propSell", "propUpgrade", "propLease", "luxBuy", "luxSell"]) expect((COMMANDS as any)[k], k).toBeTruthy();
    const [sch, ex] = (COMMANDS as any).stockBuy; expect(sch.safeParse({ id: "MAVI", qty: 0 }).success).toBe(false); expect(sch.safeParse({ id: "MAVI", qty: 1e9 }).success).toBe(false);
    const s = E.newGame("S", 1); s.money = 1e7; const r = ex(s, { id: "MAVI", qty: 10 }, 0); expect(r.ok).toBe(true); expect(r.s.money).toBeLessThan(1e7);
    const [, lux] = (COMMANDS as any).luxBuy; const poor = E.newGame("P", 1); expect(lux(poor, { id: "villa" }, 0).ok).toBe(false);   // para yoksa sunucu reddeder
  });
});

describe("Aşama 6 tamamlama: eğitim komutu sunucu beyaz listesinde", () => {
  it("trainWorker kayıtlı ve yetersiz nakitte reddeder", () => {
    expect((COMMANDS as any).trainWorker).toBeTruthy(); const [, ex] = (COMMANDS as any).trainWorker; const s = E.newGame("T", 1); const r = ex(s, { uid: "yok", workerId: "w" }, 0); expect(r.ok).toBe(false);
  });
});
