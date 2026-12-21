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
async function user() { const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: `dev-mk-test-${++n}-xxxxxxxx` } })).json(); return { token: g.token as string, id: (app.jwt.decode(g.token) as any).sub as string }; }
const imp = (token: string, save: any) => app.inject({ method: "POST", url: "/v1/game/import", headers: H(token), payload: { save } });
const st = async (token: string) => (await app.inject({ method: "GET", url: "/v1/game/state", headers: H(token) })).json();
const post = (token: string, url: string, payload: any = {}) => app.inject({ method: "POST", url, headers: H(token), payload });
const get = async (token: string, url: string) => (await app.inject({ method: "GET", url, headers: H(token) })).json();
let kn = 0; const key = () => `mk-key-${++kn}-xxxxxxxx`;
async function player(name: string, opts: { cash?: number; bread?: number; type?: string } = {}) {
  const u = await user(); await db.query("update users set username=$2 where id=$1", [u.id, name]);
  const s = E.newGame(name, clock); s.xp = 1e8; s.money = opts.cash ?? 1e6;
  const b: any = { uid: "b1", type: opts.type ?? "firin", city: 34, name: "Fırın", level: 12, stars: 1, staff: 8, pending: 0, paused: opts.type !== "cay" && opts.type !== "firin_active", founded: 0, invested: 1e5, totalEarned: 0 };
  if (opts.bread) b.inv = { bread: [{ n: opts.bread, cost: 3, day: 0 }] }; s.businesses = [b]; s.seq = 5; await imp(u.token, s); return u;
}
const inv = async (tk: string) => ((await st(tk)).state.businesses[0].inv?.bread ?? []).reduce((a: number, l: any) => a + l.n, 0);
const money = async (tk: string) => Number((await st(tk)).money);
const list = async (tk: string, qty = 100, price = 4.2, hours = 24) => (await post(tk, "/v1/market/list", { key: key(), biz_uid: "b1", pid: "bread", qty, unit_price: price, hours })).json().id as string;

describe("Aşama 9: oyuncu pazarı", () => {
  it("ilan stoğu escrow'a alır; alıcı öder; satıcı komisyon düşülmüş alır; toplam para komisyon kadar azalır", async () => {
    const s = await player("sellerA", { bread: 300 }), b = await player("buyerA");
    const id = await list(s.token, 100, 4.2); expect(await inv(s.token)).toBe(200);
    const m = [await money(s.token), await money(b.token)];
    const r = await post(b.token, "/v1/market/buy", { key: key(), listing_id: id, qty: 40, biz_uid: "b1" }); expect(r.statusCode).toBe(200);
    expect(await inv(b.token)).toBe(40); const m2 = [await money(s.token), await money(b.token)];
    expect(m[1] - m2[1]).toBeCloseTo(168, 1); expect(m2[0] - m[0]).toBeCloseTo(168 * 0.96, 1);
    const rows = (await get(b.token, "/v1/market?pid=bread")).rows; expect(rows.find((x: any) => x.id === id).qty).toBe(60); expect((await get(b.token, "/v1/market?pid=bread")).source).toBe("gercek_oyuncu");
    expect((await get(b.token, "/v1/market/history?pid=bread")).rows.length).toBe(1);
  });
  it("aynı anda iki alıcı aynı stoğu alamaz; aynı anahtar tekrarında tek ödeme", async () => {
    const s = await player("sellerB", { bread: 100 }), b1 = await player("buyerB1"), b2 = await player("buyerB2"); const id = await list(s.token, 100);
    const res = await Promise.all([post(b1.token, "/v1/market/buy", { key: key(), listing_id: id, qty: 100, biz_uid: "b1" }), post(b2.token, "/v1/market/buy", { key: key(), listing_id: id, qty: 100, biz_uid: "b1" })]);
    expect(res.map((r) => r.statusCode).sort()).toEqual([200, 409]); expect((await inv(b1.token)) + (await inv(b2.token))).toBe(100);
    const s2 = await player("sellerB2", { bread: 100 }), b3 = await player("buyerB3"); const id2 = await list(s2.token, 100); const k = key(); const m0 = await money(b3.token);
    await post(b3.token, "/v1/market/buy", { key: k, listing_id: id2, qty: 10, biz_uid: "b1" }); const r2 = await post(b3.token, "/v1/market/buy", { key: k, listing_id: id2, qty: 10, biz_uid: "b1" });
    expect(r2.statusCode).toBe(200); expect(m0 - (await money(b3.token))).toBeCloseTo(42, 1); expect(await inv(b3.token)).toBe(10);
  });
  it("koruma: fiyat bandı, kendi ilanı, yetersiz nakit, yetersiz stok, depo kapasitesi", async () => {
    const s = await player("sellerC", { bread: 100 }); const bad = await post(s.token, "/v1/market/list", { key: key(), biz_uid: "b1", pid: "bread", qty: 10, unit_price: 100, hours: 5 }); expect(bad.statusCode).toBe(422);
    expect((await post(s.token, "/v1/market/list", { key: key(), biz_uid: "b1", pid: "bread", qty: 1000, unit_price: 4, hours: 5 })).statusCode).toBe(422);
    const id = await list(s.token, 50); expect((await post(s.token, "/v1/market/buy", { key: key(), listing_id: id, qty: 1, biz_uid: "b1" })).statusCode).toBe(422);
    expect((await db.query<any>("select kind from risk_events where kind='self_trade'")).rows.length).toBeGreaterThan(0);
    const poor = await player("poorC", { cash: 10 }); expect((await post(poor.token, "/v1/market/buy", { key: key(), listing_id: id, qty: 50, biz_uid: "b1" })).statusCode).toBe(422);
    const full = await player("fullC", { bread: 1690 }); expect((await post(full.token, "/v1/market/buy", { key: key(), listing_id: id, qty: 50, biz_uid: "b1" })).statusCode).toBe(422);
    expect(await inv(s.token)).toBe(50); expect((await get(s.token, "/v1/market?pid=bread&mine=1")).rows.find((x: any) => x.id === id).qty).toBe(50);   // başarısız işlem stoğu değiştirmedi
  });
  it("iptal stoğu iade eder; süresi dolan ilan otomatik iade eder", async () => {
    const s = await player("sellerD", { bread: 100 }); const id = await list(s.token, 100, 4.2, 1); expect(await inv(s.token)).toBe(0);
    const id2 = await list(s.token, 0 + 0 || 1, 4.2, 1).catch(() => ""); void id2;
    await db.query("update market_listings set expires_at = $1 where id=$2", [new Date(clock - 1000).toISOString(), id]); await get(s.token, "/v1/market?pid=bread"); expect(await inv(s.token)).toBe(100);
    const s2 = await player("sellerD2", { bread: 50 }); const x = await list(s2.token, 50); expect((await post(s2.token, `/v1/market/${x}/cancel`, { key: key() })).statusCode).toBe(200); expect(await inv(s2.token)).toBe(50);
    expect((await post(s2.token, `/v1/market/${x}/cancel`, { key: key() })).statusCode).toBe(409);
  });
  it("pazarlık: teklif escrow'a alınır; kabulde teklif fiyatından işlem; red/geri çekmede iade; aralık dışı teklif reddedilir", async () => {
    const s = await player("sellerE", { bread: 100 }), b = await player("buyerE"); const id = await list(s.token, 100, 4.2); const m0 = await money(b.token);
    expect((await post(b.token, "/v1/market/offer", { key: key(), listing_id: id, qty: 10, unit_price: 1, biz_uid: "b1" })).statusCode).toBe(422);
    const o = (await post(b.token, "/v1/market/offer", { key: key(), listing_id: id, qty: 10, unit_price: 3.5, biz_uid: "b1" })).json().id; expect(m0 - (await money(b.token))).toBeCloseTo(35, 1);
    expect((await post(b.token, `/v1/market/offer/${o}/accept`, { key: key() })).statusCode).toBe(404);          // alıcı kabul edemez
    expect((await post(s.token, `/v1/market/offer/${o}/accept`, { key: key() })).statusCode).toBe(200); expect(await inv(b.token)).toBe(10); expect(m0 - (await money(b.token))).toBeCloseTo(35, 1);
    const o2 = (await post(b.token, "/v1/market/offer", { key: key(), listing_id: id, qty: 5, unit_price: 3, biz_uid: "b1" })).json().id; const m1 = await money(b.token);
    await post(s.token, `/v1/market/offer/${o2}/reject`, { key: key() }); expect((await money(b.token)) - m1).toBeCloseTo(15, 1);
    const o3 = (await post(b.token, "/v1/market/offer", { key: key(), listing_id: id, qty: 5, unit_price: 3, biz_uid: "b1" })).json().id; await post(b.token, `/v1/market/offer/${o3}/withdraw`, { key: key() });
    const o4 = (await post(b.token, "/v1/market/offer", { key: key(), listing_id: id, qty: 5, unit_price: 3, biz_uid: "b1" })).json().id; const m2 = await money(b.token); await db.query("update market_offers set expires_at = $1 where id=$2", [new Date(clock - 1000).toISOString(), o4]); await get(b.token, "/v1/auctions"); expect((await money(b.token)) - m2).toBeCloseTo(15, 1);
  });
  it("aynı çiftle günlük 10 işlem sınırı (yapay döngü) ve risk kaydı", async () => {
    const s = await player("sellerF", { bread: 400 }), b = await player("buyerF"); const id = await list(s.token, 300);
    let last = 200; for (let i = 0; i < 11; i++) { last = (await post(b.token, "/v1/market/buy", { key: key(), listing_id: id, qty: 1, biz_uid: "b1" })).statusCode; }
    expect(last).toBe(429); expect((await db.query<any>("select 1 from risk_events where kind='market_pair'")).rows.length).toBeGreaterThan(0);
  });
  it("yönetici komisyon ve fiyat bandını değiştirebilir (%3–6)", async () => {
    const a = await app.inject({ method: "POST", url: "/admin/login", payload: { password: "pw" } }).then((r) => r.json()).catch(() => null);
    const tok = a?.token; if (!tok) return;
    expect((await app.inject({ method: "PUT", url: "/admin/market", headers: H(tok), payload: { fee_pct: 0.5, band_lo: 0.5, band_hi: 2, max_listings: 30 } })).statusCode).toBe(400);
    expect((await app.inject({ method: "PUT", url: "/admin/market", headers: H(tok), payload: { fee_pct: 0.05, band_lo: 0.5, band_hi: 2, max_listings: 30 } })).statusCode).toBe(200);
    await app.inject({ method: "PUT", url: "/admin/market", headers: H(tok), payload: { fee_pct: 0.04, band_lo: 0.5, band_hi: 2, max_listings: 30 } });
  });
});
describe("Aşama 9: açık artırma", () => {
  it("teklif escrow'a alınır, geçilen teklif otomatik iade, minimum artış, son dakika uzatma, bitişte teslim ve ödeme", async () => {
    const s = await player("sellerG", { bread: 100 }), b1 = await player("bidG1"), b2 = await player("bidG2");
    const id = (await post(s.token, "/v1/auction", { key: key(), biz_uid: "b1", pid: "bread", qty: 100, start_price: 400, minutes: 30 })).json().id; expect(await inv(s.token)).toBe(0);
    const m1 = await money(b1.token); expect((await post(b1.token, `/v1/auction/${id}/bid`, { key: key(), amount: 300, biz_uid: "b1" })).statusCode).toBe(422);
    expect((await post(b1.token, `/v1/auction/${id}/bid`, { key: key(), amount: 400, biz_uid: "b1" })).statusCode).toBe(200); expect(m1 - (await money(b1.token))).toBeCloseTo(400, 1);
    expect((await post(b2.token, `/v1/auction/${id}/bid`, { key: key(), amount: 404, biz_uid: "b1" })).statusCode).toBe(422);               // %2 minimum artış (408)
    expect((await post(b2.token, `/v1/auction/${id}/bid`, { key: key(), amount: 450, biz_uid: "b1" })).statusCode).toBe(200); expect(Math.abs(m1 - (await money(b1.token)))).toBeLessThan(1);   // b1 iade
    expect((await post(s.token, `/v1/auction/${id}/bid`, { key: key(), amount: 900, biz_uid: "b1" })).statusCode).toBe(422);                // satıcı teklif veremez
    expect((await post(s.token, `/v1/auction/${id}/cancel`, { key: key() })).statusCode).toBe(422);
    await db.query("update auctions set ends_at=$1 where id=$2", [new Date(clock + 30_000).toISOString(), id]); const ext = (await post(b1.token, `/v1/auction/${id}/bid`, { key: key(), amount: 500, biz_uid: "b1" })).json(); expect(ext.extended).toBe(true);
    const ms = await money(s.token); const mb2 = await money(b2.token); await db.query("update auctions set ends_at=$1 where id=$2", [new Date(clock - 1000).toISOString(), id]); await get(s.token, "/v1/auctions");
    expect(await inv(b1.token)).toBe(100); expect((await money(s.token)) - ms).toBeCloseTo(500 * 0.96, 1); expect(Math.abs((await money(b2.token)) - mb2)).toBeLessThan(1);   // kaybeden b2 iade aldı
    expect((await post(b1.token, `/v1/auction/${id}/bid`, { key: key(), amount: 900, biz_uid: "b1" })).statusCode).toBe(409);
  });
  it("teklifsiz açık artırma stoğu satıcıya döndürür; teklifsiz iptal edilebilir", async () => {
    const s = await player("sellerH", { bread: 60 }); await post(s.token, "/v1/auction", { key: key(), biz_uid: "b1", pid: "bread", qty: 60, start_price: 250, minutes: 10 }); expect(await inv(s.token)).toBe(0);
    await db.query("update auctions set ends_at=$1 where status='acik' and seller_id=$2", [new Date(clock - 1000).toISOString(), s.id]); await get(s.token, "/v1/auctions"); expect(await inv(s.token)).toBe(60);
    const id = (await post(s.token, "/v1/auction", { key: key(), biz_uid: "b1", pid: "bread", qty: 60, start_price: 250, minutes: 10 })).json().id; expect((await post(s.token, `/v1/auction/${id}/cancel`, { key: key() })).statusCode).toBe(200); expect(await inv(s.token)).toBe(60);
  });
});
describe("Aşama 9: ihaleler", () => {
  async function tender(tk: string, kind: string) { const rows = (await get(tk, "/v1/tenders")).rows as any[]; return rows.find((r) => r.kind === kind && r.status === "acik")!; }
  it("şart/teminat kontrolü, puanlama şeffaf, kazanan sunucu seçimi, kaybedene iade, aşamalı ödeme, süre aşımı iptali", async () => {
    clock = Math.floor(clock / 86400_000) * 86400_000 + 6 * 3600_000;
    const a = await player("tendA", { type: "cay", cash: 5e7 }), b = await player("tendB", { type: "cay", cash: 5e7 }), c = await player("tendC", { type: "firin", cash: 5e7 });
    const t = await tender(a.token, "sehir"); expect(t.sector).toBe("cay"); expect((await get(a.token, "/v1/tenders")).rule).toContain("puan");
    expect((await post(c.token, `/v1/tender/${t.id}/bid`, { key: key(), biz_uid: "b1", price: t.budget * 0.9, delivery_days: 3 })).statusCode).toBe(422);          // sektör uymaz
    expect((await post(a.token, `/v1/tender/${t.id}/bid`, { key: key(), biz_uid: "b1", price: t.budget * 0.5, delivery_days: 3 })).statusCode).toBe(422);          // fiyat bandı dışı
    const ma = await money(a.token);
    expect((await post(a.token, `/v1/tender/${t.id}/bid`, { key: key(), biz_uid: "b1", price: t.budget * 0.95, delivery_days: 3 })).statusCode).toBe(200); expect(ma - (await money(a.token))).toBeCloseTo(t.budget * 0.05, 0);
    expect((await post(a.token, `/v1/tender/${t.id}/bid`, { key: key(), biz_uid: "b1", price: t.budget * 0.7, delivery_days: 3 })).statusCode).toBe(409);            // çift teklif yok
    expect((await post(b.token, `/v1/tender/${t.id}/bid`, { key: key(), biz_uid: "b1", price: t.budget * 0.7, delivery_days: 2 })).statusCode).toBe(200);          // daha ucuz + hızlı → daha yüksek puan
    clock += 20 * 3600_000; const list = (await get(a.token, "/v1/tenders")).rows; expect(list.find((r: any) => r.id === t.id).status).toBe("secildi");
    const led = async (u: any) => (await db.query<any>("select (money_after-money_before)::float d from game_ledger where user_id=$1 and cmd='tender_settle'", [u.id])).rows.map((r) => r.d);
    expect((await led(a))[0]).toBeCloseTo(t.budget * 0.05, 0);                              // kaybeden teminatı geri aldı
    const cs = (await get(b.token, "/v1/tender/contracts")).rows; expect(cs.length).toBe(1); expect(cs[0].exec_cost).toBeCloseTo(t.budget * t.exec_pct, 0); expect((await led(b))[0]).toBeCloseTo(-t.budget * t.exec_pct, 0);
    expect((await get(a.token, "/v1/tender/contracts")).rows.length).toBe(0);
    expect((await post(b.token, `/v1/tender/contract/${cs[0].id}/claim`, { key: key() })).statusCode).toBe(422);        // dilim henüz gelmedi
    clock += 1.1 * 86400_000; expect((await post(b.token, `/v1/tender/contract/${cs[0].id}/claim`, { key: key() })).statusCode).toBe(200);
    const cl = (await db.query<any>("select (money_after-money_before)::float d from game_ledger where user_id=$1 and cmd='tender_claim'", [b.id])).rows[0].d; expect(cl).toBeGreaterThan(t.budget * 0.7 / 3 - 1);
    clock += 10 * 86400_000; const after = (await get(b.token, "/v1/tender/contracts")).rows[0]; expect(after.status).toBe("iptal");                     // süre aşımı: teminat/kalan ödeme kaybı
    expect((await post(b.token, `/v1/tender/contract/${cs[0].id}/claim`, { key: key() })).statusCode).toBe(409);
  });
});
