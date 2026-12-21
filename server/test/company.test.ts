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
async function player(name: string, withBiz = false) {
  const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: `dev-co-test-${++n}-xxxxxxxx` } })).json(); const id = (JSON.parse(Buffer.from(g.token.split(".")[1], "base64url").toString()) as any).sub;
  await db.query("update users set username=$2 where id=$1", [id, name]); let s = E.newGame("S", 1); s.money = 1e6; s.xp = 1e9; let uid = ""; if (withBiz) { const r: any = E.buyBusiness(s, "cay", 34); s = r.s; uid = s.businesses[0].uid; } s.lastReal = clock;
  await db.query("insert into game_state(user_id, state, version) values ($1,$2,1)", [id, JSON.stringify(s)]); return { token: g.token as string, id, uid };
}
const st = async (id: string) => (await db.query<any>("select state from game_state where user_id=$1", [id])).rows[0].state;
const post = (t: string, url: string, payload: any = {}) => app.inject({ method: "POST", url, headers: H(t), payload });

describe("Aşama 8 eksiği: ortak şirket", () => {
  it("davet → kabul (giriş bedeli kurucuya) → net kârdan pay ayrılır → tahsil; para yaratılmaz; sınırlar ve fesih", async () => {
    const F = await player("kurucu", true), P1 = await player("ortak1"), P2 = await player("ortak2"), X = await player("yabanci");
    expect((await post(F.token, "/v1/company/create", { name: "Çay Ortaklığı", biz_uid: F.uid, partners: [{ to: "ortak1", pct: 30, buy_in: 1000 }, { to: "ortak2", pct: 30, buy_in: 0 }] })).statusCode).toBe(422);       // toplam %60 > %49
    expect((await post(F.token, "/v1/company/create", { name: "Çay Ortaklığı", biz_uid: "yok", partners: [{ to: "ortak1", pct: 20, buy_in: 0 }] })).statusCode).toBe(404);
    expect((await post(F.token, "/v1/company/create", { name: "Aktarim", biz_uid: F.uid, partners: [{ to: "ortak1", pct: 1, buy_in: 900000000 }] })).statusCode).toBe(422);       // para aktarımı için kullanılamaz
    const c = (await post(F.token, "/v1/company/create", { name: "Çay Ortaklığı", biz_uid: F.uid, partners: [{ to: "ortak1", pct: 20, buy_in: 300 }, { to: "ortak2", pct: 10, buy_in: 0 }] })).json(); expect(c.id).toBeTruthy();
    expect((await post(F.token, "/v1/company/create", { name: "Ikinci", biz_uid: F.uid, partners: [{ to: "ortak1", pct: 5, buy_in: 0 }] })).statusCode).toBe(409);       // aynı işletme tek ortaklık
    expect((await post(X.token, `/v1/company/${c.id}/accept`)).statusCode).toBe(409);       // davetli değil
    const m0 = (await st(P1.id)).money, f0 = (await st(F.id)).money; expect((await post(P1.token, `/v1/company/${c.id}/accept`)).statusCode).toBe(200);
    expect(m0 - (await st(P1.id)).money).toBeCloseTo(300, 0); expect((await st(F.id)).money - f0).toBeGreaterThanOrEqual(299);       // bedel kurucuya geçti
    expect((await post(P1.token, `/v1/company/${c.id}/accept`)).statusCode).toBe(409);       // çift kabul yok
    expect((await post(P2.token, `/v1/company/${c.id}/accept`)).statusCode).toBe(200);
    // 1 gerçek gün geçer: kurucunun işletmesi kâr üretir, %20 + %10 ortaklara ayrılır
    clock += 3600_000 * 6; const before = { f: (await st(F.id)).money, p1: (await st(P1.id)).money };
    const col = (await post(P1.token, `/v1/company/${c.id}/collect`)).json(); expect(Number(col.collected)).toBeGreaterThan(0);
    const fs = await st(F.id); const acc1 = fs.coAccrued[`${c.id}:${P1.id}`], acc2 = fs.coAccrued[`${c.id}:${P2.id}`]; expect(acc1).toBe(0); expect(acc2).toBeGreaterThan(0); expect(acc2 / Number(col.collected)).toBeCloseTo(0.5, 1);       // %10 / %20
    expect((await st(P1.id)).money - before.p1).toBeCloseTo(Number(col.collected), 1);
    const again = (await post(P1.token, `/v1/company/${c.id}/collect`)).json(); expect(Number(again.collected)).toBeLessThan(Number(col.collected) / 50);       // aynı birikim ikinci kez ödenmez
    expect((await post(X.token, `/v1/company/${c.id}/collect`)).statusCode).toBe(403);
    // toplam: kurucu + ortak payları = işletmenin gerçek net kârı (para yaratma yok)
    const sold = await post(F.token, "/v1/game/cmd", { key: "sell-co-1-xxxx", type: "sell", args: { uid: F.uid } }); expect(sold.statusCode).toBeGreaterThanOrEqual(400); expect(JSON.stringify(sold.json())).toContain("Ortak");       // ortak işletme satılamaz
    // ortak ayrılır: tahsil edip çıkar, kalan payı artık birikmez; kurucu feshedebilir
    expect((await post(P2.token, `/v1/company/${c.id}/leave`)).json().note).toContain("iade edilmez");
    expect((await st(F.id)).businesses[0].co.p.map((x: any) => x.u)).toEqual([P1.id]);
    expect((await post(P1.token, `/v1/company/${c.id}/dissolve`)).statusCode).toBe(403);
    expect((await post(F.token, `/v1/company/${c.id}/dissolve`)).statusCode).toBe(200); expect((await st(F.id)).businesses[0].co).toBeUndefined();
    clock += 3600_000; const late = (await post(P1.token, `/v1/company/${c.id}/collect`)).json(); expect(Number(late.collected)).toBeGreaterThanOrEqual(0);       // fesihten sonra da kalan birikim tahsil edilebilir
    const list = (await app.inject({ method: "GET", url: "/v1/company", headers: H(P1.token) })).json().rows; expect(list.some((r: any) => r.status === "dissolved")).toBe(true);
  });
  it("ortak şirket payı net kârdan düşer: kurucunun net geliri azalır, toplam korunur (saf motor)", () => {
    let a = E.newGame("A", 1); a.xp = 1e9; a.money = 1e6; a = (E.buyBusiness(a, "cay", 34) as any).s; const b = structuredClone(a); b.businesses[0].co = { id: "7", p: [{ u: "u1", bp: 2000 }] };
    const ta = E.tick(structuredClone(a), 3600), tb = E.tick(structuredClone(b), 3600); const diff = ta.money - tb.money; const acc = tb.coAccrued!["7:u1"];
    expect(acc).toBeGreaterThan(0); expect(diff).toBeCloseTo(acc, 1);       // kurucudan düşen = ortağa biriken (yaratma/yok etme yok)
  });
});
