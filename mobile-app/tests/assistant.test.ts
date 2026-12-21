import { describe, it, expect } from "vitest";
import * as E from "../src/engine/economy";
import { advise } from "../src/engine/assistant";

describe("Aşama 15: Patron Asistanı (kural tabanlı, açıklamalı)", () => {
  it("yeni oyuncuya ilk işletmeyi önerir; her önerinin nedeni vardır", () => {
    const s = E.newGame("A", 1); const a = advise(s);
    expect(a[0].id).toBe("ilk"); expect(a.every((x) => x.why.length > 20 && x.title.length > 3)).toBe(true);
  });
  it("ödenmemiş maaşı uyarı olarak en öne alır", () => {
    const s = E.newGame("B", 1); s.unpaid = 5000; const a = advise(s);
    expect(a[0].id).toBe("maas"); expect(a[0].level).toBe("uyarı");
  });
  it("en fazla 4 öneri; durumu DEĞİŞTİRMEZ", () => {
    const s = E.newGame("C", 1); s.unpaid = 100; s.money = 9e6; const snap = JSON.stringify(s);
    expect(advise(s).length).toBeLessThanOrEqual(4); expect(JSON.stringify(s)).toBe(snap);
  });
  it("tamamlanıp alınmamış görev ödülünü hatırlatır", () => {
    const s = E.newGame("D", 1); s.tasks[0].done = true; s.tasks[0].claimed = false;
    expect(advise(s).some((x) => x.id === "gorev")).toBe(true);
  });
});
