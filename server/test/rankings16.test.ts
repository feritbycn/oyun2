import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import type { FastifyInstance } from "fastify";
import * as E from "../../mobile-app/src/engine/economy";
function pgliteDb(): Db { const p = new PGlite(); const mk = (c: any): Db => ({ query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }), exec: async (s) => { await c.exec(s); }, tx: async (fn) => c.transaction(async (t: any) => fn(mk(t))), close: async () => { await p.close(); } } as Db); return mk(p); }
let app: FastifyInstance, db: Db, clock = Date.UTC(2026, 11, 21, 10, 0, 0);       // Pazartesi
beforeAll(async () => { db = pgliteDb(); await migrate(db); app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000, rateScale: 1000, now: () => new Date(clock) }); });
afterAll(async () => { await app.close(); await db.close(); });
const H = (t: string) => ({ authorization: `Bearer ${t}` });
let n = 0; 
async function mkState(city: number, coreDC: any = {}) { let s = E.newGame("S", 1); s.money = 1e6; s.xp = 1e9; const r: any = E.buyBusiness(s, "cay", city); s = r.s; s.lastReal = clock; s.coreDC = coreDC; return s; }
async function player(name: string, city = 34) {
  const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: `dev-tr-test-${++n}-xxxxxxxx` } })).json(); const id = (JSON.parse(Buffer.from(g.token.split(".")[1], "base64url").toString()) as any).sub;
  await db.query("update users set username=$2 where id=$1", [id, name]); await db.query("insert into game_state(user_id, state, version) values ($1,$2,1)", [id, JSON.stringify(await mkState(city))]); return { token: g.token as string, id };
}
async function clan(name: string, tag: string, k: number, city = 34) {
  const id = Number((await db.query<any>("insert into clans(name, tag) values ($1,$2) returning id", [name, tag])).rows[0].id), ms: any[] = [];
  for (let i = 0; i < k; i++) { const p = await player(`${tag}${i}`, city); await db.query("insert into clan_members(clan_id, user_id, role, joined_at) values ($1,$2,$3,$4)", [id, p.id, i === 0 ? "leader" : "member", new Date(clock - 4 * 86400_000).toISOString()]); ms.push(p); }
  return { id, ms };
}
const money = async (uid: string) => Number((await db.query<any>("select state->>'money' m from game_state where user_id=$1", [uid])).rows[0].m);
const post = (t: string, url: string, payload: any = {}) => app.inject({ method: "POST", url, headers: H(t), payload });
const get = async (t: string, url: string) => (await app.inject({ method: "GET", url, headers: H(t) })).json();

import { DEFAULT_REWARDS, scoreWeek, weekDays, weekId } from "../src/weekly.js";
import { CW } from "../src/clanwar.js";
describe("Aşama 16: sıralama tabloları, katkı dökümü, ödül sınırları", () => {
  it("haftalık ödül tablosu şartname değerleri; toplam sınırlı; klan savaşı ödülü sabit ve sınırlı", () => {
    expect(DEFAULT_REWARDS.map((r) => r.money)).toEqual([1500, 900, 500, 200, 200, 200, 100, 100, 100, 100]);
    expect(DEFAULT_REWARDS.reduce((a, r) => a + r.money, 0)).toBeLessThanOrEqual(4000);
    expect(CW.rewards.map((r) => r.treasury)).toEqual([2000, 1000, 500]); expect(CW.rewards.reduce((a, r) => a + r.treasury, 0)).toBeLessThanOrEqual(15000 + 9000 + 5000);   // şartname üst sınırı
  });
  it("haftalık puan yalnız doğrulanmış çekirdek net kâr + görev/hedeften gelir (bağış/kredi/transfer girdisi yok); ham bakiye puan vermez", () => {
    const W = weekId(Date.UTC(2026, 11, 21)); const d = weekDays(W);
    expect(scoreWeek(W, {}, 1000, []).points).toBe(0); expect(scoreWeek(W, { [d[0]]: -5e6 }, 1000, []).points).toBe(0);
    expect(scoreWeek(W, { [d[0]]: 1000 }, 1000, []).points).toBeGreaterThan(0);
  });
  it("tablolar rotası ve klan katkı dökümü (yalnız kendi klanı)", async () => {
    const A = await clan("Tablo Klani", "TBL", 3); const out = await get(A.ms[0].token, "/v1/rankings/boards");
    expect(Object.keys(out).sort()).toEqual(["brand", "city", "prestige", "sector"]); expect(out.brand.length).toBeLessThanOrEqual(20);
    const c = await get(A.ms[0].token, "/v1/cw/contrib"); expect(c.members).toEqual([]); expect(c.week).toBeTruthy();
    const solo = await player("Yalniz"); expect((await app.inject({ method: "GET", url: "/v1/cw/contrib", headers: H(solo.token) })).statusCode).toBe(403);
  });
});
