import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import type { FastifyInstance } from "fastify";
import * as E from "../../mobile-app/src/engine/economy";
import { sweepLeases } from "../src/leasing.js";

function pgliteDb(): Db { const p = new PGlite(); const mk = (c: any): Db => ({ query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }), exec: async (s) => { await c.exec(s); }, tx: async (fn) => c.transaction(async (t: any) => fn(mk(t))), close: async () => { await p.close(); } } as Db); return mk(p); }
let app: FastifyInstance, db: Db, clock = Date.UTC(2026, 11, 21, 10, 0, 0); 
beforeAll(async () => { db = pgliteDb(); await migrate(db); app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000, rateScale: 1000, now: () => new Date(clock) }); });
afterAll(async () => { await app.close(); });
afterAll(async () => { await app.close(); });
const H = (t: string) => ({ authorization: `Bearer ${t}` }); let n = 0;
async function player(name: string, withBiz = false) {
  const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: `dev-ls-test-${++n}-xxxxxxxx` } })).json(); const id = (JSON.parse(Buffer.from(g.token.split(".")[1], "base64url").toString()) as any).sub;
  await db.query("update users set username=$2 where id=$1", [id, name]); let s = E.newGame("S", 1); s.money = 1e6; s.xp = 1e9; let uid = ""; if (withBiz) { const r: any = E.buyBusiness(s, "cay", 34); s = r.s; uid = s.businesses[0].uid; } s.lastReal = clock;
  await db.query("insert into game_state(user_id, state, version) values ($1,$2,1)", [id, JSON.stringify(s)]); return { token: g.token as string, id, uid };
  
}
const post = (t: string, url: string, payload: any = {}) => app.inject({ method: "POST", url, headers: H(t), payload });
const get = async (t: string, url: string) => (await app.inject({ method: "GET", url, headers: H(t) })).json();
const st = async (id: string) => (await db.query<any>("select state from game_state where user_id=$1", [id])).rows[0].state;
const DAYMS = 1_800_000;
const sign = async (p: any, key: string, tier = 1, zone = "standart", sector = "cay") => { const q = await get(p.token, `/v1/lease/quote?sector=${sector}&city=34&tier=${tier}&zone=${zone}`); return { q, r: await post(p.token, "/v1/lease/sign", { key, sector, city: 34, tier, zone, accept_total: Math.round(q.total * 100) }) }; };
import { notify, scanEvents } from "../src/notify.js";
const lst = (t: string, q = "") => get(t, `/v1/notifications${q}`);
import { scanEvents as scan } from "../src/notify.js";
import { flushPush, fcmConfigured } from "../src/fcm.js";
import * as ES from "../../mobile-app/src/engine/estate";
const listN = (t: string, q = "") => get(t, `/v1/notifications${q}`);

describe("Aşama 6/10: finans/ev bildirimleri ve FCM gönderici", () => {
  it("yıllık ödeme/garaj/borç olayları sunucuda birikir, doğru ekrana bağlanır, tekrar taramada çoğalmaz", async () => {
    const a = await player("fin-a"); let s: any = await st(a.id); s.xp = 1e9; s.money = 1e12; const ok = (r: any) => r.s;
    s = ok(ES.buyHome(s, "H04", 34, "std", false)); s = ok(ES.buyCars(s, "arvena", 3, 1)); for (const x of [...s.est.homes, ...s.est.cars]) x.yp = s.day - 400; s.est.day = Math.floor(s.day) - 1; ES.estateStep(s, 3); s.day += 3;
    s.est.gar = { lvl: 2, packs: 0 }; s.est.arrears = 500; s.est.owed = [{ a: 500, d: 1, what: "x" }];
    await db.query("update game_state set state=$2 where user_id=$1", [a.id, JSON.stringify(s)]);
    const n1 = await scan(db, clock); expect(n1).toBeGreaterThanOrEqual(4);
    const l = await listN(a.token); const titles = l.rows.map((r: any) => r.title); expect(titles.some((t: string) => /Kasko ödendi/.test(t))).toBe(true); expect(titles.some((t: string) => /Konut sigortası ödendi/.test(t))).toBe(true);
    expect(titles).toContain("Garaj genişletmesi tamamlandı"); expect(titles).toContain("Ev/araç gider borcu");
    const link = (t: string) => l.rows.find((r: any) => r.title === t).link; expect(link("Garaj genişletmesi tamamlandı")).toBe("patronlar://estate"); expect(link("Ev/araç gider borcu")).toBe("patronlar://estate"); expect(l.rows.find((r: any) => /Kasko/.test(r.title)).link).toBe("patronlar://finance"); expect(l.rows.find((r: any) => /Kasko/.test(r.title)).category).toBe("finance");
    expect(await scan(db, clock)).toBe(0);                                                       // aynı gün tekrar yok
    const cnt = l.unread; await post(a.token, "/v1/notifications/read", { all: true }); expect((await listN(a.token)).unread).toBe(0); expect(cnt).toBeGreaterThan(0);
    expect((await listN(a.token, "?cat=finance")).rows.every((r: any) => r.category === "finance")).toBe(true);
  });
  it("FCM: yapılandırma yoksa hiçbir şey gönderilmez ('no_provider' kalır); sahte taşıyıcı ile queued→sent, geçersiz token silinir, hata → failed", async () => {
    expect(fcmConfigured()).toBe(false); const a = await player("fcm-a");
    await db.query("insert into push_tokens(token, user_id, platform) values ($1,$2,'android'), ($3,$2,'android')", ["tok-aaaaaaaaaaaaaaaaaaaa", a.id, "tok-bbbbbbbbbbbbbbbbbbbb"]);
    await db.query("insert into push_outbox(user_id, kind, title, body, dedup, status) values ($1,'debt','t1','b1','d1','no_provider'), ($1,'debt','t2','b2','d2','queued'), ($1,'debt','t3','b3','d3','queued')", [a.id]);
    expect(await flushPush(db)).toEqual({ sent: 0, failed: 0 }); expect((await db.query<any>("select status from push_outbox where dedup='d2'")).rows[0].status).toBe("queued");   // sağlayıcı yok: dokunulmadı
    const seen: string[] = []; const r = await flushPush(db, 50, async (m) => { seen.push(m.token + ":" + m.title); if (m.title === "t3") return "error"; return m.token.startsWith("tok-b") ? "unregistered" : "ok"; });
    expect(r).toEqual({ sent: 1, failed: 1 }); expect((await db.query<any>("select status from push_outbox where dedup='d1'")).rows[0].status).toBe("no_provider"); expect((await db.query<any>("select status from push_outbox where dedup='d2'")).rows[0].status).toBe("sent");
    expect((await db.query<any>("select token from push_tokens where user_id=$1", [a.id])).rows.map((x: any) => x.token)).toEqual(["tok-aaaaaaaaaaaaaaaaaaaa"]);
    const j = (await app.inject({ method: "GET", url: "/v1/push/status", headers: H(a.token) })).json(); expect(j.configured).toBe(false); expect(j.client_wired).toBe(false);
  });
});
