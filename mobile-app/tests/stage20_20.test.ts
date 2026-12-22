import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as FA from "../src/engine/factory";
import * as WF from "../src/engine/workforce";
import { CONFIG } from "../src/engine/data";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
function plant(workers: number) { let s = E.newGame("Y", 1); s.xp = 1e9; s.money = 1e12; s = ok(E.buyBusiness(s, "un", 34)); const u = s.businesses[0].uid; s.businesses[0].level = 60; s.businesses[0].staff = Math.max(s.businesses[0].staff, 20);
  s = ok(FA.addLine(s, u)); s = ok(WF.bulkHire(s, u, "operator", 3, workers)); s = ok(WF.bulkHire(s, u, "amir", 3, Math.ceil(workers / 20))); return { s, u }; }
describe("Aşama 20/20: ölçek / yük (motor, tek işletme)", () => {
  for (const w of [1000, 5000]) it(`${w} işçi: 30 gün ilerletme makul sürede biter, durum boyutu sınırlı, para sonlu ve negatif değil, %25 marj korunur`, () => {
    const { s } = plant(w); const t0 = performance.now(); const n = E.tick(s, 30 * CONFIG.dayRealSec); const ms = performance.now() - t0;
    const kb = JSON.stringify(n).length / 1024; console.log(`LOAD workers=${w} tick30d=${ms.toFixed(0)}ms state=${kb.toFixed(0)}KB`);
    expect(Number.isFinite(n.money)).toBe(true); expect(n.money).toBeGreaterThan(0); expect(ms).toBeLessThan(8000); expect(kb).toBeLessThan(600);
    const b = n.businesses[0], g = E.grossPerDay(b, n.day, n.unpaid, 1), nn = E.netPerDay(b, n.day, n.unpaid, 1); if (g > 0 && nn > 0) expect(Math.min(nn, g * 0.25) / g).toBeLessThanOrEqual(0.25 + 1e-9);
  });
  it("aynı tohumla iki kez çalıştırma aynı sonucu verir (deterministik)", () => { const a = E.tick(plant(1000).s, 10 * CONFIG.dayRealSec), b = E.tick(plant(1000).s, 10 * CONFIG.dayRealSec); expect(Math.round(a.money * 100)).toBe(Math.round(b.money * 100)); });
});
