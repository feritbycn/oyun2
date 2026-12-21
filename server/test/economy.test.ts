import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import type { FastifyInstance } from "fastify";
function pgliteDb(): Db { const p = new PGlite(); const mk = (c: any): Db => ({ query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }), exec: async (s) => { await c.exec(s); }, tx: (fn) => p.transaction((tx) => fn(mk(tx))), close: async () => { await p.close(); } }); return mk(p); }
let app: FastifyInstance, db: Db;
beforeAll(async () => { db = pgliteDb(); await migrate(db); app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000 }); });
afterAll(async () => { await app.close(); await db.close(); });
const H = (t: string) => ({ authorization: `Bearer ${t}` });
const admin = async () => ({ authorization: "Bearer " + (await app.inject({ method: "POST", url: "/admin/login", payload: { password: "pw" } })).json().token });

describe("Ekonomi Denge Merkezi", () => {
  it("yönetici olmayan değiştiremez; herkes okuyabilir", async () => {
    expect((await app.inject({ method: "PUT", url: "/admin/economy", payload: { revMult: 1.1 } })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/v1/config/economy" })).statusCode).toBe(200);
  });
  it("geçerli ayar kaydedilir, sürüm artar, denetim kaydı yazılır; sınır dışı/bilinmeyen alan reddedilir", async () => {
    const a = await admin();
    expect((await app.inject({ method: "PUT", url: "/admin/economy", headers: a, payload: { revMult: 1.2, sectorMult: { cay: 0.9 } } })).statusCode).toBe(200);
    const c = (await app.inject({ method: "GET", url: "/v1/config/economy" })).json(); expect(c.revMult).toBe(1.2); expect(c._v).toBe(1);
    expect((await app.inject({ method: "PUT", url: "/admin/economy", headers: a, payload: { revMult: 50 } })).statusCode).toBe(400);
    expect((await app.inject({ method: "PUT", url: "/admin/economy", headers: a, payload: { hack: 1 } })).statusCode).toBe(400);
    expect((await app.inject({ method: "PUT", url: "/admin/economy", headers: a, payload: { bonusCap: 0.1 } })).statusCode).toBe(400);
    const n = (await db.query("select count(*)::int as n from admin_audit where action='economy_config'")).rows[0] as any; expect(n.n).toBe(1);
    expect((await app.inject({ method: "GET", url: "/v1/config/economy" })).json().revMult).toBe(1.2);
  });
  it("varsayılana dön: ayar temizlenir", async () => {
    const a = await admin(); await app.inject({ method: "POST", url: "/admin/economy/defaults", headers: a });
    const c = (await app.inject({ method: "GET", url: "/v1/config/economy" })).json(); expect(c.revMult).toBeUndefined();
  });
  it("test hesabı: sıralamada görünmez; yalnız test hesabının ekonomisi sıfırlanabilir; oyuncu bayrağı onaylayınca temizlenir", async () => {
    const a = await admin();
    const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: "dev-econ-test-01" } })).json(); const id = (app.jwt.decode(g.token) as any).sub;
    expect((await app.inject({ method: "POST", url: `/admin/users/${id}/economy-reset`, headers: a })).statusCode).toBe(409);
    await app.inject({ method: "PUT", url: `/admin/users/${id}/test`, headers: a, payload: { value: true } });
    expect((await app.inject({ method: "POST", url: `/admin/users/${id}/economy-reset`, headers: a })).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/v1/me/econ-reset", headers: H(g.token) })).json().pending).toBe(true);
    await app.inject({ method: "POST", url: "/v1/me/econ-reset/ack", headers: H(g.token) });
    expect((await app.inject({ method: "GET", url: "/v1/me/econ-reset", headers: H(g.token) })).json().pending).toBe(false);
    const lb = (await app.inject({ method: "GET", url: "/v1/leaderboard/global", headers: H(g.token) })).json(); expect(JSON.stringify(lb)).not.toContain(id);
  });
});

describe("altyapı (Aşama 1)", () => {
  it("her yanıtta x-request-id döner; istemci kimliği temizlenip korunur", async () => {
    const a = await app.inject({ method: "GET", url: "/health" }); expect(a.headers["x-request-id"]).toBeTruthy();
    const b = await app.inject({ method: "GET", url: "/health", headers: { "x-request-id": "abc-123<script>" } }); expect(b.headers["x-request-id"]).toBe("abc-123script");
  });
  it("/v1/version API sürümünü bildirir", async () => { const r = (await app.inject({ method: "GET", url: "/v1/version" })).json(); expect(r.api).toBe(1); });
});
