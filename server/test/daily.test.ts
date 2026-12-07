import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import type { FastifyInstance } from "fastify";

function pgliteDb(): Db {
  const p = new PGlite();
  const mk = (c: any): Db => ({
    query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }),
    exec: async (s) => { await c.exec(s); },
    tx: (fn) => p.transaction((tx) => fn(mk(tx))),
    close: async () => { await p.close(); },
  });
  return mk(p);
}
let clock = new Date("2026-03-10T10:00:00Z");
let app: FastifyInstance, db: Db;
beforeAll(async () => { db = pgliteDb(); await migrate(db); app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000, now: () => clock }); });
afterAll(async () => { await app.close(); await db.close(); });
const H = (t: string) => ({ authorization: `Bearer ${t}` });

describe("günlük giriş ödülü (sunucu saati)", () => {
  it("günde bir kez, seri ilerler; ertesi İstanbul gününde yeniden; atlanırsa seri sıfırlanır", async () => {
    const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: "dev-daily-0001" } })).json(); const t = g.token;
    const info = (await app.inject({ method: "GET", url: "/v1/daily", headers: H(t) })).json();
    expect(info.claimed).toBe(false); expect(info.day_index).toBe(0);
    const c1 = await app.inject({ method: "POST", url: "/v1/daily/claim", headers: H(t) }); expect(c1.statusCode).toBe(200); expect(c1.json().streak).toBe(1);
    expect((await app.inject({ method: "POST", url: "/v1/daily/claim", headers: H(t) })).statusCode).toBe(409);       // aynı gün tekrar yok
    clock = new Date("2026-03-10T20:30:00Z");                                                                         // İstanbul'da hâlâ aynı gün değil mi? 23:30 → aynı gün
    expect((await app.inject({ method: "POST", url: "/v1/daily/claim", headers: H(t) })).statusCode).toBe(409);
    clock = new Date("2026-03-10T21:05:00Z");                                                                         // İstanbul 00:05 → yeni gün
    const c2 = await app.inject({ method: "POST", url: "/v1/daily/claim", headers: H(t) }); expect(c2.json().streak).toBe(2);
    clock = new Date("2026-03-13T09:00:00Z");                                                                         // 2 gün atlandı
    const c3 = await app.inject({ method: "POST", url: "/v1/daily/claim", headers: H(t) }); expect(c3.json().streak).toBe(1);
  });
  it("eşzamanlı çift istek yalnızca bir ödül verir", async () => {
    const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: "dev-daily-0002" } })).json();
    clock = new Date("2026-04-01T10:00:00Z");
    const rs = await Promise.all([1, 2, 3].map(() => app.inject({ method: "POST", url: "/v1/daily/claim", headers: H(g.token) })));
    expect(rs.filter((r) => r.statusCode === 200).length).toBe(1);
  });
  it("giriş gerektirir", async () => { expect((await app.inject({ method: "GET", url: "/v1/daily" })).statusCode).toBe(401); });
});
