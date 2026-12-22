import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import type { FastifyInstance } from "fastify";
import * as E from "../../mobile-app/src/engine/economy";
import { sweepLeases } from "../src/leasing.js";

function pgliteDb(): Db { const p = new PGlite(); const mk = (c: any): Db => ({ query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }), exec: async (s) => { await c.exec(s); }, tx: async (fn) => c.transaction(async (t: any) => fn(mk(t))), close: async () => { await p.close(); } } as Db); return mk(p); }
let app: FastifyInstance, db: Db, clock = Date.UTC(2026, 11, 21, 10, 0, 0); let mode: "ok" | "pending" | "bad" = "ok"; const seen: string[] = [];
const verifier = { verify: async (sku: string, token: string) => mode === "bad" ? { ok: false, purchased: false } : { ok: true, purchased: mode === "ok", pending: mode === "pending", orderId: `GPA.${token.slice(14, 30)}`, sandbox: true, acknowledged: false }, acknowledge: async (_s: string, t: string) => { seen.push(t); } };
beforeAll(async () => { db = pgliteDb(); await migrate(db); app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000, rateScale: 1000, now: () => new Date(clock), ads: { mode: "debug" }, billing: { verifier, rtdnToken: "rtdn-secret-1" } }); });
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
const gold = async (id: string) => Number((await st(id)).diamonds);
const TOK = (s: string) => `purchase-token-${s}-xxxxxxxxxxxx`.replace("xxxx", s.padEnd(4, "x"));

describe("Aşama 17: Google Play Billing sunucu doğrulaması", () => {
  it("katalog fiyat içermez; doğrulanmış satın alma tek sefer altın verir; aynı token tekrar ödül vermez; başka hesap kullanamaz", async () => {
    const a = await player("alici"), b = await player("baska"); const cat = await get(a.token, "/v1/store/catalog"); expect(cat.items.map((i: any) => i.gold)).toEqual([100, 250, 500, 1000, 2500, 5000]); expect(JSON.stringify(cat)).not.toMatch(/"price"|amount|currency|"TRY"|"USD"/); expect(cat.price_source).toBe("play");
    const g0 = await gold(a.id); mode = "ok"; const r = await post(a.token, "/v1/store/verify", { sku: "gold_250", token: TOK("1") }); expect(r.statusCode).toBe(200); expect(await gold(a.id)).toBe(g0 + 250); expect(seen).toContain(TOK("1"));
    expect((await post(a.token, "/v1/store/verify", { sku: "gold_250", token: TOK("1") })).json().already).toBe(true); expect(await gold(a.id)).toBe(g0 + 250);
    expect((await post(b.token, "/v1/store/verify", { sku: "gold_250", token: TOK("1") })).statusCode).toBe(409); expect(await gold(b.id)).toBe(g0);
  });
  it("bekleyen/geçersiz ödeme altın vermez; bilinmeyen ürün reddedilir; doğrulayıcı yoksa kapalı", async () => {
    const a = await player("bekleyen"); const g0 = await gold(a.id);
    mode = "pending"; expect((await post(a.token, "/v1/store/verify", { sku: "gold_100", token: TOK("2") })).statusCode).toBe(409);
    mode = "bad"; expect((await post(a.token, "/v1/store/verify", { sku: "gold_100", token: TOK("3") })).statusCode).toBe(422); mode = "ok";
    expect((await post(a.token, "/v1/store/verify", { sku: "gold_999", token: TOK("4") })).statusCode).toBe(404); expect(await gold(a.id)).toBe(g0);
    expect(Number((await db.query<any>("select count(*) n from store_purchases where user_id=$1", [a.id])).rows[0].n)).toBe(0);
  });
  it("iade/iptal: yetkisiz çağrı reddedilir; eldeki altın düşer, kalan borç yazılır; ikinci iade etkisiz", async () => {
    const a = await player("iade"); mode = "ok"; await post(a.token, "/v1/store/verify", { sku: "gold_500", token: TOK("5") }); const g1 = await gold(a.id);
    expect((await app.inject({ method: "POST", url: "/v1/store/rtdn", payload: { purchase_token: TOK("5") } })).statusCode).toBe(403);
    await db.query("update game_state set state = jsonb_set(state,'{diamonds}','120') where user_id=$1", [a.id]);       // altının bir kısmı harcanmış
    const r = await app.inject({ method: "POST", url: "/v1/store/rtdn", headers: { "x-rtdn-token": "rtdn-secret-1" }, payload: { purchase_token: TOK("5"), reason: "iade" } }); expect(r.json()).toMatchObject({ taken: 120, debt: 380 }); expect(await gold(a.id)).toBe(0);
    expect((await app.inject({ method: "POST", url: "/v1/store/rtdn", headers: { "x-rtdn-token": "rtdn-secret-1" }, payload: { purchase_token: TOK("5") } })).json().already).toBe(true); expect(g1).toBeGreaterThan(0);
  });
  it("altın ekonomik sıralamayı etkilemez: net servet/çekirdek kâr alanı değişmez", async () => {
    const a = await player("siralama"); const before = await st(a.id); await post(a.token, "/v1/store/verify", { sku: "gold_5000", token: TOK("6") }); const after = await st(a.id);
    expect(after.money).toBe(before.money); expect(after.coreD ?? 0).toBe(before.coreD ?? 0); expect(after.core ?? 0).toBe(before.core ?? 0);
  });
});

describe("Aşama 17: ödüllü reklamla kira indirimi", () => {
  const rentCase = async (name: string) => { const p = await player(name); const q = await get(p.token, "/v1/lease/quote?sector=cay&city=34&tier=1&zone=standart"); await post(p.token, "/v1/lease/sign", { key: `sign-${name}-0001`, sector: "cay", city: 34, tier: 1, zone: "standart", accept_total: Math.round(q.total * 100) });
    await db.query("insert into lease_invoices(lease_id, month, amount_minor, due_ms) select id, 77, 100000, $2 from leases where user_id=$1", [p.id, clock + 40 * DAYMS]); return p; };
  it("%5 indirim: 1000 TL faturada 50 TL; tek fatura tek indirim (yığılmaz); tahsilat indirimli tutarla; olmayan/başkasının faturası reddedilir", async () => {
    const p = await rentCase("indirimli"); 
    const offers = await get(p.token, "/v1/ads/rent-offers"); expect(offers.pct).toBe(5); const o = offers.rows[0]; expect(o.discount).toBe(50);
    const s = (await post(p.token, "/v1/ads/start", { kind: "rent", invoice: o.id })).json(); expect(s.nonce).toBeTruthy();
    expect((await post(p.token, "/v1/ads/claim", { nonce: s.nonce })).statusCode).toBe(409);                                      // doğrulanmadan ödül yok
    expect((await post(p.token, "/v1/ads/start", { kind: "rent", invoice: o.id })).statusCode).toBe(409);                           // aynı fatura için ikinci oturum yok
    await post(p.token, "/v1/ads/debug-complete", { nonce: s.nonce }); const c = (await post(p.token, "/v1/ads/claim", { nonce: s.nonce })).json(); expect(c.discount).toBe(50);
    expect((await post(p.token, "/v1/ads/claim", { nonce: s.nonce })).json().already).toBe(true);
    expect(Number((await db.query<any>("select discount_minor d from lease_invoices where id=$1", [o.id])).rows[0].d)).toBe(5000);
    clock += 41 * DAYMS; await sweepLeases(db, clock); expect((await db.query<any>("select status from lease_invoices where id=$1", [o.id])).rows[0].status).toBe("paid"); expect(Number((await db.query<any>("select max(e.amount_minor) a from fin_entry e join fin_txn x on x.id=e.txn_id where x.category='kira' and x.idem_key like $1", [`lease-rent-%-77`])).rows[0].a)).toBe(95000);        // 1000 TL − %5
    const x = await player("yabanci"); expect((await post(x.token, "/v1/ads/start", { kind: "rent", invoice: o.id })).statusCode).toBe(404);
  });
});
