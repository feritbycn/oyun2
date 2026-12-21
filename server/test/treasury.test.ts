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
const setTr = (id: number, v: number) => db.query("update clans set treasury=$2 where id=$1", [id, v]);
const treasury = async (id: number) => Number((await db.query<any>("select treasury from clans where id=$1", [id])).rows[0].treasury);

describe("Aşama 13 eksiği: klan kasası harcaması", () => {
  it("lider önerir, üyeler onaylar, eşit pay atomik dağıtılır; kasa düşer; tekrar oy/haftalık sınır/yetki korumaları", async () => {
    const A = await clan("Kasa Klani", "KSA", 6); await setTr(A.id, 60000); const L = A.ms[0], M = A.ms.slice(1);
    expect((await post(M[0].token, "/v1/clans/mine/spend", { amount: 6000, note: "Destek", key: "k-aaaaaaaa" })).statusCode).toBe(403);       // lider değil
    expect((await post(L.token, "/v1/clans/mine/spend", { amount: 90000, note: "Çok", key: "k-bbbbbbbb" })).statusCode).toBe(422);       // kasa yetersiz
    const r = (await post(L.token, "/v1/clans/mine/spend", { amount: 6000, note: "Hafta desteği", key: "k-cccccccc" })).json(); expect(r.id).toBeGreaterThan(0);
    expect((await post(L.token, "/v1/clans/mine/spend", { amount: 6000, note: "Hafta desteği", key: "k-cccccccc" })).json().duplicate).toBe(true);
    expect((await post(L.token, "/v1/clans/mine/spend", { amount: 2000, note: "İkinci", key: "k-dddddddd" })).statusCode).toBe(409);       // bekleyen var
    expect((await post(L.token, `/v1/clans/mine/spend/${r.id}/vote`, { approve: true })).statusCode).toBe(403);       // öneren oy veremez
    const before = await Promise.all(A.ms.map((m: any) => money(m.id)));
    expect((await post(M[0].token, `/v1/clans/mine/spend/${r.id}/vote`, { approve: true })).json().status).toBe("pending");
    expect((await post(M[0].token, `/v1/clans/mine/spend/${r.id}/vote`, { approve: true })).statusCode).toBe(409);       // çift oy yok
    expect((await post(M[1].token, `/v1/clans/mine/spend/${r.id}/vote`, { approve: true })).json().status).toBe("pending");       // 2/5 < %50 → 3 gerek
    expect((await post(M[2].token, `/v1/clans/mine/spend/${r.id}/vote`, { approve: true })).json().status).toBe("executed");
    const after = await Promise.all(A.ms.map((m: any) => money(m.id)));
    after.forEach((a, i) => expect(a - before[i]).toBeCloseTo(1000, 0)); expect(await treasury(A.id)).toBe(54000);
    expect((await post(L.token, "/v1/clans/mine/spend", { amount: 3000, note: "Tekrar", key: "k-eeeeeeee" })).statusCode).toBe(429);       // haftada 1
    const st = await get(L.token, "/v1/clans/mine/spend"); expect(st.rows[0].status).toBe("executed");
    clock += 8 * 86400_000; const r2 = (await post(L.token, "/v1/clans/mine/spend", { amount: 3000, note: "Sonraki hafta", key: "k-ffffffff" })).json(); expect(r2.id).toBeGreaterThan(0);
    clock += 3 * 86400_000; expect((await get(L.token, "/v1/clans/mine/spend")).rows[0].status).toBe("expired");       // 48 saat içinde onay yok
    expect(await treasury(A.id)).toBe(54000);
  });
  it("çoğunluk reddederse teklif düşer; küçük klan harcayamaz", async () => {
    const B = await clan("Ret Klani", "RET", 6); await setTr(B.id, 20000); const r = (await post(B.ms[0].token, "/v1/clans/mine/spend", { amount: 5000, note: "Reddedilecek", key: "k-gggggggg" })).json();
    for (let i = 1; i <= 3; i++) await post(B.ms[i].token, `/v1/clans/mine/spend/${r.id}/vote`, { approve: false });
    expect((await get(B.ms[0].token, "/v1/clans/mine/spend")).rows[0].status).toBe("rejected"); expect(await treasury(B.id)).toBe(20000);
    const S = await clan("Minik Klan", "MNK", 3); await setTr(S.id, 20000); expect((await post(S.ms[0].token, "/v1/clans/mine/spend", { amount: 5000, note: "Küçük", key: "k-hhhhhhhh" })).statusCode).toBe(422);
  });
});
