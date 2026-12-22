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
describe("Aşama 18: bildirim merkezi", () => {
  it("kayıt + okundu + sayfalama; tekrar (dedup) ikinci kez eklenmez; yalnız kendi bildirimlerin", async () => {
    const a = await player("bil-a"), b = await player("bil-b");
    for (let i = 0; i < 35; i++) await notify(db, a.id, { cat: "rent", kind: "due", title: `Kira ${i}`, body: "x", screen: "rent", id: i, dedup: `k${i}` }, clock);
    expect(await notify(db, a.id, { cat: "rent", kind: "due", title: "Kira 0", body: "x", screen: "rent", dedup: "k0" }, clock)).toBe("dup");
    const p1 = await lst(a.token); expect(p1.rows.length).toBe(30); expect(p1.unread).toBe(35); expect(p1.next).toBeTruthy(); expect(p1.rows[0].link).toMatch(/^patronlar:\/\/rent\/\d+$/);
    const p2 = await lst(a.token, `?before=${p1.next}`); expect(p2.rows.length).toBe(5);
    expect((await post(a.token, "/v1/notifications/read", { ids: [p1.rows[0].id] })).statusCode).toBe(200); expect((await lst(a.token)).unread).toBe(34);
    expect((await lst(b.token)).rows.length).toBe(0); await post(b.token, "/v1/notifications/read", { all: true }); expect((await lst(a.token)).unread).toBe(34);       // başkası okundu yapamaz
    await post(a.token, "/v1/notifications/read", { all: true }); expect((await lst(a.token, "?unread=true")).rows.length).toBe(0);
  });
  it("kategori tercihi kapalıysa kutuya düşmez; kategori filtresi; geçersiz ekran 'home'a düşer", async () => {
    const a = await player("bil-tercih"); await app.inject({ method: "PUT", url: "/v1/push/prefs", headers: H(a.token), payload: { kinds: { stock: false } } });
    expect(await notify(db, a.id, { cat: "stock", kind: "low", title: "Stok", body: "x", screen: "stock", dedup: "s1" }, clock)).toBe("off");
    await notify(db, a.id, { cat: "clan", kind: "x", title: "Klan", body: "x", screen: "bilinmeyen", dedup: "c1" }, clock);
    const l = await lst(a.token, "?cat=clan"); expect(l.rows.length).toBe(1); expect(l.rows[0].link).toBe("patronlar://home"); expect((await lst(a.token, "?cat=stock")).rows.length).toBe(0);
  });
  it("push: token yoksa gönderilmez; token + sessiz saat → 'quiet'; sağlayıcı yok → 'no_provider'; pazarlama yok", async () => {
    const a = await player("bil-push"); await notify(db, a.id, { cat: "rent", kind: "due", title: "Kira", body: "x", screen: "rent", dedup: "p0" }, clock);
    expect(Number((await db.query<any>("select count(*) n from push_outbox where user_id=$1", [a.id])).rows[0].n)).toBe(0);                  // token yok
    await post(a.token, "/v1/push/token", { token: "tok-".padEnd(30, "x"), platform: "android" }); const h = new Date(clock + 180 * 60_000).getUTCHours();
    await app.inject({ method: "PUT", url: "/v1/push/prefs", headers: H(a.token), payload: { quiet_start: h, quiet_end: (h + 2) % 24 } });
    await notify(db, a.id, { cat: "rent", kind: "due", title: "Kira 2", body: "x", screen: "rent", dedup: "p1" }, clock);
    expect((await db.query<any>("select status from push_outbox where user_id=$1 and dedup='p1'", [a.id])).rows[0].status).toBe("quiet");
    await notify(db, a.id, { cat: "rent", kind: "due", title: "Kira 3", body: "x", screen: "rent", dedup: "p2" }, clock + 5 * 3600_000); expect((await db.query<any>("select status from push_outbox where user_id=$1 and dedup='p2'", [a.id])).rows[0].status).toBe("no_provider");
    expect(Number((await db.query<any>("select count(*) n from push_outbox where kind='marketing'")).rows[0].n)).toBe(0);
  });
  it("çevrimdışı olay taraması: ödenmemiş yükümlülük ve stok bildirimi; aynı gün ikinci tarama tekrar etmez; test hesabı hariç", async () => {
    const a = await player("bil-tara"); await db.query("update game_state set state = jsonb_set(jsonb_set(state,'{unpaid}','500'),'{stock}','{\"cay\":{\"n\":0,\"cost\":1}}') where user_id=$1", [a.id]);
    const t = await player("bil-test"); await db.query("update users set is_test=true where id=$1", [t.id]); await db.query("update game_state set state = jsonb_set(state,'{unpaid}','500') where user_id=$1", [t.id]);
    expect(await scanEvents(db, clock)).toBeGreaterThanOrEqual(2); const l = await lst(a.token); expect(l.rows.map((r: any) => r.category).sort()).toEqual(["salary", "stock"]);
    const n0 = (await lst(a.token)).rows.length; await scanEvents(db, clock + 3600_000); expect((await lst(a.token)).rows.length).toBe(n0); expect((await lst(t.token)).rows.length).toBe(0);
  });
});
