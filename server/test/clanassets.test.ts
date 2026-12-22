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

const cstate = async (cid: number) => (await db.query<any>("select g.state from clans c join game_state g on g.user_id=c.sys_user where c.id=$1", [cid])).rows[0]?.state;
const give = (cid: number, v: number) => db.query("update clans set treasury=treasury+$2 where id=$1", [cid, v]);
const econ = async (t: string) => get(t, "/v1/clans/mine/econ");
import * as ES from "../../mobile-app/src/engine/estate";
describe("Aşama 7/10: klan garajı ve klan varlıkları", () => {
  it("klan garajı kişisel garajdan bağımsız: klan kasasından genişletilir (iki yetkili onayı), kapasite klan durumunda; üyenin kişisel garajı/parası değişmez", async () => {
    const A = await clan("Garaj Klani", "GRJ", 3), L = A.ms[0]; await db.query("update clan_members set role='deputy' where user_id=$1", [A.ms[1].id]); await give(A.id, 1_000_000);
    const m0 = await money(L.id), m1 = await money(A.ms[1].id); const e0 = await econ(L.token); expect(e0.garage.cap).toBe(1); expect(e0.garage.next.price).toBe(250_000);
    const r = (await post(L.token, "/v1/clans/mine/econ/cmd", { key: "cg-up-00001", type: "upgradeGarage", args: {}, note: "Garaj genişlet" })).json(); expect(r.pending).toBe(true);           // her zaman onay ister
    expect((await post(A.ms[1].token, `/v1/clans/mine/econ/proposals/${r.id}/vote`, { approve: true })).json().status).toBe("executed");
    const e1 = await econ(L.token); expect(e1.balance).toBeCloseTo(750_000, 0); expect(e1.garage.building).toBeGreaterThan(0);                                                    // ücret kasadan
    expect(await money(L.id)).toBe(m0); expect(await money(A.ms[1].id)).toBe(m1);
    const pr = (await econ(L.token)).proposals.find((p: any) => p.id === r.id); expect(pr.proposer_name).toBeTruthy(); expect(pr.approvers.length).toBe(2); expect(pr.status).toBe("executed");          // geçmiş: başlatan + onaylayanlar
    clock += 3 * 1_800_000 + 1000; const e2 = await econ(L.token); expect(e2.garage.cap).toBe(4); expect(e2.garage.lvl).toBe(2);
  });
  it("klan aynı modelden çok araç alır; giderler yalnız klan kasasından düşer; vitrin seçimini yalnız lider yapar; genel profilde görselli varlıklar", async () => {
    const A = await clan("Arac Klani", "ARC", 3), L = A.ms[0]; await db.query("update clan_members set role='deputy' where user_id=$1", [A.ms[1].id]); await give(A.id, 5e9);
    const st = await cstate(A.id).catch(() => null); void st; await econ(L.token); const sys = (await db.query<any>("select sys_user from clans where id=$1", [A.id])).rows[0].sys_user;
    const s: any = (await db.query<any>("select state from game_state where user_id=$1", [sys])).rows[0].state; s.est = { homes: [], cars: [], seq: 0, arrears: 0, paid: 0, gar: { lvl: 4, packs: 0 } }; s.xp = 1e9; await db.query("update game_state set state=$2 where user_id=$1", [sys, JSON.stringify(s)]);
    const go = async (key: string, type: string, args: any, voter = A.ms[1]) => { const r = (await post(L.token, "/v1/clans/mine/econ/cmd", { key, type, args, note: type })).json(); if (r.pending) await post(voter.token, `/v1/clans/mine/econ/proposals/${r.id}/vote`, { approve: true }); return r; };
    await go("cc-buy-00001", "buyCars", { fam: "arvena", tier: 2, qty: 5 }); const e = await econ(L.token); expect(e.cars.length).toBe(5); expect(new Set(e.cars.map((c: any) => c.id)).size).toBe(5); expect(e.garage.used).toBe(5);
    const mem = await money(A.ms[2].id); clock += 8 * 3600_000; const e2 = await econ(L.token); expect(e2.balance).toBeLessThan(e.balance); expect(await money(A.ms[2].id)).toBe(mem);        // gider klan kasasından, üyeden değil
    expect((await post(A.ms[1].token, "/v1/clans/mine/econ/cmd", { key: "cc-fav-00001", type: "setFavCar", args: { id: e.cars[2].id } })).statusCode).toBe(403);        // yardımcı seçemez
    expect((await post(L.token, "/v1/clans/mine/econ/cmd", { key: "cc-fav-00002", type: "setFavCar", args: { id: e.cars[2].id } })).statusCode).toBe(200);
    await go("cc-home-0001", "buyHome", { model: "H04", city: 34, loc: "std", pool: false }); const e3 = await econ(L.token); expect(e3.homes.length).toBe(1);
    expect((await post(L.token, "/v1/clans/mine/econ/cmd", { key: "cc-fav-00003", type: "setFavHome", args: { id: e3.homes[0].id } })).statusCode).toBe(200);
    const pub = await get(clanOutsider(), `/v1/clans/${A.id}/econ`); expect(pub.balance).toBeUndefined(); expect(pub.assets.cars[0].n).toBe(5); expect(pub.assets.cars[0].img).toMatch(/^assets\/cars\//); expect(pub.showcase.car.img).toMatch(/assets\/cars/); expect(pub.showcase.home.img).toMatch(/assets\/houses/);
    expect(JSON.stringify(pub)).not.toMatch(/"value"|"upkeep"|"balance"/);
  });
  it("klan malı kişisel garaja/paraya taşınamaz: klan komut listesi aktarım/hediye içermez; kişisel uç klan durumuna erişmez; klan işletmesi satın alınamaz (yalnız kira)", async () => {
    const CF = await import("../../mobile-app/src/engine/clanfin"); for (const c of CF.CLAN_CMDS) expect(c).not.toMatch(/gift|hediye|transfer|withdraw|payout|buyBusiness|buy$/i);
    const A = await clan("Kilit Klani", "KLT", 3), L = A.ms[0]; const r = await post(L.token, "/v1/clans/mine/econ/cmd", { key: "kl-buy-00001", type: "buy", args: {} }); expect(r.statusCode).toBe(400);
    expect((await post(L.token, "/v1/clans/mine/econ/cmd", { key: "kl-gift-0001", type: "gift", args: {} })).statusCode).toBe(400);
  });
});
let outsider = "";
const clanOutsider = () => outsider;
beforeAll(async () => { outsider = (await player("outsider-x")).token; });
