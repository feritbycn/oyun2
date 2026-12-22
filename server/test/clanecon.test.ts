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
describe("Aşama 15: klan ortak ekonomisi", () => {
  it("eski üye-desteği ödemesi kapalı (410); klan parası kişisel bakiyeye geçemez", async () => {
    const A = await clan("Kapali Klan", "KPL", 3); await give(A.id, 50000); const before = await money(A.ms[0].id);
    expect((await post(A.ms[0].token, "/v1/clans/mine/spend", { amount: 6000, note: "Destek", key: "k-aaaaaaaa" })).statusCode).toBe(410);
    expect(await money(A.ms[0].id)).toBe(before);
  });
  it("bağış: haftalık sınır + kilitli fon/gecikmiş borç sonrası serbest nakit kontrolü; klan gelen kutusu → kasa", async () => {
    const A = await clan("Bagis Klani", "BGS", 3); const m = A.ms[1];
    expect((await post(m.token, "/v1/clans/mine/donate", { amount: 50000, key: "don-00000001" })).statusCode).toBe(200);
    const e = await econ(A.ms[0].token); expect(e.balance).toBe(50000);                   // gelen kutusu işletme kasasına süpürüldü
    expect((await post(m.token, "/v1/clans/mine/donate", { amount: 40000, key: "don-00000002" })).statusCode).toBe(422);   // günlük sınır
    clock += 86400_000; expect((await post(m.token, "/v1/clans/mine/donate", { amount: 50000, key: "don-00000004" })).statusCode).toBe(200);
    clock += 86400_000; expect((await post(m.token, "/v1/clans/mine/donate", { amount: 5000, key: "don-00000005" })).statusCode).toBe(422);   // haftalık 100k
    const st = (await db.query<any>("select state from game_state where user_id=$1", [m.id])).rows[0].state; st.pf = st.money; await db.query("update game_state set state=$2 where user_id=$1", [m.id, JSON.stringify(st)]);
    expect((await post(m.token, "/v1/clans/mine/donate", { amount: 100, key: "don-00000003" })).statusCode).toBe(422);     // tüm nakit proje fonunda kilitli
  });
  it("yetki: üye klan adına işlem yapamaz; dışarıdan biri yalnız prestij/sayıları görür", async () => {
    const A = await clan("Yetki Klani", "YTK", 3), B = await clan("Disar Klani", "DSR", 3); await give(A.id, 20000);
    expect((await post(A.ms[2].token, "/v1/clans/mine/econ/cmd", { key: "cmd-00000001", type: "hire", args: {} })).statusCode).toBe(403);
    const out = await get(B.ms[0].token, `/v1/clans/${A.id}/econ`); expect(out.balance).toBeUndefined(); expect(out.prestige).toBeDefined(); expect(out.counts).toBeDefined();
    const full = await get(A.ms[2].token, `/v1/clans/${A.id}/econ`); expect(full.balance).toBe(20000);       // üye tam görür
  });
  it("kira: klan kasasından depozito+ilk kira; iki yetkili onayı; çift harcama yok; süre dolunca kaçar", async () => {
    const A = await clan("Kira Klani", "KRA", 4); const L = A.ms[0]; await db.query("update clan_members set role='deputy' where user_id=$1", [A.ms[1].id]); await give(A.id, 400000);
    const q = await get(L.token, "/v1/clans/mine/econ/quote?sector=cay&city=34&tier=1&zone=standart"); expect(q.total).toBeGreaterThan(0);
    const body = { key: "lease-0000001", sector: "cay", city: 34, tier: 1, zone: "standart", accept_total: Math.round(q.total * 100) };
    const r = (await post(L.token, "/v1/clans/mine/econ/lease", body)).json(); expect(r.pending).toBe(true); expect(r.status).toBe("pending");
    expect((await get(A.ms[1].token, "/v1/notifications")).rows.some((x: any) => x.category === "clan" && x.link.startsWith("patronlar://clanecon"))).toBe(true);        // diğer yetkiliye onay bildirimi
    expect((await post(L.token, "/v1/clans/mine/econ/lease", body)).json().duplicate).toBe(true);
    expect((await post(L.token, `/v1/clans/mine/econ/proposals/${r.id}/vote`, { approve: true })).statusCode).toBe(409);            // öneren zaten onayladı
    expect((await post(A.ms[3].token, `/v1/clans/mine/econ/proposals/${r.id}/vote`, { approve: true })).statusCode).toBe(403);       // üye oy veremez
    const v = (await post(A.ms[1].token, `/v1/clans/mine/econ/proposals/${r.id}/vote`, { approve: true })).json(); expect(v.status).toBe("executed");
    const s = await cstate(A.id); expect(s.businesses.length).toBe(1); expect(s.businesses[0].lease).toBeTruthy(); expect(s.money).toBeLessThan(400000);
    expect((await post(A.ms[1].token, `/v1/clans/mine/econ/proposals/${r.id}/vote`, { approve: true })).statusCode).toBe(409);       // çift yürütme yok
    const m0 = s.money; expect((await econ(L.token)).balance).toBeCloseTo(m0, 0);
    const r2 = (await post(L.token, "/v1/clans/mine/econ/lease", { ...body, key: "lease-0000002" })).json(); clock += 25 * 3600_000; const e = await econ(L.token);
    expect(e.proposals.find((p: any) => p.id === r2.id).status).toBe("expired"); expect((await post(A.ms[1].token, `/v1/clans/mine/econ/proposals/${r2.id}/vote`, { approve: true })).statusCode).toBe(409);
  });
  it("revalidasyon: onay anında kasa yetmezse teklif 'failed', para çıkmaz; kişisel bakiyeler dokunulmaz", async () => {
    const A = await clan("Yetersiz Klan", "YTR", 3); await db.query("update clan_members set role='deputy' where user_id=$1", [A.ms[1].id]); await give(A.id, 300000);
    const q = await get(A.ms[0].token, "/v1/clans/mine/econ/quote?sector=cay&city=34&tier=1&zone=standart"), pm = await money(A.ms[0].id);
    const r = (await post(A.ms[0].token, "/v1/clans/mine/econ/lease", { key: "lease-0000009", sector: "cay", city: 34, tier: 1, zone: "standart", accept_total: Math.round(q.total * 100) })).json();
    await econ(A.ms[0].token); const sys = (await db.query<any>("select sys_user u from clans where id=$1", [A.id])).rows[0].u, st = (await db.query<any>("select state from game_state where user_id=$1", [sys])).rows[0].state; st.money = 10; await db.query("update game_state set state=$2 where user_id=$1", [sys, JSON.stringify(st)]);
    const v = (await post(A.ms[1].token, `/v1/clans/mine/econ/proposals/${r.id}/vote`, { approve: true })).json(); expect(["failed", "pending"]).toContain(v.status);
    const s = await cstate(A.id); expect(s.businesses.length).toBe(0); expect(await money(A.ms[0].id)).toBe(pm);
  });
  it("küçük harcama eşik altında hemen yürür; mülk alımı her zaman iki onay ister; klan sistem hesabı sıralamalardan hariç", async () => {
    const A = await clan("Mulk Klani", "MLK", 3); await db.query("update clan_members set role='deputy' where user_id=$1", [A.ms[1].id]); await give(A.id, 5_000_000);
    const rh = (await post(A.ms[0].token, "/v1/clans/mine/econ/cmd", { key: "home-0000001", type: "buyHome", args: { model: "H01", city: 34, loc: "std", pool: false } })).json(); await econ(A.ms[0].token);
    expect(rh.pending).toBe(true); expect(rh.status).toBe("pending"); expect((await cstate(A.id)).est?.homes?.length ?? 0).toBe(0);             // tek onayla mülk alınmaz
    const rv = (await post(A.ms[1].token, `/v1/clans/mine/econ/proposals/${rh.id}/vote`, { approve: true })).json(); expect(rv.status).toBe("executed"); expect((await cstate(A.id)).est.homes.length).toBe(1);
    const fullv = await econ(A.ms[0].token); expect(fullv.homes.length).toBe(1); expect(fullv.prestige.homes).toBe(150);
    expect((await db.query<any>("select u.is_test from clans c join users u on u.id=c.sys_user where c.id=$1", [A.id])).rows[0].is_test).toBe(true);
    expect((await post(A.ms[0].token, "/v1/clans/mine/econ/cmd", { key: "bad-00000001", type: "borrow", args: {} })).statusCode).toBe(400);   // klan kredisi kapalı
  });
});
