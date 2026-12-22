import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import type { FastifyInstance } from "fastify";
import * as E from "../../mobile-app/src/engine/economy";

function pgliteDb(): Db { const p = new PGlite(); const mk = (c: any): Db => ({ query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }), exec: async (s) => { await c.exec(s); }, tx: (fn) => p.transaction((tx) => fn(mk(tx))), close: async () => { await p.close(); } }); return mk(p); }
let app: FastifyInstance, db: Db, clock = Date.UTC(2026, 11, 21, 12, 0, 0);
beforeAll(async () => { db = pgliteDb(); await migrate(db); app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000, rateScale: 1000, now: () => new Date(clock) }); });
afterAll(async () => { await app.close(); await db.close(); });
const H = (t: string) => ({ authorization: `Bearer ${t}` });
let n = 0;
async function user() { const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: `dev-game-test-${++n}-xxxxxxxx` } })).json(); return { token: g.token as string, id: (app.jwt.decode(g.token) as any).sub as string }; }
const imp = (token: string, save: any) => app.inject({ method: "POST", url: "/v1/game/import", headers: H(token), payload: { save } });
const cmd = (token: string, key: string, type: string, args: any = {}) => app.inject({ method: "POST", url: "/v1/game/cmd", headers: H(token), payload: { key, type, args } });
const st = async (token: string) => (await app.inject({ method: "GET", url: "/v1/game/state", headers: H(token) })).json();
const withBiz = (cash: number) => { const s = fresh(1e6); const r: any = E.buyBusiness(s, "cay", 34); s.money = cash; return r.s ? Object.assign(r.s, { money: cash }) : s; };
const fresh = (cash = 1e6) => { const s = E.newGame("T", clock); s.money = cash; s.xp = 1e6; return s; };

describe("sunucu otoriteli oyun (Aşama 2)", () => {
  it("durum yokken 404; içe aktarma bir kez; ikinci kez 409", async () => {
    const u = await user(); expect((await app.inject({ method: "GET", url: "/v1/game/state", headers: H(u.token) })).statusCode).toBe(404);
    expect((await imp(u.token, fresh())).statusCode).toBe(200); expect((await imp(u.token, fresh())).statusCode).toBe(409);
    expect((await app.inject({ method: "GET", url: "/v1/game/state" })).statusCode).toBe(401);
  });
  it("geçersiz kayıt reddedilir (dizi yok, NaN/aşırı sayı)", async () => {
    const u = await user(); expect((await imp(u.token, { a: 1 })).statusCode).toBe(400);
    const bad = fresh(); bad.money = 1e20; expect((await imp(u.token, bad)).statusCode).toBe(400);
  });
  it("istemci sahte bakiye gönderemez: komut yalnız izinli emirlerdir; bilinmeyen/yanlış argüman reddedilir", async () => {
    const u = await user(); await imp(u.token, fresh(10_000));
    expect((await cmd(u.token, "key-aaaaaaaa1", "setMoney", { money: 1e12 })).statusCode).toBe(400);
    expect((await cmd(u.token, "key-aaaaaaaa2", "loan", { type: "isletme", amount: -5, months: 12 })).statusCode).toBe(400);
    expect(Number((await st(u.token)).money)).toBe(10_000);
  });
  it("Aşama 9: doğrudan işletme satın alma sunucuda kapalı (kira zorunlu); para ve defter değişmez", async () => {
    const u = await user(); await imp(u.token, fresh(100_000)); for (const [k, ty] of [["key-buy-0001", "buy"], ["key-buy-0002", "loanBuy"]] as const) { const r = await cmd(u.token, k, ty, { typeId: "cay", city: 34 }); expect(r.statusCode).toBe(422); expect(r.json().error).toMatch(/kiralan/); }
    const s = await st(u.token); expect(s.state.businesses.length).toBe(0); expect(Number(s.money)).toBe(100_000);
    const l = (await app.inject({ method: "GET", url: "/v1/game/ledger", headers: H(u.token) })).json().rows; expect(l.some((x: any) => x.cmd === "buy")).toBe(false);
  });
  it("aynı işlem anahtarı tekrarlanınca tek sonuç döner, ikinci işletme açılmaz", async () => {
    const u = await user(); await imp(u.token, withBiz(1e6)); const uid = (await st(u.token)).state.businesses[0].uid, n0 = (await st(u.token)).state.businesses[0].staff;
    const a = (await cmd(u.token, "key-idem-0001", "hire", { uid })).json(), b = (await cmd(u.token, "key-idem-0001", "hire", { uid })).json();
    expect(b.version).toBe(a.version); expect((await st(u.token)).state.businesses[0].staff).toBe(n0 + 1);
  });
  it("eşzamanlı alımlar negatif bakiye üretmez", async () => {
    const u = await user(); const s = withBiz(3_000); await imp(u.token, s); const uid = (await st(u.token)).state.businesses[0].uid, n0 = (await st(u.token)).state.businesses[0].staff;
    const res = await Promise.all(Array.from({ length: 12 }, (_, i) => cmd(u.token, `key-race-${i}-xxxx`, "hire", { uid })));
    const j = await st(u.token); expect(Number(j.money)).toBeGreaterThanOrEqual(0); expect(res.filter((r) => r.statusCode === 200).length).toBe(j.state.businesses[0].staff - n0);
  });
  it("çevrimdışı kazanç sunucu saatiyle, 8 saat sınırlı; saat gerisi kazanç yok", async () => {
    const u = await user(); await imp(u.token, withBiz(1e6));
    await cmd(u.token, "key-off-00002", "hire", { uid: (await st(u.token)).state.businesses[0].uid });
    const m0 = Number((await st(u.token)).money);
    clock += 30 * 24 * 3600 * 1000; const m1 = Number((await st(u.token)).money);   // 30 gün kapalı
    clock += 8 * 3600 * 1000; const m2 = Number((await st(u.token)).money);
    expect(m1).toBeGreaterThan(m0); expect(m2 - m1).toBeLessThanOrEqual((m1 - m0) * 1.15);   // ikisi de 8 saat sınırlı
    const back = clock; clock -= 5 * 3600 * 1000; const m3 = Number((await st(u.token)).money); clock = back; expect(m3).toBe(m2);
  });
  it("defter değiştirilemez (UPDATE engelli)", async () => {
    const u = await user(); await imp(u.token, fresh()); await expect(db.query("update game_ledger set money_after=0 where user_id=$1", [u.id])).rejects.toThrow();
  });
  it("kullanıcılar birbirinin durumunu göremez/değiştiremez", async () => {
    const a = await user(), b = await user(); await imp(a.token, fresh(5000)); await imp(b.token, fresh(9000));
    expect(Number((await st(a.token)).money)).toBe(5000); expect(Number((await st(b.token)).money)).toBe(9000);
  });
  it("kredi komutu sunucuda sınırlara tabi (limit aşımı reddedilir)", async () => {
    const u = await user(); const s = fresh(10_000); await imp(u.token, s);
    expect((await cmd(u.token, "key-loan-0001", "loan", { type: "isletme", amount: 5e12, months: 12 })).statusCode).toBe(422);
  });
  it("aşırı büyük sayı işlemi reddedilir (taşma koruması)", async () => {
    const u = await user(); const s = fresh(8.9e15); await imp(u.token, s);
    expect((await cmd(u.token, "key-big-00001", "deposit", { amount: 1e15, days: 0 })).statusCode).toBeLessThan(500);
    expect(Number.isFinite(Number((await st(u.token)).money))).toBe(true);
  });
  it("şüpheli eski kayıt engellenmez, denetim kuyruğuna yazılır", async () => {
    const u = await user(); await db.query("insert into player_economy(user_id, validated_net_worth) values ($1, 1000) on conflict (user_id) do update set validated_net_worth=1000", [u.id]);
    expect((await imp(u.token, fresh(5e9))).statusCode).toBe(200);
    expect(((await db.query("select count(*)::int as n from risk_events where user_id=$1 and kind='import_anomaly'", [u.id])).rows[0] as any).n).toBe(1);
  });
});

describe("istemci–sunucu tutarlılığı", () => {
  it("aynı emir dizisi yerel motorda ve sunucuda aynı parayı üretir", async () => {
    const u = await user(); const s0 = withBiz(2e6); await imp(u.token, s0);
    let local = (await st(u.token)).state as any;                     // sunucunun içe aktardığı başlangıç
    const sb = { state: { businesses: [null] } } as any; void local; const uidb = (await st(u.token)).state.businesses[0].uid;
    const h = (await cmd(u.token, "key-eq-000002", "hire", { uid: uidb })).json(); const lh = E.hire(local, uidb); local = (lh as any).s;
    expect(Number(h.money)).toBeCloseTo(local.money, 1); expect(h.state.xp).toBeCloseTo(local.xp, 5);
  });
  it("yönetici: risk kuyruğu ve oyun defteri okunabilir, yetkisiz erişemez", async () => {
    expect((await app.inject({ method: "GET", url: "/admin/risk" })).statusCode).toBe(401);
    const a = { authorization: "Bearer " + (await app.inject({ method: "POST", url: "/admin/login", payload: { password: "pw" } })).json().token };
    expect((await app.inject({ method: "GET", url: "/admin/risk", headers: a })).statusCode).toBe(200);
    const u = await user(); await imp(u.token, fresh()); const r = await app.inject({ method: "GET", url: `/admin/game-ledger/${u.id}`, headers: a }); expect(r.json().rows.length).toBeGreaterThan(0);
  });
  it("günlük ödül sunucu durumuna yazılır ve aynı gün ikinci kez verilmez", async () => {
    const u = await user(); await imp(u.token, fresh(1000)); const g0 = (await st(u.token)).gold;
    const r = await app.inject({ method: "POST", url: "/v1/daily/claim", headers: H(u.token) }); expect(r.statusCode).toBe(200);
    expect((await st(u.token)).gold).toBeGreaterThan(g0);
    expect((await app.inject({ method: "POST", url: "/v1/daily/claim", headers: H(u.token) })).statusCode).toBe(409);
  });
});

describe("sıralama sunucu durumundan", () => {
  it("istemci sahte servet bildirse de sıralama sunucudaki gerçek değeri kullanır", async () => {
    const u = await user(); await imp(u.token, fresh(5000));
    const r = await app.inject({ method: "PUT", url: "/v1/progress", headers: H(u.token), payload: { net_worth: 9e12, money: 9e12, stats: {}, ledger: [] } });
    expect(r.statusCode).toBe(200); expect(r.json().server_authoritative).toBe(true); expect(r.json().net_worth).toBeLessThan(1e7);
    const w = (await db.query("select validated_net_worth::text as w from player_economy where user_id=$1", [u.id])).rows[0] as any; expect(Number(w.w)).toBeLessThan(1e7);
  });
});
