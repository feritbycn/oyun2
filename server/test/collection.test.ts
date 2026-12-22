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


describe("G2: toplu araç alımı sunucu otoritesi", () => {
  it("10 adet aynı model: tek tahsilat, 10 benzersiz araç, çift tıklama (aynı anahtar) tekrar almaz; adet sınırı ve garaj kontrolü sunucuda", async () => {
    const u = await user(); const st0 = fresh(9e9); (st0 as any).est = { homes: [], cars: [], seq: 0, arrears: 0, paid: 0, gar: { lvl: 6, packs: 0 } }; await imp(u.token, st0); const m0 = (await st(u.token)).money;
    const a = await Promise.all([cmd(u.token, "bulk-buy-0001", "buyCars", { fam: "arvena", tier: 1, qty: 10 }), cmd(u.token, "bulk-buy-0001", "buyCars", { fam: "arvena", tier: 1, qty: 10 })]); expect(a.every((r) => r.statusCode === 200)).toBe(true);
    const s1 = await st(u.token); const cars = s1.state.est.cars; expect(cars.length).toBe(10); expect(new Set(cars.map((c: any) => c.id)).size).toBe(10); expect(m0 - s1.money).toBeGreaterThan(0);
    expect((await cmd(u.token, "bulk-buy-0002", "buyCars", { fam: "arvena", tier: 1, qty: 101 })).statusCode).toBe(400);
    expect((await cmd(u.token, "bulk-buy-0003", "buyCars", { fam: "arvena", tier: 1, qty: 95 })).statusCode).toBe(422);          // 90 yer kaldı
    expect((await cmd(u.token, "bulk-fav-0001", "setFavCar", { id: cars[3].id })).statusCode).toBe(200); expect((await st(u.token)).state.est.favCar).toBe(cars[3].id);
    expect((await cmd(u.token, "bulk-fav-0002", "setFavCar", { id: 987654 })).statusCode).toBe(422);
  });
});
