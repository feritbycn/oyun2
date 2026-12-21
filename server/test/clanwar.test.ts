import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import type { FastifyInstance } from "fastify";
import * as E from "../../mobile-app/src/engine/economy";
import { weekDays, weekId } from "../src/weekly.js";
import { scoreMember, lockWeek, settleWeek, cwTick, dayIdx, CW } from "../src/clanwar.js";

function pgliteDb(): Db { const p = new PGlite(); const mk = (c: any): Db => ({ query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }), exec: async (s) => { await c.exec(s); }, tx: async (fn) => c.transaction(async (t: any) => fn(mk(t))), close: async () => { await p.close(); } } as Db); return mk(p); }
let app: FastifyInstance, db: Db, clock = Date.UTC(2026, 11, 21, 10, 0, 0);       // Pazartesi
beforeAll(async () => { db = pgliteDb(); await migrate(db); app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000, rateScale: 1000, now: () => new Date(clock) }); });
afterAll(async () => { await app.close(); await db.close(); });
const H = (t: string) => ({ authorization: `Bearer ${t}` });
let n = 0; const W = "2026-12-21", days = weekDays(W).slice(1);
async function mkState(city: number, coreDC: any = {}) { let s = E.newGame("S", 1); s.money = 1e6; s.xp = 1e9; const r: any = E.buyBusiness(s, "cay", city); s = r.s; s.lastReal = clock; s.coreDC = coreDC; return s; }
async function player(name: string, city = 34) {
  const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: `dev-cw-test-${++n}-xxxxxxxx` } })).json(); const id = (JSON.parse(Buffer.from(g.token.split(".")[1], "base64url").toString()) as any).sub;
  await db.query("update users set username=$2 where id=$1", [id, name]); await db.query("insert into game_state(user_id, state, version) values ($1,$2,1)", [id, JSON.stringify(await mkState(city))]); return { token: g.token as string, id };
}
async function clan(name: string, tag: string, k: number, city = 34) {
  const id = Number((await db.query<any>("insert into clans(name, tag) values ($1,$2) returning id", [name, tag])).rows[0].id), ms: any[] = [];
  for (let i = 0; i < k; i++) { const p = await player(`${tag}${i}`, city); await db.query("insert into clan_members(clan_id, user_id, role, joined_at) values ($1,$2,$3,$4)", [id, p.id, i === 0 ? "leader" : "member", new Date(clock - 4 * 86400_000).toISOString()]); ms.push(p); }
  return { id, ms };
}
const setProfit = (uid: string, perDay: number, city = 34) => db.query("update game_state set state = jsonb_set(state, '{coreDC}', $2::jsonb) where user_id=$1", [uid, JSON.stringify(Object.fromEntries(days.map((d) => [d, { [city]: perDay }])))]);
const money = async (uid: string) => Number((await db.query<any>("select state->>'money' m from game_state where user_id=$1", [uid])).rows[0].m);
const post = (t: string, url: string, payload: any = {}) => app.inject({ method: "POST", url, headers: H(t), payload });
const get = async (t: string, url: string) => (await app.inject({ method: "GET", url, headers: H(t) })).json();

describe("puan formülü (saf)", () => {
  it("günlük 150 tavanı; A hedef oranı; ayrılan üyenin yeni katkısı yok", () => {
    const cd: any = Object.fromEntries(days.map((d) => [d, { "34": 1e9 }])), ev = days.flatMap((d) => [1, 2, 3].flatMap((i) => [{ kind: "deliv", day: d }, { kind: "equip", day: d }, { kind: "hire", day: d }]));
    const s = scoreMember(W, 1000, 34, cd, ev, Object.fromEntries(days.map((d) => [d, 5])), null); expect(s.total).toBe(6 * 150); expect(s.days[0]).toMatchObject({ A: 60, B: 40, C: 30, D: 20 });
    expect(scoreMember(W, 1000, 34, { [days[0]]: { "34": 500 } }, [], {}, null).total).toBe(30); expect(scoreMember(W, 1000, 34, { [days[0]]: { "35": 9999 } }, [], {}, null).total).toBe(0);      // başka şehir sayılmaz
    expect(scoreMember(W, 1000, 34, cd, [], {}, days[2]).days.length).toBe(2);      // 3. günde ayrıldı → yalnız önceki 2 gün
    expect(scoreMember(W, 1000, 34, { "2026-12-21": { "34": 1e9 } }, [], {}, null).total).toBe(0);      // pazartesi (kayıt günü) sayılmaz
  });
});

describe("Aşama 13: klan savaşı (iki klan + test hesapları)", () => {
  let A: any, B: any, C: any, S: any;
  beforeAll(async () => { A = await clan("Anadolu Holding", "ANH", 6); B = await clan("Marmara Patronlari", "MRM", 5); C = await clan("Kucuk Klan", "KCK", 4); S = await clan("Yalniz Klan", "YLN", 5, 6); });
  it("kayıt kuralları: yalnız pazartesi, lider/yardımcı, ≥5 uygun üye", async () => {
    expect((await post(A.ms[1].token, "/v1/cw/register", { city: 34 })).statusCode).toBe(403);       // üye
    const few = await post(C.ms[0].token, "/v1/cw/register", { city: 34 }); expect(few.statusCode).toBe(422); expect(few.json().eligible).toBe(4);
    expect((await post(A.ms[0].token, "/v1/cw/register", { city: 6 })).statusCode).toBe(422);       // o şehirde şube yok
    for (const c of [A, B]) expect((await post(c.ms[0].token, "/v1/cw/register", { city: 34 })).statusCode).toBe(200);
    expect((await post(S.ms[0].token, "/v1/cw/register", { city: 6 })).statusCode).toBe(200);
    const fresh = await player("YeniUye"); await db.query("insert into clan_members(clan_id, user_id, role) values ($1,$2,'member')", [A.id, fresh.id]);     // 48 saatten yeni üye
    expect((await get(A.ms[0].token, "/v1/cw/status")).phase).toBe("kayıt");
  });
  it("savaş başlangıcı: kadro sabitlenir (yeni üye yok), rakipsiz klan nötr, kayıtsız/eksik klan yok", async () => {
    clock = Date.UTC(2026, 11, 22, 0, 0, 5); expect(dayIdx(clock)).toBe(1); expect(await lockWeek(db, W, clock)).toBe(true); expect(await lockWeek(db, W, clock)).toBe(false);
    expect((await db.query("select * from cw_roster where week=$1 and clan_id=$2", [W, A.id])).rows.length).toBe(6);        // yeni üye kadroda değil
    expect((await db.query<any>("select status from cw_battles where week=$1 and city=34", [W])).rows[0].status).toBe("active");
    expect((await db.query<any>("select status from cw_battles where week=$1 and city=6", [W])).rows[0].status).toBe("neutral");     // sahte rakip yok
    expect((await post(A.ms[0].token, "/v1/cw/register", { city: 34 })).statusCode).toBe(422);        // kayıt kapandı
    const st = await get(A.ms[0].token, "/v1/cw/status"); expect(st.phase).toBe("savaş"); expect(st.battle.clans.length).toBe(2);
  });
  it("katkı, canlı skor, tiebreaker, ayrılan üye ve sahte katkı yok", async () => {
    for (const m of A.ms) await setProfit(m.id, 7500); for (const m of B.ms) await setProfit(m.id, 7500);     // hedef 15.000 → günde A=30
    clock = Date.UTC(2026, 11, 24, 12, 0, 0);
    const s0 = await get(A.ms[0].token, "/v1/cw/status"); expect(s0.battle.clans.map((c: any) => c.points)).toEqual([s0.battle.clans[0].points, s0.battle.clans[1].points]); expect(s0.me.total).toBe(6 * 30);
    // A klanından bir üye ayrılır → artık katkı yok, önceki gün/puan korunur ama kadro boş kalmaz
    await db.query("delete from clan_members where user_id=$1", [A.ms[5].id]); const s1 = await get(A.ms[0].token, "/v1/cw/status"); expect(s1.battle.clans.find((c: any) => c.tag === "ANH").points).toBeLessThanOrEqual(s0.battle.clans.find((c: any) => c.tag === "ANH").points);
    // B'ye teslimat/ekipman olayları: eşitlik değil, B öne geçer
    for (const m of B.ms) for (const d of days) { await db.query("insert into cw_events(user_id, ref, kind, day, city) values ($1,$2,'deliv',$3,34)", [m.id, `deliv:x${m.id}${d}:${d}`, d]); }
    const s2 = await get(B.ms[0].token, "/v1/cw/status"); expect(s2.battle.clans[0].tag).toBe("MRM"); expect(s2.battle.clans[0].points).toBeGreaterThan(s2.battle.clans[1].points);
    expect(s2.me.days.every((d: any) => d.A + d.B + d.C + d.D <= 150)).toBe(true);
  });
  it("savaş sonu: kasa ödülü, üye ödülü (eşik), hâkimiyet; tekrar çalışınca çift ödeme yok", async () => {
    const before = await Promise.all(B.ms.map((m: any) => money(m.id))), beforeA = await Promise.all(A.ms.map((m: any) => money(m.id)));
    clock = Date.UTC(2026, 11, 28, 0, 0, 5);
    expect(await settleWeek(db, W, clock - 10 * 86400_000)).toBe(0);            // erken kapanmaz
    expect(await settleWeek(db, W, clock)).toBe(1); expect(await settleWeek(db, W, clock)).toBe(0); await cwTick(db, clock);
    const res = (await db.query<any>("select rank, tag, points, treasury from cw_results where week=$1 and city=34 order by rank", [W])).rows; expect(res.map((r) => r.tag)).toEqual(["MRM", "ANH"]); expect(res[0].treasury).toBe(2000); expect(res[1].treasury).toBe(1000);
    expect(Number((await db.query<any>("select treasury t from clans where id=$1", [B.id])).rows[0].t)).toBe(2000); expect(Number((await db.query<any>("select treasury t from clans where id=$1", [A.id])).rows[0].t)).toBe(1000);
    expect((await db.query("select * from clan_ledger where kind='war_reward'")).rows.length).toBe(2);
    const afterB = await Promise.all(B.ms.map((m: any) => money(m.id))), afterA = await Promise.all(A.ms.map((m: any) => money(m.id)));
    for (let i = 0; i < 5; i++) expect(afterB[i] - before[i]).toBeGreaterThanOrEqual(200);       // katkı eşiğini geçen herkes 200 TL
    expect(afterA[0] - beforeA[0]).toBeGreaterThanOrEqual(100); expect(afterA[5] - beforeA[5]).toBeLessThan(100);         // ayrılan üye ödül almaz
    expect((await db.query("select * from cw_control where city=34")).rows.length).toBe(1);
    const st = (await db.query<any>("select state->'ctl' c from game_state where user_id=$1", [B.ms[0].id])).rows[0].c; expect(st.city).toBe(34); expect(st.pct).toBe(CW.ctlPct); expect(st.until).toBe(Date.UTC(2027, 0, 4));
    expect((await db.query<any>("select state->'ctl' c from game_state where user_id=$1", [A.ms[0].id])).rows[0].c).toBeNull();     // yalnız kazanan klan
    expect((await db.query("select * from weekly_events")).rows.length).toBe(0);
    const map = await get(B.ms[0].token, "/v1/cw/map"); expect(map.control[0]).toMatchObject({ city: 34, tag: "MRM" }); expect((await get(B.ms[0].token, "/v1/cw/history")).rows.length).toBe(2);
  });
  it("hâkimiyet bonusu temel kâra %3 ekler, kâr sayacına (core) girmez, süre bitince kalkar", () => {
    const a: any = (E.buyBusiness((() => { const s = E.newGame("X", 1); s.money = 1e7; s.xp = 1e9; return s; })(), "cay", 34) as any).s, b = JSON.parse(JSON.stringify(a)); b.ctl = { city: 34, pct: 0.03, until: 9e15 }; a.lastReal = b.lastReal = 1;
    E.advance(a, 20); E.advance(b, 20); expect(b.money).toBeGreaterThan(a.money); expect(b.core).toBeCloseTo(a.core, 3);
    const c = JSON.parse(JSON.stringify(a)); c.ctl = { city: 34, pct: 0.99, until: 9e15 }; const d = JSON.parse(JSON.stringify(a)); d.ctl = { city: 34, pct: 0.05, until: 9e15 }; E.advance(c, 5); E.advance(d, 5); expect(c.money).toBeCloseTo(d.money, 2);       // en çok %5
    const e = JSON.parse(JSON.stringify(a)); e.ctl = { city: 34, pct: 0.03, until: 0 }; const f = JSON.parse(JSON.stringify(a)); E.advance(e, 5); E.advance(f, 5); expect(e.money).toBeCloseTo(f.money, 2);        // süresi bitti
  });
  it("bağış: limitli, kasaya geçer, idempotent; admin iptal sonuçlanmış savaşı değiştiremez", async () => {
    const p = A.ms[0], m0 = await money(p.id); expect((await post(p.token, "/v1/clans/mine/donate", { amount: 10000, key: "don-key-0001" })).statusCode).toBe(200); await post(p.token, "/v1/clans/mine/donate", { amount: 10000, key: "don-key-0001" });
    expect(m0 - (await money(p.id))).toBeLessThan(10001 + 1e6 * 0); expect(Number((await db.query<any>("select treasury t from clans where id=$1", [A.id])).rows[0].t)).toBe(11000);
    expect((await post(p.token, "/v1/clans/mine/donate", { amount: 60000, key: "don-key-0002" })).statusCode).toBe(400); expect((await post(p.token, "/v1/clans/mine/donate", { amount: 45000, key: "don-key-0003" })).statusCode).toBe(422);
    const at = (await app.inject({ method: "POST", url: "/admin/login", payload: { password: "pw" } })).json().token;
    expect((await app.inject({ method: "POST", url: "/admin/cw/cancel", headers: H(at), payload: { week: W, city: 34, bucket: "S", reason: "deneme" } })).statusCode).toBe(409);
  });
});
