import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import type { FastifyInstance } from "fastify";
import * as E from "../../mobile-app/src/engine/economy";

function pgliteDb(): Db { const p = new PGlite(); const mk = (c: any): Db => ({ query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }), exec: async (s) => { await c.exec(s); }, tx: (fn) => p.transaction((tx) => fn(mk(tx))), close: async () => { await p.close(); } }); return mk(p); }
let app: FastifyInstance, db: Db, clock = Date.UTC(2026, 11, 21, 12, 0, 0);
beforeAll(async () => { db = pgliteDb(); await migrate(db); app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000, rateScale: 1000, now: () => new Date(clock) }); });
afterAll(async () => { await app.close(); await db.close(); });
const H = (t: string) => ({ authorization: `Bearer ${t}` });
let n = 0;
async function user() { const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: `dev-game-test-${++n}-xxxxxxxx` } })).json(); return { token: g.token as string, id: (app.jwt.decode(g.token) as any).sub as string }; }
const imp = (token: string, save: any) => app.inject({ method: "POST", url: "/v1/game/import", headers: H(token), payload: { save } });
const cmd = (token: string, key: string, type: string, args: any = {}) => app.inject({ method: "POST", url: "/v1/game/cmd", headers: H(token), payload: { key, type, args } });
const st = async (token: string) => (await app.inject({ method: "GET", url: "/v1/game/state", headers: H(token) })).json();
const fresh = (cash = 1e6) => { const s = E.newGame("T", clock); s.money = cash; s.xp = 1e6; return s; };

import * as ES from "../../mobile-app/src/engine/estate";

const withAssets = (cash: number) => { let s: any = fresh(1e12); const ok = (r: any) => { expect(r.ok, r.error).toBe(true); return r.s; }; s = ok(ES.buyHome(s, "H04", 34, "std", false)); s = ok(ES.buyCars(s, "arvena", 3, 1)); s.money = cash; const e = s.est; for (const x of [...e.homes, ...e.cars]) x.yp = s.day - 350; e.day = Math.floor(s.day) - 1; return s; };
describe("G5: yıllık giderler sunucu otoritesi", () => {
  it("yıl dönümünde yıllık gider tek kez tahsil edilir (tekrar okuma çift tahsilat yapmaz); ödeme geçmişi kalıcı", async () => {
    const u = await user(); await imp(u.token, withAssets(5e8)); const s0 = await st(u.token);
    clock += 8 * 3600_000; const s1 = await st(u.token); const rows = s1.state.est.log.filter((r: any) => r.per === "yıllık"); expect(rows.length).toBe(5); expect(rows.every((r: any) => r.st === "ödendi")).toBe(true);
    const p1 = s1.state.est.paid; const s2 = await st(u.token); expect(s2.state.est.paid).toBe(p1); expect(s2.state.est.log.filter((r: any) => r.per === "yıllık").length).toBe(5); expect(s0.state.est.arrears).toBe(0);
  });
  it("yetersiz bakiye: gider borca yazılır, kilitli kredi parası kullanılmaz, borçluyken alım reddedilir, serbest nakitle ödenir", async () => {
    const u = await user(); const sv = withAssets(5000); sv.pf = 5000; await imp(u.token, sv);
    clock += 8 * 3600_000; const s1 = await st(u.token); expect(s1.state.est.arrears).toBeGreaterThan(0); expect(s1.state.est.owed.length).toBeGreaterThan(0); expect(s1.state.money).toBeGreaterThanOrEqual(5000);
    expect((await cmd(u.token, "g5-buy-0001", "buyCar", { fam: "arvena", tier: 1 })).statusCode).toBe(422);
    expect((await cmd(u.token, "g5-pay-0001", "payEstateArrears")).statusCode).toBe(422);            // serbest nakit yok (pf kilitli)
  });
  it("Aşama 9: 8 sa gelir sınırı aşılsa da zorunlu gider takvimi geçen süre boyunca (en çok 30 gerçek gün) işlenir; tekrar okuma çift tahsilat yapmaz", async () => {
    const u = await user(); await imp(u.token, withAssets(5e8)); const d0 = (await st(u.token)).state.day;
    clock += 12 * 86400_000; const s1 = await st(u.token); const d1 = s1.state.day - d0;
    expect(d1).toBeGreaterThan(8 * 3600 / 1800 + 100); expect(d1).toBeLessThanOrEqual(8 * 3600 / 1800 + 12 * 86400 / 1800 + 1);
    expect(s1.state.est.log.filter((r: any) => r.per === "aylık").length).toBeGreaterThan(0); const p1 = s1.state.est.paid; const s2 = await st(u.token); expect(s2.state.est.paid).toBe(p1);
  });
});
