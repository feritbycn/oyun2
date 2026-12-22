import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import type { FastifyInstance } from "fastify";

function pgliteDb(): Db {
  const p = new PGlite();
  const mk = (c: any): Db => ({
    query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }),
    exec: async (s) => { await c.exec(s); },
    tx: (fn) => p.transaction((tx) => fn(mk(tx))),
    close: async () => { await p.close(); },
  });
  return mk(p);
}

let app: FastifyInstance;
let db: Db;
beforeAll(async () => {
  db = pgliteDb();
  const applied = await migrate(db);
  expect(applied).toEqual(["001_core.sql", "002_social_clans.sql", "003_social_game.sql", "004_clan_invites.sql", "005_bank_config.sql", "006_daily_login.sql", "007_economy.sql", "008_game_state.sql", "009_brand_franchise.sql", "010_market.sql", "011_community.sql", "012_weekly.sql", "013_clanwar.sql", "014_ads_sponsors.sql", "015_ops.sql", "016_totp.sql", "017_treasury.sql", "018_weekly_appeal.sql", "019_market_disputes.sql", "020_company.sql", "021_pcontract.sql", "022_sponsor_placement.sql", "023_bizsale.sql", "024_ipo.sql", "025_fin_ledger.sql", "026_lease.sql", "027_guarantee.sql","028_profile.sql","029_clan_econ.sql","030_billing_ads.sql","031_notify.sql"]);
  app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent" });
});
afterAll(async () => { await app.close(); await db.close(); });

async function login(device: string): Promise<string> {
  const r = await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: device } });
  expect(r.statusCode).toBe(200);
  return r.json().token;
}
const auth = (t: string) => ({ authorization: `Bearer ${t}` });

describe("oyuncu API", () => {
  it("geçersiz cihaz kimliğini reddeder", async () => {
    const r = await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: "a b" } });
    expect(r.statusCode).toBe(400);
  });
  it("token olmadan ilerleme yazılamaz", async () => {
    const r = await app.inject({ method: "PUT", url: "/v1/progress", payload: { net_worth: 1, money: 1 } });
    expect(r.statusCode).toBe(401);
  });
  it("aynı işlem iki kez gönderilince çift sayılmaz (idempotent)", async () => {
    const t = await login("device-idem-0001");
    const body = { net_worth: 100, money: 100, ledger: [{ id: "dev-1", d: 100, r: "sales_collect", b: 100 }] };
    const a = await app.inject({ method: "PUT", url: "/v1/progress", headers: auth(t), payload: body });
    const b = await app.inject({ method: "PUT", url: "/v1/progress", headers: auth(t), payload: body });
    expect(a.json().inserted).toBe(1);
    expect(b.json().inserted).toBe(0);
    const c = await db.query("select count(*)::int as n from money_ledger");
    expect(c.rows[0].n).toBe(1);
  });
  it("imkânsız servet artışı işaretlenir ve sıralamaya girmez", async () => {
    const t = await login("device-cheat-0001");
    const r = await app.inject({ method: "PUT", url: "/v1/progress", headers: auth(t), payload: { net_worth: 900000000, money: 900000000 } });
    expect(r.json().flagged).toBe(true);
    expect(r.json().validated_net_worth).toBeLessThan(3_000_000);
    const lb = await app.inject({ method: "GET", url: "/v1/leaderboard/global", headers: auth(t) });
    expect(lb.json().top.find((x: any) => x.net_worth > 100000)).toBeUndefined();
  });
  it("meşru ilerleme sıralamaya girer", async () => {
    const t = await login("device-honest-0001");
    await app.inject({ method: "PUT", url: "/v1/progress", headers: auth(t), payload: { net_worth: 800, money: 300 } });
    const lb = await app.inject({ method: "GET", url: "/v1/leaderboard/global", headers: auth(t) });
    expect(lb.json().me.net_worth).toBe(800);
    expect(lb.json().me.rank).toBeGreaterThan(0);
  });
  it("denge değerleri sunucudan gelir, doğrulama eşikleri gizli kalır", async () => {
    const t = await login("device-bal-000001");
    const r = await app.inject({ method: "GET", url: "/v1/balance", headers: auth(t) });
    expect(r.json().log_price).toBe(12);
    expect(r.json().max_income_per_second).toBeUndefined();
  });
});

describe("yönetim API", () => {
  async function admin(): Promise<string> {
    const r = await app.inject({ method: "POST", url: "/admin/login", payload: { password: "pw" } });
    expect(r.statusCode).toBe(200);
    return r.json().token;
  }
  it("yanlış parola reddedilir; oyuncu token'ı admin'e erişemez", async () => {
    const bad = await app.inject({ method: "POST", url: "/admin/login", payload: { password: "x" } });
    expect(bad.statusCode).toBe(401);
    const pt = await login("device-role-000001");
    const r = await app.inject({ method: "GET", url: "/admin/players", headers: auth(pt) });
    expect(r.statusCode).toBe(401);
  });
  it("denge güncellenir, kaydı tutulur ve istemci yeni değeri görür", async () => {
    const at = await admin();
    const cur = (await app.inject({ method: "GET", url: "/admin/balance", headers: auth(at) })).json();
    const put = await app.inject({ method: "PUT", url: "/admin/balance", headers: auth(at), payload: { ...cur, log_price: 20 } });
    expect(put.statusCode).toBe(200);
    const pt = await login("device-bal-000002");
    expect((await app.inject({ method: "GET", url: "/v1/balance", headers: auth(pt) })).json().log_price).toBe(20);
    const audit = await app.inject({ method: "GET", url: "/admin/audit", headers: auth(at) });
    expect(audit.json().some((a: any) => a.action === "balance")).toBe(true);
  });
  it("geçersiz denge değeri reddedilir", async () => {
    const at = await admin();
    const cur = (await app.inject({ method: "GET", url: "/admin/balance", headers: auth(at) })).json();
    const r = await app.inject({ method: "PUT", url: "/admin/balance", headers: auth(at), payload: { ...cur, log_price: -5 } });
    expect(r.statusCode).toBe(400);
  });
  it("yasaklı oyuncu API'ye erişemez", async () => {
    const at = await admin();
    const pt = await login("device-ban-0000001");
    const id = (await db.query("select id from users where device_id='device-ban-0000001'")).rows[0].id;
    expect((await app.inject({ method: "POST", url: `/admin/players/${id}/ban`, headers: auth(at), payload: { hours: 1 } })).statusCode).toBe(200);
    const r = await app.inject({ method: "GET", url: "/v1/progress", headers: auth(pt) });
    expect(r.statusCode).toBe(403);
  });
});

describe("şema", () => {
  it("klan başına tek lider kuralı veritabanında zorlanır", async () => {
    await db.query("insert into users(device_id) values ('u-l1'),('u-l2')");
    const us = (await db.query("select id from users where device_id in ('u-l1','u-l2')")).rows;
    const c = (await db.query("insert into clans(name, tag) values ('Test','TST') returning id")).rows[0].id;
    await db.query("insert into clan_members(clan_id,user_id,role) values ($1,$2,'leader')", [c, us[0].id]);
    await expect(db.query("insert into clan_members(clan_id,user_id,role) values ($1,$2,'leader')", [c, us[1].id])).rejects.toThrow();
  });
  it("klan kasası negatif olamaz", async () => {
    await expect(db.query("insert into clans(name, tag, treasury) values ('Neg','NEG',-5)")).rejects.toThrow();
  });
});
