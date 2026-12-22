import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import { canSee, DEFAULTS, CATEGORIES } from "../src/profile.js";
import type { FastifyInstance } from "fastify";
import * as E from "../../mobile-app/src/engine/economy";
import * as L from "../../mobile-app/src/engine/life";

function pgliteDb(): Db { const p = new PGlite(); const mk = (c: any): Db => ({ query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }), exec: async (s) => { await c.exec(s); }, tx: (fn) => p.transaction((tx) => fn(mk(tx))), close: async () => { await p.close(); } }); return mk(p); }
let app: FastifyInstance, db: Db, clock = Date.UTC(2026, 11, 22, 12, 0, 0);
beforeAll(async () => { db = pgliteDb(); await migrate(db); app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000, rateScale: 1000, now: () => new Date(clock) }); });
afterAll(async () => { await app.close(); await db.close(); });
const H = (t: string) => ({ authorization: `Bearer ${t}` });
let n = 0;
async function user(name: string) { const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: `dev-pf-test-${++n}-xxxxxxxx` } })).json(); const id = (app.jwt.decode(g.token) as any).sub as string; await db.query("update users set username=$2 where id=$1", [id, name]); return { token: g.token as string, id }; }
const call = (m: "GET" | "POST" | "PUT", t: string, url: string, payload?: any) => app.inject({ method: m, url, headers: H(t), payload });
function saveWithAssets() { let s: any = E.newGame("Z", clock); s.xp = 1e9; s.money = 9e8; for (const f of [(x: any) => L.luxBuy(x, "villa"), (x: any) => L.luxBuy(x, "yat"), (x: any) => L.luxBuy(x, "sanat"), (x: any) => L.propBuy(x, "konut", 34), (x: any) => E.buyBusiness(x, "kafe", 34)]) { const r: any = f(s); expect(r.ok, r.error).toBe(true); s = r.s; } s.bank = { loans: [], deposits: [] }; return s; }
const imp = (t: string) => call("POST", t, "/v1/game/import", { save: saveWithAssets() });

describe("Aşama 13/20: görünürlük kararı (saf)", () => {
  it("me yalnız kendisi; friends kendisi+arkadaş; clan kendisi+klan; public herkes; varsayılanlar güvenli", () => {
    expect(canSee("me", "self")).toBe(true); for (const r of ["friend", "clan", "other"] as const) expect(canSee("me", r)).toBe(false);
    expect(canSee("friends", "friend")).toBe(true); expect(canSee("friends", "clan")).toBe(false); expect(canSee("friends", "other")).toBe(false);
    expect(canSee("clan", "clan")).toBe(true); expect(canSee("clan", "friend")).toBe(false); for (const r of ["self", "friend", "clan", "other"] as const) expect(canSee("public", r)).toBe(true);
    expect(DEFAULTS.wealth).toBe("me"); expect(CATEGORIES.length).toBe(8);
  });
});

describe("Aşama 13/20: profil API erişim denetimi", () => {
  it("yetkisiz çağrı 401; geçersiz kimlik 400; olmayan oyuncu 404", async () => {
    const a = await user("pfA"); expect((await app.inject({ method: "GET", url: `/v1/players/${a.id}/profile` })).statusCode).toBe(401);
    expect((await call("GET", a.token, "/v1/players/xyz/profile")).statusCode).toBe(400); expect((await call("GET", a.token, "/v1/players/00000000-0000-4000-8000-000000000000/profile")).statusCode).toBe(404);
  });
  it("yabancı: varsayılanda public kategoriler görünür, friends/me kategorileri yanıta HİÇ girmez; bakiye/borç alanı yok", async () => {
    const o = await user("pfOwner"), x = await user("pfStranger"); await imp(o.token); const r = await call("GET", x.token, `/v1/players/${o.id}/profile`); expect(r.statusCode).toBe(200); const j = r.json(), txt = r.body;
    expect(j.relation).toBe("other"); expect(j.homes.map((h: any) => h.id)).toEqual(["villa"]); expect(j.vehicles.map((h: any) => h.id)).toEqual(["yat"]); expect(j.businesses.length).toBe(1);
    expect(j.estates).toBeUndefined(); expect(j.investments).toBeUndefined(); expect(j.wealth).toBeUndefined(); expect(j.hidden).toEqual(expect.arrayContaining(["estates", "wealth"]));
    for (const k of ["money", "bank", "loans", "debt", "balance", "diamonds", "ledger"]) expect(txt.toLowerCase()).not.toContain(`"${k}"`);
    expect(r.headers["cache-control"]).toContain("no-store");
  });
  it("arkadaş friends kategorisini görür, yabancı görmez; kendi profilinde hepsi + gizlilik ayarları", async () => {
    const o = await user("pfOwner2"), f = await user("pfFriend"), x = await user("pfStr2"); await imp(o.token);
    await call("POST", f.token, "/v1/friends/request", { user_id: o.id }); expect((await call("POST", o.token, `/v1/friends/${f.id}/accept`)).statusCode).toBe(200);
    const jf = (await call("GET", f.token, `/v1/players/${o.id}/profile`)).json(); expect(jf.relation).toBe("friend"); expect(jf.estates.length).toBe(1); expect(jf.wealth).toBeUndefined();
    expect((await call("GET", x.token, `/v1/players/${o.id}/profile`)).json().estates).toBeUndefined();
    const js = (await call("GET", o.token, `/v1/players/${o.id}/profile`)).json(); expect(js.relation).toBe("self"); expect(js.estates.length).toBe(1); expect(js.privacy.wealth).toBe("me");
  });
  it("tercih değişince API anında uyar: wealth 'public' → yabancı doğrulanmış serveti görür; 'me' → kaybolur; geçersiz değer reddedilir", async () => {
    const o = await user("pfOwner3"), x = await user("pfStr3"); await imp(o.token);
    expect((await call("PUT", o.token, "/v1/me/privacy", { category: "wealth", level: "public" })).statusCode).toBe(200); const a = (await call("GET", x.token, `/v1/players/${o.id}/profile`)).json(); expect(a.wealth.net).toBeGreaterThan(0); expect(Object.keys(a.wealth)).toEqual(["net"]);
    await call("PUT", o.token, "/v1/me/privacy", { category: "wealth", level: "me" }); expect((await call("GET", x.token, `/v1/players/${o.id}/profile`)).json().wealth).toBeUndefined();
    expect((await call("PUT", o.token, "/v1/me/privacy", { category: "wealth", level: "x" })).statusCode).toBe(400); expect((await call("PUT", o.token, "/v1/me/privacy", { category: "balance", level: "public" })).statusCode).toBe(400);
    await call("PUT", o.token, "/v1/me/privacy", { category: "businesses", level: "me" }); expect((await call("GET", x.token, `/v1/players/${o.id}/profile`)).json().businesses).toBeUndefined();
  });
  it("başkasının gizliliğini değiştiremezsin (PUT yalnız kendi satırına yazar)", async () => {
    const o = await user("pfOwner4"), x = await user("pfStr4"); await imp(o.token); await call("PUT", x.token, "/v1/me/privacy", { category: "vehicles", level: "me" });
    expect((await call("GET", x.token, `/v1/players/${o.id}/profile`)).json().vehicles.length).toBe(1);
  });
  it("engellenen taraf profile bakamaz (404, varlık ifşa edilmez); lider tablosu satırlarında oyuncu kimliği vardır", async () => {
    const o = await user("pfOwner5"), x = await user("pfStr5"); await imp(o.token); await db.query("insert into cm_blocks(user_id, blocked_id) values ($1,$2)", [o.id, x.id]);
    expect((await call("GET", x.token, `/v1/players/${o.id}/profile`)).statusCode).toBe(404); expect((await call("GET", o.token, `/v1/players/${x.id}/profile`)).statusCode).toBe(404);
    const lb = (await call("GET", o.token, "/v1/leaderboard?scope=all")).json(); for (const r of lb.top) expect(typeof r.id).toBe("string");
  });
  it("oyun durumu olmayan oyuncu: profil açılır, varlık alanları yok (çökme yok)", async () => {
    const o = await user("pfEmpty"), x = await user("pfStr6"); const r = await call("GET", x.token, `/v1/players/${o.id}/profile`); expect(r.statusCode).toBe(200); expect(r.json().homes).toBeUndefined();
  });
  it("hediye/transfer komutu ve rotası yok", async () => {
    const { COMMANDS } = await import("../src/game.js"); expect(Object.keys(COMMANDS).filter((k) => /gift|hediye|sendMoney|transferTo|sendGold|giftCar/i.test(k))).toEqual([]);
    const a = await user("pfGift"); for (const u of ["/v1/gift", "/v1/transfer", "/v1/friends/gift"]) expect((await call("POST", a.token, u, {})).statusCode).toBe(404);
  });
});

describe("Aşama 3/10: modern profil — vitrin, başlık", () => {
  it("favori araç/ev vitrini görselli döner; gizlenince hiç gelmez; bakiye/borç sızmaz; kendi başlığı klan ve haftalık sıra verir", async () => {
    const ES = await import("../../mobile-app/src/engine/estate");
    let s: any = saveWithAssets(); const ok = (r: any) => { expect(r.ok, r.error).toBe(true); return r.s; };
    s = ok(ES.buyHome(s, "H03", 34, "std", false)); s = ok(ES.buyCars(s, "arvena", 2, 2)); const e = ES.est(s); s = ok(ES.setFavCar(s, e.cars[1].id)); s = ok(ES.setFavHome(s, e.homes[0].id));
    const o = await user("pfShow"), x = await user("pfViewer"); expect((await call("POST", o.token, "/v1/game/import", { save: s })).statusCode).toBe(200);
    const j = (await call("GET", x.token, `/v1/players/${o.id}/profile`)).json(); expect(j.showcase.car.img).toMatch(/^assets\/cars\/arvena_2\.png$/); expect(j.showcase.car.id).toBe(`C${e.cars[1].id}`); expect(j.showcase.home.img).toMatch(/^assets\/houses\//);
    expect(JSON.stringify(j)).not.toMatch(/"money"|"debt"|"arrears"|"balance"/);
    await call("PUT", o.token, "/v1/me/privacy", { category: "vehicles", level: "me" }); const k = (await call("GET", x.token, `/v1/players/${o.id}/profile`)).json(); expect(k.showcase.car).toBeNull(); expect(k.vehicles).toBeUndefined(); expect(k.showcase.home).not.toBeNull();
    const h = (await call("GET", o.token, "/v1/me/header")).json(); expect(h.id).toBe(o.id); expect(h.clan).toBeNull(); expect(h).toHaveProperty("weekly_rank"); expect((await app.inject({ method: "GET", url: "/v1/me/header" })).statusCode).toBe(401);
  });
});
