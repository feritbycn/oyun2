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
let app: FastifyInstance, db: Db, admin = "";
beforeAll(async () => {
  db = pgliteDb(); await migrate(db);
  app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000 });
  admin = (await app.inject({ method: "POST", url: "/admin/login", payload: { password: "pw" } })).json().token;
});
afterAll(async () => { await app.close(); await db.close(); });

const H = (t: string) => ({ authorization: `Bearer ${t}` });
async function guest(device: string) {
  const r = await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: device } });
  const token = r.json().token as string;
  const id = (app.jwt.decode(token) as any).sub as string;
  return { token, id };
}
const call = (m: string, url: string, token: string, payload?: unknown) => app.inject({ method: m as any, url, headers: H(token), payload: payload as any });
async function progress(token: string, nw: number, money = nw) {
  return call("PUT", "/v1/progress", token, { net_worth: nw, money, stats: {}, ledger: [] });
}

describe("CORS", () => {
  it("farklı kökenden gelen ön kontrol (preflight) kabul edilir", async () => {
    const r = await app.inject({ method: "OPTIONS", url: "/v1/leaderboard", headers: { origin: "http://localhost", "access-control-request-method": "PUT", "access-control-request-headers": "authorization,content-type" } });
    expect(r.statusCode).toBeLessThan(300);
    expect(r.headers["access-control-allow-origin"]).toBeTruthy();
    expect(String(r.headers["access-control-allow-headers"]).toLowerCase()).toContain("authorization");
  });
});
describe("hesap aktarma ve bulut kayıt", () => {
  it("kod ile yeni cihaza taşınır, kod tek kullanımlık, kayıt gelir", async () => {
    const a = await guest("device-aaaaaaaa");
    await call("PUT", "/v1/profile", a.token, { name: "Ferit" });
    await call("PUT", "/v1/cloud-save", a.token, { data: { money: 123, businesses: [] } });
    const code = (await call("POST", "/v1/account/transfer-code", a.token)).json().code as string;
    expect(code).toHaveLength(8);
    const t = await app.inject({ method: "POST", url: "/v1/auth/transfer", payload: { code, device_id: "device-bbbbbbbb" } });
    expect(t.statusCode).toBe(200);
    expect(t.json().name).toBe("Ferit"); expect(t.json().has_cloud_save).toBe(true);
    const sub = (app.jwt.decode(t.json().token) as any).sub;
    expect(sub).toBe(a.id);
    const save = await call("GET", "/v1/cloud-save", t.json().token);
    expect(save.json().data.money).toBe(123);
    const again = await app.inject({ method: "POST", url: "/v1/auth/transfer", payload: { code, device_id: "device-cccccccc" } });
    expect(again.statusCode).toBe(400);
    // eski cihaz artık yeni bir hesap alır
    const old = await guest("device-aaaaaaaa");
    expect(old.id).not.toBe(a.id);
  });
  it("yanlış kod reddedilir", async () => {
    const r = await app.inject({ method: "POST", url: "/v1/auth/transfer", payload: { code: "ZZZZZZZZ", device_id: "device-dddddddd" } });
    expect(r.statusCode).toBe(400);
  });
});

describe("yönetici para yüklemesi", () => {
  it("yükleme bir kez alınır, defter ve bakiye güncellenir, denetim kaydı düşer", async () => {
    const p = await guest("device-grant-1");
    await progress(p.token, 1000);
    const g = await app.inject({ method: "POST", url: `/admin/players/${p.id}/grant`, headers: H(admin), payload: { amount: 50000, note: "test" } });
    expect(g.statusCode).toBe(200);
    const pend = (await call("GET", "/v1/grants/pending", p.token)).json();
    expect(pend).toHaveLength(1);
    const c = await call("POST", `/v1/grants/${pend[0].id}/claim`, p.token);
    expect(c.json().amount).toBe(50000);
    expect((await call("POST", `/v1/grants/${pend[0].id}/claim`, p.token)).statusCode).toBe(404);
    const eco = (await call("GET", "/v1/progress", p.token)).json();
    expect(Number(eco.money)).toBe(51000);
    const d = (await app.inject({ method: "GET", url: `/admin/players/${p.id}/detail`, headers: H(admin) })).json();
    expect(d.ledger.some((l: any) => l.reason === "admin_grant")).toBe(true);
    expect(d.grants[0].claimed_at).toBeTruthy();
    const aud = (await app.inject({ method: "GET", url: "/admin/audit", headers: H(admin) })).json();
    expect(aud.some((a: any) => a.action === "grant")).toBe(true);
  });
  it("yönetici olmadan yüklenemez, başkasının yüklemesi alınamaz", async () => {
    const a = await guest("device-grant-2"), b = await guest("device-grant-3");
    expect((await app.inject({ method: "POST", url: `/admin/players/${a.id}/grant`, headers: H(a.token), payload: { amount: 5 } })).statusCode).toBeGreaterThanOrEqual(401);
    await app.inject({ method: "POST", url: `/admin/players/${a.id}/grant`, headers: H(admin), payload: { amount: 10 } });
    const gid = (await call("GET", "/v1/grants/pending", a.token)).json()[0].id;
    expect((await call("POST", `/v1/grants/${gid}/claim`, b.token)).statusCode).toBe(404);
  });
});

describe("klanlar", () => {
  it("kurma, katılma, ayrılma, atma, günlük ve yetki kuralları", async () => {
    const L = await guest("device-clan-lead"), M = await guest("device-clan-mem1"), N = await guest("device-clan-mem2");
    await call("PUT", "/v1/profile", L.token, { name: "Lider" }); await call("PUT", "/v1/profile", M.token, { name: "Uye Bir" });
    await progress(L.token, 5000); await progress(M.token, 3000); await progress(N.token, 100);
    const bad = await call("POST", "/v1/clans", L.token, { name: "ab", tag: "x" });
    expect(bad.statusCode).toBe(400);
    const cr = await call("POST", "/v1/clans", L.token, { name: "Demir Yumruk", tag: "dmr", emblem: "crown", banner_color: "#aa3300", cover: "harbor", join_mode: "open", min_net_worth: 1000 });
    expect(cr.statusCode).toBe(200); const cid = cr.json().id;
    expect((await call("POST", "/v1/clans", M.token, { name: "Demir Yumruk", tag: "XYZ" })).statusCode).toBe(409); // ad alınmış
    expect((await call("POST", `/v1/clans/${cid}/join`, N.token)).statusCode).toBe(403); // servet şartı
    expect((await call("POST", `/v1/clans/${cid}/join`, M.token)).json().status).toBe("joined");
    expect((await call("POST", `/v1/clans/${cid}/join`, M.token)).statusCode).toBe(409);
    const info = (await call("GET", `/v1/clans/${cid}`, L.token)).json();
    expect(info.members.map((m: any) => m.role)).toEqual(["leader", "member"]);
    expect(info.emblem).toBe("crown"); expect(info.cover).toBe("harbor"); expect(info.total_worth).toBe(8000);
    // para bilgisi: yetkili görür, sıradan üye ve dışarıdan biri görmez
    const asMember = (await call("GET", `/v1/clans/${cid}`, M.token)).json(); expect(asMember.total_worth).toBeNull(); expect(asMember.members.every((x: any) => x.net_worth === null)).toBe(true);
    const asOutsider = (await call("GET", `/v1/clans/${cid}`, N.token)).json(); expect(asOutsider.total_worth).toBeNull(); expect(asOutsider.rank).toBeGreaterThan(0);
    const listed = (await call("GET", "/v1/clans?q=DMR", N.token)).json(); expect(listed[0].name).toBe("Demir Yumruk"); expect(listed[0].total_worth).toBeUndefined(); expect(listed[0].members).toBe(2); expect(listed[0].rank).toBeGreaterThan(0);
    expect((await call("GET", "/v1/clans?q=demir", N.token)).json().length).toBe(1);
    // üye yönetemez
    expect((await call("PUT", "/v1/clans/mine", M.token, { description: "x" })).statusCode).toBe(403);
    expect((await call("POST", "/v1/clans/kick", M.token, { user_id: L.id })).statusCode).toBe(403);
    // lider ayrılamaz (üye varken)
    expect((await call("POST", "/v1/clans/leave", L.token)).statusCode).toBe(409);
    // lider yükseltir ve atar
    expect((await call("POST", "/v1/clans/promote", L.token, { user_id: M.id, role: "deputy" })).statusCode).toBe(200);
    expect((await call("POST", "/v1/clans/kick", L.token, { user_id: M.id })).statusCode).toBe(200);
    expect((await call("POST", `/v1/clans/${cid}/join`, M.token)).statusCode).toBe(200);
    expect((await call("POST", "/v1/clans/leave", M.token)).statusCode).toBe(200);
    // yönetici günlüğü katılma/çıkma/atma kayıtlarını gösterir
    const log = (await app.inject({ method: "GET", url: "/admin/clan-log", headers: H(admin) })).json();
    const kinds = log.map((x: any) => x.kind);
    for (const k of ["create", "join", "role", "kick", "leave"]) expect(kinds).toContain(k);
    const det = (await app.inject({ method: "GET", url: `/admin/players/${M.id}/detail`, headers: H(admin) })).json();
    expect(det.clan_log.length).toBeGreaterThanOrEqual(3);
  });
  it("başvuru ile katılım kabul/ret", async () => {
    const L = await guest("device-app-lead"), A = await guest("device-app-user");
    const cid = (await call("POST", "/v1/clans", L.token, { name: "Basvuru Klani", tag: "BSV", join_mode: "application" })).json().id;
    expect((await call("POST", `/v1/clans/${cid}/join`, A.token)).json().status).toBe("applied");
    const apps = (await call("GET", "/v1/clans/mine/applications", L.token)).json();
    expect(apps).toHaveLength(1);
    expect((await call("POST", `/v1/clans/applications/${apps[0].id}/accept`, A.token)).statusCode).toBe(403);
    expect((await call("POST", `/v1/clans/applications/${apps[0].id}/accept`, L.token)).statusCode).toBe(200);
    expect((await call("GET", `/v1/clans/${cid}`, L.token)).json().members).toHaveLength(2);
  });
});

describe("sıralamalar", () => {
  it("genel / günlük / aylık, lig filtresi ve klan sıralaması", async () => {
    const a = await guest("device-lb-a"), b = await guest("device-lb-b"), c = await guest("device-lb-c");
    await call("PUT", "/v1/profile", a.token, { name: "Alfa" }); await call("PUT", "/v1/profile", b.token, { name: "Beta" });
    // dönem başı anlık görüntü ilk senkronda alınır
    await progress(a.token, 60000); await progress(b.token, 70000); await progress(c.token, 20_000);
    await progress(a.token, 65000);   // günlük +5000
    await progress(b.token, 70500);   // günlük +500
    const all = (await call("GET", "/v1/leaderboard?scope=all", a.token)).json();
    const names = all.top.map((x: any) => x.name);
    expect(names.indexOf("Beta")).toBeLessThan(names.indexOf("Alfa"));
    const daily = (await call("GET", "/v1/leaderboard?scope=daily", a.token)).json();
    const dn = daily.top.map((x: any) => x.name);
    expect(dn.indexOf("Alfa")).toBeLessThan(dn.indexOf("Beta"));
    expect(daily.me.value).toBe(5000);
    expect((await call("GET", "/v1/leaderboard?scope=monthly", a.token)).json().me.value).toBe(5000);
    // lig 4 (Tüccar 50.000–99.999): c (20.000) görünmez
    const l4 = (await call("GET", "/v1/leaderboard?scope=all&league=4", a.token)).json();
    expect(l4.top.every((x: any) => x.net_worth >= 50_000 && x.net_worth < 100_000)).toBe(true);
    expect(l4.top.some((x: any) => x.name === "Alfa")).toBe(true);
    const cr = await call("POST", "/v1/clans", a.token, { name: "Alfa Klan", tag: "ALF" });
    expect(cr.statusCode).toBe(200);
    const cr2 = await call("GET", "/v1/clans/ranking?scope=all", a.token);
    expect(cr2.json().top.some((x: any) => x.tag === "ALF")).toBe(true);
    expect(cr2.json().my_clan_id).toBe(cr.json().id);
  });
  it("gelir hızı aşılırsa işaretlenir ve sıralamadan düşer", async () => {
    const h = await guest("device-cheater-1");
    await progress(h.token, 1000);
    const r = await progress(h.token, 9_000_000_000);
    expect(r.json().flagged).toBe(true);
    const board = (await call("GET", "/v1/leaderboard?scope=all", h.token)).json();
    expect(board.top.some((x: any) => x.me)).toBe(false);
  });
});

describe("klan kodu ve davet", () => {
  it("davet kodu ile kapalı klana katılım, kod yenilenince eski kod geçersiz; yetkisiz kod üretemez", async () => {
    const L = await guest("device-inv-lead"), A = await guest("device-inv-a"), B = await guest("device-inv-b");
    const cid = (await call("POST", "/v1/clans", L.token, { name: "Kapali Klan", tag: "KPL", join_mode: "closed" })).json().id;
    expect((await call("POST", `/v1/clans/${cid}/join`, A.token)).statusCode).toBe(403);
    expect((await call("POST", "/v1/clans/mine/invite-code", A.token)).statusCode).toBe(403);
    const code1 = (await call("POST", "/v1/clans/mine/invite-code", L.token)).json().code as string;
    const code2 = (await call("POST", "/v1/clans/mine/invite-code", L.token)).json().code as string;
    expect((await call("POST", "/v1/clans/join-code", A.token, { code: code1 })).statusCode).toBe(404);
    expect((await call("POST", "/v1/clans/join-code", A.token, { code: code2 })).json().status).toBe("joined");
    expect((await call("POST", "/v1/clans/join-code", A.token, { code: code2 })).statusCode).toBe(409);
    void B;
  });
  it("oyuncu koduyla davet: davet edilen kabul eder; yetkisiz davet edemez", async () => {
    const L = await guest("device-inv2-lead"), P = await guest("device-inv2-p"), X = await guest("device-inv2-x");
    await call("POST", "/v1/clans", L.token, { name: "Davet Klani", tag: "DVT" });
    const pc = (await call("GET", "/v1/me/code", P.token)).json().code as string;
    expect(pc).toHaveLength(6); expect((await call("GET", "/v1/me/code", P.token)).json().code).toBe(pc);
    expect((await call("POST", "/v1/clans/invite", X.token, { player_code: pc })).statusCode).toBe(403);
    expect((await call("POST", "/v1/clans/invite", L.token, { player_code: "ZZZZZZ" })).statusCode).toBe(404);
    expect((await call("POST", "/v1/clans/invite", L.token, { player_code: pc })).statusCode).toBe(200);
    expect((await call("POST", "/v1/clans/invite", L.token, { player_code: pc })).statusCode).toBe(409);
    const inv = (await call("GET", "/v1/invites", P.token)).json(); expect(inv).toHaveLength(1); expect(inv[0].tag).toBe("DVT");
    expect((await call("POST", `/v1/invites/${inv[0].id}/accept`, X.token)).statusCode).toBe(404);
    expect((await call("POST", `/v1/invites/${inv[0].id}/accept`, P.token)).statusCode).toBe(200);
    expect((await call("GET", "/v1/invites", P.token)).json()).toHaveLength(0);
  });
  it("klan sıralamasında para yalnızca kendi klanının yetkilisine görünür", async () => {
    const L = await guest("device-rk-lead"), O = await guest("device-rk-out");
    await progress(L.token, 9000);
    await call("POST", "/v1/clans", L.token, { name: "Gizli Kasa", tag: "GZL" });
    const mine = (await call("GET", "/v1/clans/ranking?scope=all", L.token)).json().top.find((c: any) => c.tag === "GZL");
    const other = (await call("GET", "/v1/clans/ranking?scope=all", O.token)).json().top.find((c: any) => c.tag === "GZL");
    expect(mine.value).toBe(9000); expect(other.value).toBeNull(); expect(other.members).toBe(1); expect(other.rank).toBeGreaterThan(0);
  });
  it("banka ayarı: yönetici kaydeder, herkes okur, yönetici dışı yazamaz", async () => {
    expect((await app.inject({ method: "GET", url: "/v1/config/bank" })).json()).toEqual({});
    const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: {} })).json();
    expect((await app.inject({ method: "PUT", url: "/admin/bank", headers: H(g.token), payload: { startLimit: 1 } })).statusCode).toBeGreaterThanOrEqual(401);
    expect((await app.inject({ method: "PUT", url: "/admin/bank", headers: H(admin), payload: { startLimit: 25000, unlock: { level: 3 } } })).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/v1/config/bank" })).json().startLimit).toBe(25000);
  });
});
