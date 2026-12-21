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

describe("Aşama 10 eksiği: halka arz (kurgusal, oyun parası) ve ikincil devir", () => {
  it("fiyat bandı, lot sınırları, komisyon yok edilir, temettü payı oranında; ikincil devirde birikmiş pay satıcıya, yeni kâr alıcıya", async () => {
    const F = await player("arzci", true), A = await player("hisseA"), B = await player("hisseB"), X = await player("hisseX"), Y = await player("hisseY");
    const val = (await import("../../mobile-app/src/engine/economy")).businessValue((await st(F.id)).businesses[0]); const fair = val / 100;
    expect((await post(F.token, "/v1/company/ipo", { name: "Çay AŞ", biz_uid: F.uid, pct: 30, price_per_pct: fair * 5, hours: 24 })).statusCode).toBe(422);       // bant dışı
    expect((await post(F.token, "/v1/company/ipo", { name: "Çay AŞ", biz_uid: F.uid, pct: 60, price_per_pct: fair, hours: 24 })).statusCode).toBe(400);       // >%49
    const o = (await post(F.token, "/v1/company/ipo", { name: "Çay AŞ", biz_uid: F.uid, pct: 30, price_per_pct: fair, hours: 24 })).json(); expect(o.id).toBeTruthy();
    expect((await post(F.token, "/v1/company/ipo", { name: "Çay AŞ 2", biz_uid: F.uid, pct: 5, price_per_pct: fair, hours: 24 })).statusCode).toBe(409);       // aynı işletme tek arz
    expect((await post(F.token, `/v1/company/${o.id}/ipo-buy`, { pct: 5, key: "ipo-key-self-1" })).statusCode).toBe(422);       // kurucu alamaz
    const f0 = (await st(F.id)).money, a0 = (await st(A.id)).money; const kA = "ipo-key-a-0001";
    expect((await post(A.token, `/v1/company/${o.id}/ipo-buy`, { pct: 10, key: kA })).statusCode).toBe(200); expect((await post(A.token, `/v1/company/${o.id}/ipo-buy`, { pct: 10, key: kA })).statusCode).toBe(200);       // idempotent
    expect(a0 - (await st(A.id)).money).toBeCloseTo(10 * fair, 0); expect((await st(F.id)).money - f0).toBeCloseTo(10 * fair * 0.95, 0);       // %5 komisyon yok edildi, çift ödeme yok
    expect((await post(A.token, `/v1/company/${o.id}/ipo-buy`, { pct: 5, key: "ipo-key-a-0002" })).statusCode).toBe(422);       // kişi başı %10 tavan
    expect((await post(B.token, `/v1/company/${o.id}/ipo-buy`, { pct: 10, key: "ipo-key-b-0001" })).statusCode).toBe(200);
    expect((await post(X.token, `/v1/company/${o.id}/ipo-buy`, { pct: 10, key: "ipo-key-x-0001" })).statusCode).toBe(200);
    expect((await post(X.token, `/v1/company/${o.id}/ipo-buy`, { pct: 1, key: "ipo-key-x-0002" })).statusCode).toBe(409);       // arz bitti (%30 satıldı)
    clock += 6 * 3600_000; const ca = Number((await post(A.token, `/v1/company/${o.id}/collect`)).json().collected), cb = Number((await post(B.token, `/v1/company/${o.id}/collect`)).json().collected); expect(ca).toBeGreaterThan(0); expect(ca / cb).toBeCloseTo(1, 1);       // eşit pay = eşit temettü
    // ikincil devir
    clock += 3 * 3600_000; const sl = (await post(A.token, `/v1/company/${o.id}/stake/list`, { pct: 5, price_per_pct: fair * 5, hours: 12 })).statusCode; expect(sl).toBe(422);       // bant
    const s1 = (await post(A.token, `/v1/company/${o.id}/stake/list`, { pct: 5, price_per_pct: fair, hours: 12 })).json(); expect(s1.id).toBeTruthy();
    expect((await post(A.token, `/v1/company/${o.id}/stake/list`, { pct: 6, price_per_pct: fair, hours: 12 })).statusCode).toBe(422);       // elindeki paydan fazlası
    expect((await post(A.token, `/v1/company/stake/${s1.id}/buy`)).statusCode).toBe(422);       // kendi payı
    expect((await post(B.token, `/v1/company/stake/${s1.id}/buy`)).statusCode).toBe(422);       // B zaten %10 tutuyor: kişi başı tavan
    const am = (await st(A.id)).money, bm = (await st(Y.id)).money; expect((await post(Y.token, `/v1/company/stake/${s1.id}/buy`)).statusCode).toBe(200);
    expect((await st(A.id)).money - am).toBeGreaterThan(5 * fair * 0.95 - 1);       // satış bedeli + biriken temettü satıcıya
    expect(bm - (await st(Y.id)).money).toBeCloseTo(5 * fair, 0); const fs = await st(F.id); const bp = Object.fromEntries(fs.businesses[0].co.p.map((x: any) => [x.u, x.bp])); expect(bp[A.id]).toBe(500); expect(bp[Y.id]).toBe(500); expect(bp[B.id]).toBe(1000);
    expect((await post(Y.token, `/v1/company/stake/${s1.id}/buy`)).statusCode).toBe(409);       // tek satış
    const tot = fs.businesses[0].co.p.reduce((a: number, x: any) => a + x.bp, 0); expect(tot).toBe(3000);       // toplam pay korunur
  });
});
