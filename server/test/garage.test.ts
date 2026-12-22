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


describe("G1: garaj sunucu otoritesi", () => {
  it("garaj genişletme sunucuda tahsil edilir; aynı anahtar çift tahsilat yapmaz; süre sunucu saatiyle dolar; kapasite oyuncuya yansır", async () => {
    const u = await user(); await imp(u.token, fresh(5e6)); const m0 = (await st(u.token)).money;
    const a = await Promise.all([cmd(u.token, "gar-up-00001", "upgradeGarage"), cmd(u.token, "gar-up-00001", "upgradeGarage"), cmd(u.token, "gar-up-00001", "upgradeGarage")]); expect(a.every((r) => r.statusCode === 200)).toBe(true);
    const s1 = await st(u.token); expect(m0 - s1.money).toBeCloseTo(250_000, 0); expect(s1.state.est.gar.up.lvl).toBe(2);
    expect((await cmd(u.token, "gar-up-00002", "upgradeGarage")).statusCode).toBe(422);                    // sürerken ikinci yükseltme yok
    clock += 3 * 1_800_000 + 5000; const s2 = await st(u.token); expect(s2.state.est.gar.lvl).toBe(2); expect(s2.state.est.gar.up).toBeUndefined();
  });
  it("istemci sahte kapasite gönderemez: argümansız komut; garaj dolu araç alımı reddedilir; genişletmeden sonra alınır", async () => {
    const u = await user(); await imp(u.token, fresh(5e7)); expect((await cmd(u.token, "gar-buy-0001", "buyCar", { fam: "arvena", tier: 1 })).statusCode).toBe(200);
    expect((await cmd(u.token, "gar-buy-0002", "buyCar", { fam: "arvena", tier: 1 })).statusCode).toBe(422);
    await cmd(u.token, "gar-up-10001", "upgradeGarage"); clock += 3 * 1_800_000 + 5000; expect((await cmd(u.token, "gar-buy-0003", "buyCar", { fam: "arvena", tier: 1 })).statusCode).toBe(200);
  });
});
