import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import type { FastifyInstance } from "fastify";
import * as E from "../../mobile-app/src/engine/economy";
import * as PR from "../../mobile-app/src/engine/production";

function pgliteDb(): Db { const p = new PGlite(); const mk = (c: any): Db => ({ query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }), exec: async (s) => { await c.exec(s); }, tx: async (fn) => c.transaction(async (t: any) => fn(mk(t))), close: async () => { await p.close(); } } as Db); return mk(p); }
let app: FastifyInstance, db: Db, clock = Date.UTC(2026, 11, 21, 10, 0, 0);
beforeAll(async () => { db = pgliteDb(); await migrate(db); app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000, rateScale: 1000, now: () => new Date(clock) }); });
afterAll(async () => { await app.close(); await db.close(); });
const H = (t: string) => ({ authorization: `Bearer ${t}` }); let n = 0, k = 0; const key = () => `pc-key-${++k}-xxxxxxxx`;
async function player(name: string, stock = 0) {
  const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: `dev-pc-test-${++n}-xxxxxxxx` } })).json(); const id = (JSON.parse(Buffer.from(g.token.split(".")[1], "base64url").toString()) as any).sub;
  await db.query("update users set username=$2 where id=$1", [id, name]); let s = E.newGame("S", 1); s.money = 1e6; s.xp = 1e9; s = (E.buyBusiness(s, "cay", 34) as any).s; const uid = s.businesses[0].uid; if (stock) PR.addLot(s.businesses[0], "flour", stock, 8, s.day); s.lastReal = clock;
  await db.query("insert into game_state(user_id, state, version) values ($1,$2,1)", [id, JSON.stringify(s)]); return { token: g.token as string, id, uid };
}
const st = async (id: string) => (await db.query<any>("select state from game_state where user_id=$1", [id])).rows[0].state;
const post = (t: string, url: string, payload: any = {}) => app.inject({ method: "POST", url, headers: H(t), payload });
const stockOf = (s: any, pid: string) => (s.businesses[0].inv?.[pid] ?? []).reduce((a: number, l: any) => a + l.n, 0);
const price = () => PR.spot("flour", 0);

describe("Aşama 7 eksiği: oyuncu–oyuncu tedarik sözleşmesi", () => {
  it("peşin emanet → teminat → parça parça teslim → ödeme (komisyon sink) → tamam, teminat iade", async () => {
    const B = await player("alici"), S = await player("satici", 500); const up = Math.round(price() * 100) / 100;
    expect((await post(B.token, "/v1/pcontract/offer", { key: key(), to: "alici", pid: "flour", qty: 10, unit_price: up, hours: 24, buyer_biz: B.uid })).statusCode).toBe(422);       // kendine
    expect((await post(B.token, "/v1/pcontract/offer", { key: key(), to: "satici", pid: "flour", qty: 10, unit_price: up * 5, hours: 24, buyer_biz: B.uid })).statusCode).toBe(422);       // bant dışı
    const b0 = (await st(B.id)).money, key1 = key(); const o = (await post(B.token, "/v1/pcontract/offer", { key: key1, to: "satici", pid: "flour", qty: 10, unit_price: up, hours: 24, buyer_biz: B.uid })).json(); expect(o.id).toBeTruthy();
    expect(b0 - (await st(B.id)).money).toBeCloseTo(10 * up, 0);       // emanet düştü
    expect((await post(B.token, "/v1/pcontract/offer", { key: key1, to: "satici", pid: "flour", qty: 10, unit_price: up, hours: 24, buyer_biz: B.uid })).json().id).toBe(o.id);       // idempotent: ikinci emanet yok
    expect((await post(B.token, `/v1/pcontract/${o.id}/accept`)).statusCode).toBe(409);       // alıcı kabul edemez
    const s0 = (await st(S.id)).money; expect((await post(S.token, `/v1/pcontract/${o.id}/accept`)).statusCode).toBe(200); expect(s0 - (await st(S.id)).money).toBeCloseTo(10 * up * 0.1, 0);
    expect((await post(S.token, `/v1/pcontract/${o.id}/deliver`, { key: key(), qty: 11, biz_uid: S.uid })).statusCode).toBe(422);
    expect((await post(B.token, `/v1/pcontract/${o.id}/deliver`, { key: key(), qty: 4, biz_uid: B.uid })).statusCode).toBe(409);       // alıcı teslim edemez
    const d1 = (await post(S.token, `/v1/pcontract/${o.id}/deliver`, { key: key(), qty: 4, biz_uid: S.uid })).json(); expect(d1).toMatchObject({ delivered: 4, done: false }); expect(stockOf(await st(B.id), "flour")).toBe(4);
    const d2 = (await post(S.token, `/v1/pcontract/${o.id}/deliver`, { key: key(), qty: 6, biz_uid: S.uid })).json(); expect(d2.done).toBe(true); expect(stockOf(await st(B.id), "flour")).toBe(10); expect(stockOf(await st(S.id), "flour")).toBe(490);
    const gain = (await st(S.id)).money - s0; expect(gain).toBeGreaterThan(0); expect(gain).toBeLessThan(10 * up);       // komisyon düştü, teminat geri geldi
    expect(Number((await db.query<any>("select escrow::float e from p_contracts where id=$1", [o.id])).rows[0].e)).toBeCloseTo(0, 5);
    expect((await post(S.token, `/v1/pcontract/${o.id}/deliver`, { key: key(), qty: 1, biz_uid: S.uid })).statusCode).toBe(409);       // tamamlanmış
  });
  it("süre dolunca eksik teslim: alıcı emanetini + teminatın eksik oranını alır; reddedilen/iptal teklif emaneti iade eder", async () => {
    const B = await player("alici2"), S = await player("satici2", 100); const up = Math.round(price() * 100) / 100, bm = (await st(B.id)).money;
    const o = (await post(B.token, "/v1/pcontract/offer", { key: key(), to: "satici2", pid: "flour", qty: 10, unit_price: up, hours: 6, buyer_biz: B.uid })).json(); await post(S.token, `/v1/pcontract/${o.id}/accept`);
    await post(S.token, `/v1/pcontract/${o.id}/deliver`, { key: key(), qty: 4, biz_uid: S.uid }); const sm = (await st(S.id)).money;
    clock += 7 * 3600_000; const list = (await app.inject({ method: "GET", url: "/v1/pcontract", headers: H(B.token) })).json(); expect(list.rows.find((r: any) => r.id === o.id).status).toBe("temerrut");
    const after = (await st(B.id)).money; expect(after).toBeGreaterThan(bm - 4 * up - 1);       // 6 birim emaneti + teminat payı geri; 4 birim bedeli ödenmişti
    expect((await st(S.id)).money - sm).toBeGreaterThan(0);       // teminatın teslim oranı kadar kısmı satıcıya döndü
    const o2 = (await post(B.token, "/v1/pcontract/offer", { key: key(), to: "satici2", pid: "flour", qty: 5, unit_price: up, hours: 24, buyer_biz: B.uid })).json(); const m1 = (await st(B.id)).money;
    expect((await post(S.token, `/v1/pcontract/${o2.id}/decline`)).statusCode).toBe(200); expect((await st(B.id)).money - m1).toBeCloseTo(5 * up, 0);       // reddedilince emanet iade
    expect((await post(S.token, `/v1/pcontract/${o2.id}/accept`)).statusCode).toBe(409);
  });
});
