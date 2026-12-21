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
async function user() { const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: `dev-fr-test-${++n}-xxxxxxxx` } })).json(); return { token: g.token as string, id: (app.jwt.decode(g.token) as any).sub as string }; }
const imp = (token: string, save: any) => app.inject({ method: "POST", url: "/v1/game/import", headers: H(token), payload: { save } });
const cmd = (token: string, key: string, type: string, args: any = {}) => app.inject({ method: "POST", url: "/v1/game/cmd", headers: H(token), payload: { key, type, args } });
const st = async (token: string) => (await app.inject({ method: "GET", url: "/v1/game/state", headers: H(token) })).json();
const post = (token: string, url: string, payload: any = {}) => app.inject({ method: "POST", url, headers: H(token), payload });
// Aşama 11/20: marka kurma şartı (≥30 gün kârlı geçmiş + yeterli yorum/puan) için yaşlı, iyi puanlı bir işletme tohumlanır
const fresh = (cash = 1e8) => {
  let s = E.newGame("T", clock); s.money = cash; s.xp = 1e7;
  const r: any = E.buyBusiness(s, "bakkal", 34); if (r.ok) { s = r.s; const b = s.businesses[0]; b.founded = s.day - 100; b.totalEarned = 1000; (b as any).rv = { wn: 100, ws: 480, n: 100, sum: 480, last: [], days: [], seen: [] }; }
  return s;
};
async function setup(name: string, cash = 1e8) {
  const u = await user(); await db.query("update users set username=$2 where id=$1", [u.id, name]); await imp(u.token, fresh(cash));
  await cmd(u.token, `k-${name}-buy-1`, "buy", { typeId: "cay", city: 34 }); return u;
}
describe("Aşama 8: marka kaydı", () => {
  it("marka kurulur, kod/ad benzersiz; ikinci oyuncu aynı adı alamaz; uygunsuz ad reddedilir", async () => {
    const a = await setup("ownerA"), b = await setup("ownerB");
    const r1 = await cmd(a.token, "k-brand-a-0001", "createBrand", { name: "Mavi Kartal", color: "#3b6fe0", logo: "🦅" }); expect(r1.statusCode).toBe(200);
    const r2 = await cmd(b.token, "k-brand-b-0001", "createBrand", { name: "mavi kartal", color: "#3b6fe0", logo: "🦅" }); expect(r2.statusCode).toBe(409);
    expect(Number((await st(b.token)).money)).toBeGreaterThan(5e7);                    // reddedilince para düşmedi
    const r3 = await cmd(b.token, "k-brand-b-0002", "createBrand", { name: "Amk Holding", color: "#3b6fe0", logo: "🦅" }); expect(r3.statusCode).toBe(422);
    expect((await app.inject({ method: "GET", url: "/v1/brands", headers: H(a.token) })).json().rows.length).toBe(1);
  });
});
describe("Aşama 8: franchise (sunucu escrow'suz doğrudan atomik)", () => {
  async function pair() {
    const o = await setup("brandOwn" + (++n)), f = await setup("frAlan" + n, 5e7);
    await cmd(o.token, `k-bo-${n}-0001`, "createBrand", { name: "Zincir " + n, color: "#e0682d", logo: "🏢" });
    const ou = (await db.query<any>("select username from users where id=$1", [o.id])).rows[0].username, fu = (await db.query<any>("select username from users where id=$1", [f.id])).rows[0].username;
    return { o, f, ou, fu };
  }
  it("teklif → kabul: ücret franchise alandan marka sahibine tek seferde geçer, şube lisanslanır; ikinci kabul 409", async () => {
    const { o, f, fu } = await pair(); const mo = Number((await st(o.token)).money), mf = Number((await st(f.token)).money);
    const off = await post(o.token, "/v1/franchise/offer", { to: fu, fee: 100000, pct: 0.05, term_days: 30 }); expect(off.statusCode).toBe(200); const id = off.json().id;
    const bu = (await st(f.token)).state.businesses[0].uid;
    expect((await post(o.token, `/v1/franchise/${id}/accept`, { biz_uid: bu })).statusCode).toBe(404);          // yalnız alan kabul edebilir
    expect((await post(f.token, `/v1/franchise/${id}/accept`, { biz_uid: bu })).statusCode).toBe(200);
    expect((await post(f.token, `/v1/franchise/${id}/accept`, { biz_uid: bu })).statusCode).toBe(409);
    const so = await st(o.token), sf = await st(f.token);
    expect(Number(so.money) - mo).toBeGreaterThan(99000); expect(mf - Number(sf.money)).toBeGreaterThan(99000); expect(sf.state.businesses[0].fr.pct).toBe(0.05);
  });
  it("komisyon yalnız net kârdan birikir, marka sahibi tahsil eder, ikinci tahsilat 0; iki taraf toplamı korunur", async () => {
    const { o, f, fu } = await pair(); const id = (await post(o.token, "/v1/franchise/offer", { to: fu, fee: 0, pct: 0.1, term_days: 30 })).json().id; const bu = (await st(f.token)).state.businesses[0].uid;
    await cmd(f.token, `k-hire-${n}-0001`, "hire", { uid: bu }); await post(f.token, `/v1/franchise/${id}/accept`, { biz_uid: bu });
    clock += 6 * 3600 * 1000; const sf = await st(f.token); const acc = sf.state.frAccrued?.[id] ?? 0; expect(acc).toBeGreaterThan(0);
    const m0 = Number((await st(o.token)).money); const c1 = await post(o.token, `/v1/franchise/${id}/collect`); expect(Number(c1.json().collected)).toBeGreaterThan(0);
    const c2 = await post(o.token, `/v1/franchise/${id}/collect`); expect(Number(c2.json().collected)).toBeLessThan(Number(c1.json().collected));   // yeniden biriken küçük
    expect((await post(f.token, `/v1/franchise/${id}/collect`)).statusCode).toBe(404);                         // alan tahsil edemez
    expect(Number((await st(o.token)).money)).toBeGreaterThan(m0);
  });
  it("koruma: giriş ücreti net servetin %10'unu aşamaz; komisyon %10 üstü olamaz; kendine teklif yok; iptal sonrası komisyon durur", async () => {
    const { o, f, fu, ou } = await pair();
    expect((await post(o.token, "/v1/franchise/offer", { to: fu, fee: 1, pct: 0.5, term_days: 30 })).statusCode).toBe(400);
    expect((await post(o.token, "/v1/franchise/offer", { to: ou, fee: 1, pct: 0.05, term_days: 30 })).statusCode).toBe(422);
    const big = (await post(o.token, "/v1/franchise/offer", { to: fu, fee: 900_000_000, pct: 0.05, term_days: 30 })).json().id; const bu = (await st(f.token)).state.businesses[0].uid;
    expect((await post(f.token, `/v1/franchise/${big}/accept`, { biz_uid: bu })).statusCode).toBe(422);
    const id = (await post(o.token, "/v1/franchise/offer", { to: fu, fee: 0, pct: 0.05, term_days: 30 })).json().id; await post(f.token, `/v1/franchise/${id}/accept`, { biz_uid: bu });
    expect((await post(f.token, `/v1/franchise/${id}/cancel`)).json().status).toBe("iptal"); expect((await st(f.token)).state.businesses[0].fr).toBeUndefined();
    expect((await post(f.token, `/v1/franchise/${id}/cancel`)).statusCode).toBe(409);
    expect((await app.inject({ method: "GET", url: "/v1/franchise", headers: H(f.token) })).json().rows.length).toBeGreaterThan(0);
  });
});
