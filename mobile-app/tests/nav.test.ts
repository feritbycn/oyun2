import { describe, expect, it } from "vitest";
import { GROUPS, groupOf, TUTORIAL, type Tab } from "../src/ui/nav";
import * as E from "../src/engine/economy";
import { CONFIG } from "../src/engine/data";
const ALL: Tab[] = ["tasks", "home", "biz", "map", "staff", "rank", "clan", "social", "profile"];
describe("Aşama 4: kompakt gezinme", () => {
  it("tam 5 alt sekme var ve her ekran bir gruba bağlı (kaybolan ekran yok)", () => {
    expect(GROUPS).toHaveLength(5);
    for (const t of ALL) expect(groupOf(t)).toBeTruthy();
    expect(new Set(GROUPS.flatMap((g) => g.tabs)).size).toBe(ALL.length);
    for (const g of GROUPS) expect(g.names).toHaveLength(g.tabs.length);
  });
  it("rehber adımları geçerli sekmeye işaret eder ve kısa metinlidir", () => {
    expect(TUTORIAL.length).toBeGreaterThanOrEqual(5);
    for (const s of TUTORIAL) { if (s.tab) expect(ALL).toContain(s.tab); expect(s.d.length).toBeLessThan(200); }
  });
  it("performans: 200 işletmeli oyunda 1 günlük ilerletme 100 ms altında", () => {
    let s = E.newGame("P", 1); s.xp = 1e9; s.money = 1e12;
    const proto = (E.buyBusiness(s, "cay", 1) as any).s; s = proto; const b0 = s.businesses[0];
    for (let i = 1; i < 200; i++) s.businesses.push({ ...b0, uid: "b" + i });
    const t0 = performance.now(); E.tick(s, CONFIG.dayRealSec); expect(performance.now() - t0).toBeLessThan(100);
  });
});
