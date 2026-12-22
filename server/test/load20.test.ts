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
import * as ES from "../../mobile-app/src/engine/estate";
const fresh = (cash = 1e6) => { let s = E.newGame("T", clock); s.money = 1e9; s.xp = 1e9; const r: any = ES.buyHome(s, "H08", 34, "std", false); if (r.ok) s = r.s; s.money = cash; return s; };


describe("Aşama 20: eşzamanlılık ve yük", () => {
  it("40 paralel komut: aynı anahtar tek etki; farklı anahtarlar sıralı işlenir, kayıp güncelleme/çift ödeme yok; sürüm tutarlı", async () => {
    const u = await user(); await imp(u.token, fresh(1e7)); const m0 = (await st(u.token)).money;
    const same = await Promise.all(Array.from({ length: 20 }, () => cmd(u.token, "race-same-0001", "buyCar", { fam: "arvena", tier: 1 }))); expect(same.every((r) => r.statusCode === 200)).toBe(true);
    let s = (await st(u.token)).state; expect(s.est.cars.length).toBe(1);
    const diff = await Promise.all(Array.from({ length: 20 }, (_, i) => cmd(u.token, `race-diff-${String(i).padStart(4, "0")}`, "buyCar", { fam: "arvena", tier: 1 }))); const okN = diff.filter((r) => r.statusCode === 200).length;
    s = (await st(u.token)).state; expect(s.est.cars.length).toBe(1 + okN); expect(okN).toBeGreaterThan(0);
    const spent = m0 - (await st(u.token)).money; expect(spent).toBeGreaterThan(0); const led = Number((await db.query<any>("select count(*) n from game_ledger where user_id=$1 and cmd='buyCar'", [u.id])).rows[0].n); expect(led).toBe(1 + okN);        // her başarılı alım tek defter satırı
  });
  it("100 eşzamanlı salt-okuma ve 50 oyuncu paralel komut: hata yok, süre makul", async () => {
    const us = await Promise.all(Array.from({ length: 50 }, async () => { const u = await user(); await imp(u.token, fresh(1e6)); return u; })); const t0 = Date.now();
    const rs = await Promise.all(us.map((u, i) => cmd(u.token, `par-${String(i).padStart(6, "0")}`, "buyCar", { fam: "arvena", tier: 1 }))); expect(rs.every((r) => r.statusCode === 200)).toBe(true);
    const gs = await Promise.all(Array.from({ length: 100 }, (_, i) => app.inject({ method: "GET", url: "/v1/game/state", headers: H(us[i % 50].token) }))); expect(gs.every((r) => r.statusCode === 200)).toBe(true);
    console.log(`LOAD 50 paralel komut + 100 okuma: ${Date.now() - t0} ms (PGlite, tek süreç)`); expect(Date.now() - t0).toBeLessThan(60_000);
  });
});
