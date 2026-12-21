import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import crypto from "node:crypto";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import type { FastifyInstance } from "fastify";
import * as E from "../../mobile-app/src/engine/economy";
import { verifySsv } from "../src/ads.js";

function pgliteDb(): Db { const p = new PGlite(); const mk = (c: any): Db => ({ query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }), exec: async (s) => { await c.exec(s); }, tx: async (fn) => c.transaction(async (t: any) => fn(mk(t))), close: async () => { await p.close(); } } as Db); return mk(p); }
const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const pem = publicKey.export({ type: "spki", format: "pem" }) as string;
const sign = (msg: string) => crypto.sign("SHA256", Buffer.from(msg), privateKey).toString("base64url");
let admob: FastifyInstance, dbg: FastifyInstance, off: FastifyInstance, db: Db, clock = Date.UTC(2026, 11, 21, 12, 0, 0);
const base = (m: any) => ({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000, rateScale: 1000, now: () => new Date(clock), ads: m });
beforeAll(async () => { db = pgliteDb(); await migrate(db); admob = await buildApp(base({ mode: "admob", keys: async () => [{ keyId: 1234, pem }] })); dbg = await buildApp(base({ mode: "debug" })); off = await buildApp(base({ mode: "off" })); });
afterAll(async () => { await admob.close(); await dbg.close(); await off.close(); await db.close(); });
const H = (t: string) => ({ authorization: `Bearer ${t}` });
let n = 0;
async function player() { const g = (await admob.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: `dev-ad-test-${++n}-xxxxxxxx` } })).json(); const id = (JSON.parse(Buffer.from(g.token.split(".")[1], "base64url").toString()) as any).sub;
  const s = E.newGame("A", clock); s.money = 1000; s.lastReal = clock; await db.query("insert into game_state(user_id, state, version) values ($1,$2,1)", [id, JSON.stringify(s)]); return { token: g.token as string, id }; }
const post = (a: FastifyInstance, t: string, url: string, payload: any = {}) => a.inject({ method: "POST", url, headers: H(t), payload });
const money = async (id: string) => Number((await db.query<any>("select state->>'money' m from game_state where user_id=$1", [id])).rows[0].m);
const ssvUrl = (uid: string, nonce: string, tx: string, tamper = false) => { const q = `ad_network=5450213213286189855&ad_unit=123&custom_data=${nonce}&reward_amount=1&reward_item=coin&timestamp=${clock}&transaction_id=${tx}&user_id=${uid}`; const sig = sign(q); return `/v1/ads/ssv?${tamper ? q.replace("reward_amount=1", "reward_amount=999") : q}&signature=${sig}&key_id=1234`; };

describe("reklam: sağlayıcı yok → ödül yok", () => {
  it("off modunda başlatılamaz, doğrudan ad komutu artık yok, durum açık yazar", async () => {
    const p = await player(); expect((await post(off, p.token, "/v1/ads/start", { kind: "cash" })).statusCode).toBe(503);
    expect((await off.inject({ method: "GET", url: "/v1/ads/status", headers: H(p.token) })).json()).toMatchObject({ provider: "off", available: false });
    for (const t of ["adReward", "adGold", "adBoost"]) expect((await post(off, p.token, "/v1/game/cmd", { key: "ad-key-123456", type: t, args: {} })).statusCode).toBe(400);      // unknown_command
    expect(await money(p.id)).toBe(1000); expect((await off.inject({ method: "GET", url: "/v1/store/status", headers: H(p.token) })).json().billing).toBe("off");
    expect((await post(off, p.token, "/v1/store/verify", {})).statusCode).toBe(503);
  });
});
describe("AdMob SSV akışı", () => {
  it("imza doğrulama (saf): doğru imza geçer, değiştirilmiş sorgu ve yanlış anahtar reddedilir", () => {
    const q = "ad_network=1&custom_data=abc&transaction_id=t1&user_id=u"; expect(verifySsv(`${q}&signature=${sign(q)}&key_id=1234`, [{ keyId: 1234, pem }]).ok).toBe(true);
    expect(verifySsv(`${q}x&signature=${sign(q)}&key_id=1234`, [{ keyId: 1234, pem }]).ok).toBe(false); expect(verifySsv(`${q}&signature=${sign(q)}&key_id=9`, [{ keyId: 1234, pem }]).ok).toBe(false);
    const other = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" }); expect(verifySsv(`${q}&signature=${sign(q)}&key_id=1234`, [{ keyId: 1234, pem: other.publicKey.export({ type: "spki", format: "pem" }) as string }]).ok).toBe(false);
  });
  it("başlat → doğrulanmadan ödül yok → SSV → ödül tek sefer; tekrar/replay/iptal/sahte imza", async () => {
    const p = await player(), s1 = (await post(admob, p.token, "/v1/ads/start", { kind: "cash" })).json(); expect(s1.nonce).toBeTruthy(); expect(s1.user_id).toBe(p.id);
    expect((await post(admob, p.token, "/v1/ads/claim", { nonce: s1.nonce })).statusCode).toBe(409); expect(await money(p.id)).toBe(1000);        // izleme tamamlanmadı: ödül yok
    expect((await admob.inject({ method: "GET", url: ssvUrl(p.id, s1.nonce, "tx-1", true) })).statusCode).toBe(403);                                    // sahte imza
    expect((await admob.inject({ method: "GET", url: ssvUrl(p.id, s1.nonce, "tx-1") })).statusCode).toBe(200); expect((await admob.inject({ method: "GET", url: ssvUrl(p.id, s1.nonce, "tx-1") })).statusCode).toBe(200);   // aynı bildirim tekrar → yine tek ödül
    const c = await post(admob, p.token, "/v1/ads/claim", { nonce: s1.nonce }); expect(c.statusCode).toBe(200); expect(await money(p.id)).toBeCloseTo(1000 + E.AD_CASH, 0);
    expect((await post(admob, p.token, "/v1/ads/claim", { nonce: s1.nonce })).json().already).toBe(true); expect(await money(p.id)).toBeCloseTo(1000 + E.AD_CASH, 0);      // ikinci ödül yok
    const other = await player(), so = (await post(admob, other.token, "/v1/ads/start", { kind: "gold" })).json(); expect((await admob.inject({ method: "GET", url: ssvUrl(p.id, so.nonce, "tx-2") })).statusCode).toBe(404);   // başkasının oturumu
    expect((await admob.inject({ method: "GET", url: ssvUrl(other.id, so.nonce, "tx-1") })).statusCode).toBe(409);                    // başka oturumda kullanılmış işlem kimliği (replay)
    await post(admob, other.token, "/v1/ads/cancel", { nonce: so.nonce }); expect((await admob.inject({ method: "GET", url: ssvUrl(other.id, so.nonce, "tx-3") })).statusCode).toBe(409); expect((await post(admob, other.token, "/v1/ads/claim", { nonce: so.nonce })).statusCode).toBe(409);       // iptal edilen oturum ödül vermez
  });
  it("günlük ortak limit (6) ve bekleme (45 sn) sunucuda; debug modu ayrı ve etiketli", async () => {
    const p = await player(); let ok = 0;
    for (let i = 0; i < 8; i++) { const r = await post(admob, p.token, "/v1/ads/start", { kind: "cash" }); if (r.statusCode !== 200) { if (i > 0) expect(r.statusCode).toBe(429); clock += 46_000; continue; }
      const nn = r.json().nonce; await admob.inject({ method: "GET", url: ssvUrl(p.id, nn, `lim-${n}-${i}`) }); if ((await post(admob, p.token, "/v1/ads/claim", { nonce: nn })).statusCode === 200) ok++; clock += 46_000; }
    expect(ok).toBe(E.AD.dailyLimit);
    const q = await player(), st = (await post(dbg, q.token, "/v1/ads/start", { kind: "cash" })).json(); expect(st.mode).toBe("debug"); expect((await dbg.inject({ method: "GET", url: "/v1/ads/status", headers: H(q.token) })).json().label).toMatch(/TEST/);
    expect((await post(admob, q.token, "/v1/ads/debug-complete", { nonce: st.nonce })).statusCode).toBe(404);          // üretim modunda debug yok
    expect((await post(dbg, q.token, "/v1/ads/claim", { nonce: st.nonce })).statusCode).toBe(409); expect((await post(dbg, q.token, "/v1/ads/debug-complete", { nonce: st.nonce })).statusCode).toBe(200);
    expect((await post(dbg, q.token, "/v1/ads/claim", { nonce: st.nonce })).json().mode).toBe("debug");
  });
  it("reklam ödülü haftalık/klan puanı yaratmaz (core sayacı değişmez)", async () => {
    const p = await player(), s = (await post(admob, p.token, "/v1/ads/start", { kind: "gold" })).json(); await admob.inject({ method: "GET", url: ssvUrl(p.id, s.nonce, "tx-core") }); const before = (await db.query<any>("select state->>'core' c from game_state where user_id=$1", [p.id])).rows[0].c;
    await post(admob, p.token, "/v1/ads/claim", { nonce: s.nonce }); expect((await db.query<any>("select state->>'core' c from game_state where user_id=$1", [p.id])).rows[0].c).toBe(before);
    expect(Number((await db.query<any>("select state->>'diamonds' d from game_state where user_id=$1", [p.id])).rows[0].d)).toBe(E.newGame("A", 1).diamonds + E.AD_GOLD);
    expect((await db.query<any>("select count(*) c from game_ledger where kind='ad' and user_id=$1", [p.id])).rows[0].c).toBeTruthy();
  });
});
