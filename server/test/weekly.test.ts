import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import type { FastifyInstance } from "fastify";
import * as E from "../../mobile-app/src/engine/economy";
import { payDueWeeks, APPEAL_MS, scoreWeek, weekId, weekStart, weekRange, prevWeek, weekDays, targetFor, closeWeek, closeDueWeeks, CAP } from "../src/weekly.js";

function pgliteDb(): Db { const p = new PGlite(); const mk = (c: any): Db => ({ query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }), exec: async (s) => { await c.exec(s); }, tx: async (fn) => c.transaction(async (t: any) => fn(mk(t))), close: async () => { await p.close(); } } as Db); return mk(p); }
let app: FastifyInstance, db: Db, clock = Date.UTC(2026, 11, 21, 12, 0, 0);        // 21 Aralık 2026 = pazartesi
beforeAll(async () => { db = pgliteDb(); await migrate(db); app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000, rateScale: 1000, now: () => new Date(clock) }); });
afterAll(async () => { await app.close(); await db.close(); });
const H = (t: string) => ({ authorization: `Bearer ${t}` });
let n = 0;
async function player(name: string, coreD: Record<string, number>, opts: { test?: boolean } = {}) {
  const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: `dev-wk-test-${++n}-xxxxxxxx` } })).json(); const id = (JSON.parse(Buffer.from(g.token.split(".")[1], "base64url").toString()) as any).sub;
  await db.query("update users set username=$2, is_test=$3 where id=$1", [id, name, !!opts.test]);
  const s = E.newGame(name, clock); s.money = 1000; s.coreD = coreD; s.lastReal = clock; await db.query("insert into game_state(user_id, state, version) values ($1,$2,1)", [id, JSON.stringify(s)]); return { token: g.token as string, id };
};
const get = async (t: string, url: string) => (await app.inject({ method: "GET", url, headers: H(t) })).json();
const adminTok = async () => (await app.inject({ method: "POST", url: "/admin/login", payload: { password: "pw" } })).json().token as string;
const W = "2026-12-21", d = (i: number) => weekDays(W)[i];

describe("hafta sınırı (UTC)", () => {
  it("pazartesi 00:00 UTC; pazar 23:59:59 aynı hafta, pazartesi 00:00:00 sonraki hafta", () => {
    expect(weekId(Date.UTC(2026, 11, 21, 0, 0, 0))).toBe("2026-12-21"); expect(weekId(Date.UTC(2026, 11, 27, 23, 59, 59))).toBe("2026-12-21"); expect(weekId(Date.UTC(2026, 11, 28, 0, 0, 0))).toBe("2026-12-28"); expect(weekId(Date.UTC(2026, 11, 20, 23, 59, 59))).toBe("2026-12-14");
    expect(weekRange(W).end - weekRange(W).start).toBe(7 * 86400_000); expect(prevWeek(W)).toBe("2026-12-14"); expect(weekStart(Date.UTC(2027, 0, 3))).toBe(Date.UTC(2026, 11, 28));
  });
});
describe("adil skor formülü", () => {
  it("net kâr/hedef oranı günlük 0–100; negatif kâr 0; 7 gün 700 tavan", () => {
    const cd: any = {}; for (const x of weekDays(W)) cd[x] = 5e9; expect(scoreWeek(W, cd, 1000, []).base).toBe(700);
    expect(scoreWeek(W, { [d(0)]: 500 }, 1000, []).points).toBe(50); expect(scoreWeek(W, { [d(0)]: -9999 }, 1000, []).points).toBe(0); expect(scoreWeek(W, { [d(0)]: 2e9 }, 1000, []).points).toBe(100);
    expect(scoreWeek(W, { "2026-12-14": 1e9, "2026-12-28": 1e9 }, 1000, []).points).toBe(0);      // hafta dışı günler sayılmaz
  });
  it("görev günde 40, hedef günde 20, günlük 160 / haftalık 1120 tavanı", () => {
    const cd: any = {}, ev: any[] = []; for (const x of weekDays(W)) { cd[x] = 1e9; for (let i = 0; i < 9; i++) ev.push({ kind: "task", day: x, ref: `task:t${i}:${x}` }); for (let i = 0; i < 5; i++) ev.push({ kind: "goal", day: x, ref: `tender:${i}${x}` }); }
    const s = scoreWeek(W, cd, 1000, ev); expect(s.task).toBe(280); expect(s.goal).toBe(140); expect(s.points).toBe(CAP.week); expect(CAP.day).toBe(160);
  });
  it("hedef net servetle ölçeklenir (alt sınır 5000)", () => { expect(targetFor(0)).toBe(5000); expect(targetFor(1e7)).toBe(300000); });
});
describe("sunucu: sıralama, kapanış, ödül, efekt", () => {
  it("boost/reklam ek kısmı baz kâra girmez (engine core)", () => {
    const s = E.newGame("B", 1); s.money = 1e7; s.xp = 1e9; const r: any = E.buyBusiness(s, "cay", 6); const a = r.s; const b = JSON.parse(JSON.stringify(a)); b.boostUntil = 1e9;
    E.advance(a, 10); E.advance(b, 10); expect(b.money).toBeGreaterThan(a.money); expect(Math.abs((b.core ?? 0) - (a.core ?? 0)) / Math.max(1, a.core ?? 1)).toBeLessThan(0.02);
  });
  it("12 oyuncu: sıralama, test/işaretli hariç, eşitlikte görev çeşitliliği→erken ulaşma→id; hafta kapanışı ilk 10'a öder, ikinci kapanış engellenir", async () => {
    const ps: any[] = [];
    for (let i = 0; i < 12; i++) ps.push(await player(`P${i}`, { [d(0)]: 400 * (i + 1), [d(1)]: 2500, [d(2)]: 2500, [d(3)]: 2500 }));        // hedef 5000 → farklı puanlar
    const tst = await player("TestHesap", { [d(0)]: 1e9 }, { test: true }); const flagged = await player("Hileli", { [d(0)]: 1e9 }); await db.query("update users set flagged=true where id=$1", [flagged.id]);
    clock = Date.UTC(2026, 11, 22, 10, 0, 0);
    const cur = await get(ps[0].token, "/v1/weekly/standings"); expect(cur.week).toBe(W); expect(cur.rows.length).toBe(12); expect(cur.rows.some((r: any) => r.name === "TestHesap" || r.name === "Hileli")).toBe(false);
    expect(cur.rows[0].name).toBe("P11"); expect(cur.countdown_ms).toBe(weekRange(W).end - clock); expect(cur.rows.every((r: any, i: number, a: any[]) => i === 0 || a[i - 1].points >= r.points)).toBe(true);
    const me = await get(ps[0].token, "/v1/weekly/me"); expect(me.points).toBeGreaterThan(0); expect(me.parts.base).toBe(me.points);
    const before = await Promise.all(ps.map(async (p) => Number((await db.query<any>("select state->>'money' m from game_state where user_id=$1", [p.id])).rows[0].m)));
    // hafta bitmeden kapanamaz
    expect(await closeWeek(db, W, clock)).toBe("not_due");
    clock = Date.UTC(2026, 11, 28, 0, 0, 1);
    expect(await closeWeek(db, W, clock)).toBe("closed"); expect(await closeWeek(db, W, clock)).toBe("already"); expect(await closeDueWeeks(db, clock)).toEqual([]);
    expect(Number((await db.query<any>("select count(*) c from game_ledger where cmd='weekly_reward'")).rows[0].c)).toBe(0);       // itiraz penceresi: ödeme henüz yok
    expect((await db.query<any>("select status from weekly_results where week=$1", [W])).rows[0].status).toBe("pending");
    expect((await app.inject({ method: "POST", url: "/v1/weekly/appeal", headers: H(ps[5].token), payload: { week: W, text: "Puanım eksik hesaplandı" } })).statusCode).toBe(200);
    expect((await app.inject({ method: "POST", url: "/v1/weekly/appeal", headers: H(ps[5].token), payload: { week: W, text: "Tekrar deniyorum" } })).statusCode).toBe(409);
    clock += APPEAL_MS - 5000; expect(await payDueWeeks(db, clock)).toEqual([]);       // pencere dolmadan ödeme yok
    clock += 10_000; expect(await payDueWeeks(db, clock)).toEqual([W]); expect(await payDueWeeks(db, clock)).toEqual([]);       // tek sefer
    expect((await db.query<any>("select pay_status from weekly_podium where week=$1 and user_id=$2", [W, ps[5].id])).rows[0].pay_status).toBe("withheld");       // açık itiraz → bekletildi
    const apId = (await app.inject({ method: "GET", url: "/admin/weekly/appeals", headers: H((await app.inject({ method: "POST", url: "/admin/login", payload: { password: "pw" } })).json().token) })).json().rows[0].id; expect(apId).toBeGreaterThan(0);
    const pod = await get(ps[0].token, `/v1/weekly/podium/${W}`); expect(pod.top10.length).toBe(10); expect(pod.podium.map((r: any) => r.name)).toEqual(["P11", "P10", "P9"]);
    expect(pod.top10.map((r: any) => r.money)).toEqual([1000, 750, 500, 200, 200, 200, 100, 100, 100, 100]);
    const after = await Promise.all(ps.map(async (p) => Number((await db.query<any>("select state->>'money' m from game_state where user_id=$1", [p.id])).rows[0].m)));
    expect(after[11] - before[11]).toBeGreaterThanOrEqual(1000); expect(after[10] - before[10]).toBeGreaterThanOrEqual(750); expect(after[1] - before[1]).toBeLessThan(100); expect(after[0] - before[0]).toBeLessThan(100);      // 11. ve 12. ödül almaz
    const gold = Number((await db.query<any>("select state->>'diamonds' g from game_state where user_id=$1", [ps[11].id])).rows[0].g); expect(gold).toBeGreaterThanOrEqual(15);
    const led = (await db.query<any>("select count(*) c from game_ledger where cmd='weekly_reward'")).rows[0].c; expect(Number(led)).toBe(9);       // 9 ödendi, itirazlı 1 satır bekletmede
    expect(Number((await db.query<any>("select count(*) c from notifications where kind='weekly_reward'")).rows[0].c)).toBe(9);
    const adm = { authorization: `Bearer ${(await app.inject({ method: "POST", url: "/admin/login", payload: { password: "pw" } })).json().token}` };
    expect((await app.inject({ method: "POST", url: "/admin/weekly/release", headers: adm, payload: { week: W, user_id: ps[5].id } })).statusCode).toBe(409);       // itiraz hâlâ açık
    expect((await app.inject({ method: "POST", url: `/admin/weekly/appeals/${apId}`, headers: adm, payload: { status: "rejected", admin_note: "Puan doğru hesaplanmış" } })).statusCode).toBe(200);
    expect((await app.inject({ method: "POST", url: "/admin/weekly/release", headers: adm, payload: { week: W, user_id: ps[5].id } })).statusCode).toBe(200);
    expect(Number((await db.query<any>("select count(*) c from game_ledger where cmd='weekly_reward'")).rows[0].c)).toBe(10);
    // arşiv ve efekt: yeni haftada geçen haftanın ilk 3'ü işaretli; hafta sonunda biter
    expect((await get(ps[0].token, "/v1/weekly/archive")).rows[0].week).toBe(W);
    const last = await get(ps[0].token, "/v1/weekly/standings?scope=last"); expect(last.week).toBe(W); expect(last.rows.length).toBe(12);      // snapshot yerine canlı değil: puanlar sabit
    const nw = await get(ps[0].token, "/v1/weekly/me"); expect(nw.week).toBe("2026-12-28"); expect(nw.points).toBe(0);
    const ch = await app.inject({ method: "POST", url: "/v1/chat/global", headers: H(ps[11].token), payload: { text: "selam" } }); expect(ch.statusCode).toBe(200);
    const msgs = await get(ps[0].token, "/v1/chat/global"); expect(msgs.rows.find((r: any) => r.name === "P11").crown).toBe(1);
    clock = Date.UTC(2027, 0, 4, 0, 0, 1);        // iki hafta sonra efekt yok
    const msgs2 = await get(ps[0].token, "/v1/chat/global"); expect(msgs2.rows.find((r: any) => r.name === "P11").crown).toBeNull();
  });
  it("puansız/minimum altı oyuncuya ödül yok; bekletme ve admin düzeltmesi auditli", async () => {
    clock = Date.UTC(2027, 0, 5, 12, 0, 0); const w = weekId(clock); const a = await player("Az", { [weekDays(w)[0]]: 100 }), b = await player("Yok", {});
    await get(a.token, "/v1/weekly/me"); const at = await adminTok();
    await app.inject({ method: "POST", url: "/admin/weekly/hold", headers: H(at), payload: { user_id: a.id, on: true, reason: "şüpheli" } }); const hid = await get(b.token, "/v1/weekly/standings"); expect(hid.rows.some((r: any) => r.name === "Az")).toBe(false);
    await app.inject({ method: "POST", url: "/admin/weekly/hold", headers: H(at), payload: { user_id: a.id, on: false } });
    clock = Date.UTC(2027, 0, 12, 0, 0, 1); await closeWeek(db, w, clock); expect((await db.query("select * from weekly_podium where week=$1", [w])).rows.length).toBe(0);     // 100 puan altı: ödül yok
    expect((await app.inject({ method: "POST", url: "/admin/weekly/adjust", headers: H(at), payload: { week: w, user_id: a.id, delta: 5, reason: "test düzeltme" } })).json().closed).toBe(true);
    const au = (await app.inject({ method: "GET", url: "/admin/weekly/audit", headers: H(at) })).json().rows.map((r: any) => r.action); expect(au).toEqual(expect.arrayContaining(["hold", "unhold", "adjust", "close"]));
    expect((await app.inject({ method: "PUT", url: "/admin/weekly/config", headers: H(at), payload: { from_week: "2020-01-06", rewards: Array(10).fill({ money: 1, gold: 0 }) } })).statusCode).toBe(422);      // geçmişe uygulanamaz
    expect((await app.inject({ method: "PUT", url: "/admin/weekly/config", headers: H(at), payload: { from_week: "2027-02-01", rewards: Array(10).fill({ money: 150, gold: 1 }) } })).statusCode).toBe(200);
    expect((await app.inject({ method: "PUT", url: "/admin/weekly/config", headers: H(at), payload: { from_week: "2027-02-08", rewards: Array(10).fill({ money: 99999, gold: 1 }) } })).statusCode).toBe(400);
  });
});
