import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import type { FastifyInstance } from "fastify";
import * as E from "../../mobile-app/src/engine/economy";

function pgliteDb(): Db { const p = new PGlite(); const mk = (c: any): Db => ({ query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }), exec: async (s) => { await c.exec(s); }, tx: async (fn) => c.transaction(async (t: any) => fn(mk(t))), close: async () => { await p.close(); } } as Db); return mk(p); }
let app: FastifyInstance, db: Db, clock = Date.UTC(2026, 11, 21, 10, 0, 0);
beforeAll(async () => { db = pgliteDb(); await migrate(db); app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000, rateScale: 1000, now: () => new Date(clock) }); });
afterAll(async () => { await app.close(); await db.close(); });
const H = (t: string) => ({ authorization: `Bearer ${t}` }); let n = 0;
async function player(name: string, biz = 0, level = 1e9) {
  const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: `dev-bs-test-${++n}-xxxxxxxx` } })).json(); const id = (JSON.parse(Buffer.from(g.token.split(".")[1], "base64url").toString()) as any).sub;
  await db.query("update users set username=$2 where id=$1", [id, name]); let s = E.newGame("S", 1); s.money = 1e6; s.xp = level; for (let i = 0; i < biz; i++) s = (E.buyBusiness(s, "cay", 34) as any).s; s.lastReal = clock;
  await db.query("insert into game_state(user_id, state, version) values ($1,$2,1)", [id, JSON.stringify(s)]); return { token: g.token as string, id, uid: s.businesses[0]?.uid as string };
}
const st = async (id: string) => (await db.query<any>("select state from game_state where user_id=$1", [id])).rows[0].state;
const post = (t: string, url: string, payload: any = {}) => app.inject({ method: "POST", url, headers: H(t), payload });
let k = 0; const key = () => `bs-key-${++k}-xxxxxxxx`;

describe("Aşama 9 eksiği: oyuncular arası işletme satışı", () => {
  it("ilan emanete alır, satış atomik: işletme alıcıya geçer, komisyon yok edilir; iptal/süre dolunca geri döner; sınırlar", async () => {
    const S = await player("satici", 2), B = await player("alici", 0); const val = E.businessValue((await st(S.id)).businesses[0]);
    expect((await post(S.token, "/v1/bizsale/list", { key: key(), biz_uid: S.uid, price: val * 5, hours: 24 })).statusCode).toBe(422);       // bant dışı
    expect((await post(S.token, "/v1/bizsale/list", { key: key(), biz_uid: "yok", price: val, hours: 24 })).statusCode).toBe(422);
    const k1 = key(); const l = (await post(S.token, "/v1/bizsale/list", { key: k1, biz_uid: S.uid, price: val, hours: 24 })).json(); expect(l.id).toBeTruthy();
    expect((await post(S.token, "/v1/bizsale/list", { key: k1, biz_uid: S.uid, price: val, hours: 24 })).json().id).toBe(l.id);       // idempotent
    expect((await st(S.id)).businesses.length).toBe(1);       // emanette: satıcının durumundan çıktı
    expect((await post(S.token, `/v1/bizsale/${l.id}/buy`, { key: key() })).statusCode).toBe(422);       // kendi ilanı
    const s0 = (await st(S.id)).money, b0 = (await st(B.id)).money; expect((await post(B.token, `/v1/bizsale/${l.id}/buy`, { key: key() })).statusCode).toBe(200);
    const bs = await st(B.id); expect(bs.businesses.length).toBe(1); expect(bs.businesses[0].type).toBe("cay"); expect(b0 - bs.money).toBeCloseTo(val, 0); expect((await st(S.id)).money - s0).toBeCloseTo(val * 0.95, 0);       // %5 komisyon yok edildi
    expect((await post(B.token, `/v1/bizsale/${l.id}/buy`, { key: key() })).statusCode).toBe(409);       // ikinci alıcı yok
    // iptal: işletme geri gelir
    const l2 = (await post(S.token, "/v1/bizsale/list", { key: key(), biz_uid: (await st(S.id)).businesses[0].uid, price: val, hours: 24 })).json(); expect((await st(S.id)).businesses.length).toBe(0);
    expect((await post(B.token, `/v1/bizsale/${l2.id}/cancel`)).statusCode).toBe(409); expect((await post(S.token, `/v1/bizsale/${l2.id}/cancel`)).statusCode).toBe(200); expect((await st(S.id)).businesses.length).toBe(1);
    // süre dolunca geri döner
    const l3 = (await post(S.token, "/v1/bizsale/list", { key: key(), biz_uid: (await st(S.id)).businesses[0].uid, price: val, hours: 1 })).json(); clock += 2 * 3600_000;
    expect((await app.inject({ method: "GET", url: "/v1/bizsale", headers: H(B.token) })).statusCode).toBe(200); expect((await st(S.id)).businesses.length).toBe(1); expect((await db.query<any>("select status from biz_sales where id=$1", [l3.id])).rows[0].status).toBe("suresi_doldu");
  });
  it("alıcı şartları ve bağlı işletmeler: seviye/limit/marka-ortak şirket engeli; aynı çift haftada ≤2", async () => {
    const S = await player("satici3", 4), low = await player("dusuk", 0, 0), B = await player("alici3", 0); const biz = (await st(S.id)).businesses; const val = E.businessValue(biz[0]);
    const lst = async (i: number) => (await post(S.token, "/v1/bizsale/list", { key: key(), biz_uid: biz[i].uid, price: val, hours: 24 })).json();
    const sh = await db.query("update game_state set state=jsonb_set(state, '{businesses,3,co}', '{\"id\":\"1\",\"p\":[]}'::jsonb) where user_id=$1", [S.id]); void sh;
    expect((await post(S.token, "/v1/bizsale/list", { key: key(), biz_uid: biz[3].uid, price: val, hours: 24 })).statusCode).toBe(422);       // ortak şirket bağlı
    const a = await lst(0), b = await lst(1), c = await lst(2); expect(a.id && b.id && c.id).toBeTruthy();
    expect((await post(S.token, "/v1/bizsale/list", { key: key(), biz_uid: biz[3].uid, price: val, hours: 24 })).statusCode).toBe(422);       // açık ilan sınırı (3)
    expect((await post(B.token, `/v1/bizsale/${a.id}/buy`, { key: key() })).statusCode).toBe(200); expect((await post(B.token, `/v1/bizsale/${b.id}/buy`, { key: key() })).statusCode).toBe(200);
    expect((await post(B.token, `/v1/bizsale/${c.id}/buy`, { key: key() })).statusCode).toBe(429);       // aynı çift 7 günde ≤2
  });
});
