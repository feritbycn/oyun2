import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import type { FastifyInstance } from "fastify";
import * as E from "../../mobile-app/src/engine/economy";
import { sweepLeases } from "../src/leasing.js";
import { trialBalance } from "../src/fin.js";

function pgliteDb(): Db { const p = new PGlite(); const mk = (c: any): Db => ({ query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }), exec: async (s) => { await c.exec(s); }, tx: async (fn) => c.transaction(async (t: any) => fn(mk(t))), close: async () => { await p.close(); } } as Db); return mk(p); }
let app: FastifyInstance, db: Db, clock = Date.UTC(2026, 11, 21, 10, 0, 0);
beforeAll(async () => { db = pgliteDb(); await migrate(db); app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000, rateScale: 1000, now: () => new Date(clock) }); });
afterAll(async () => { await app.close(); await db.close(); });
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

describe("20 aşama · Aşama 3: kiralık mekân sözleşmesi", () => {
  it("imza atomik: depozito + ilk ay + kurulum + ruhsat tek seferde; çift imza (aynı anahtar) tek ödeme; teklif değişirse reddedilir", async () => {
    const p = await player("kiraci"); const m0 = (await st(p.id)).money; const { q, r } = await sign(p, "sign-key-0001"); expect(r.statusCode).toBe(200); const o = r.json();
    expect(q.ok).toBe(true); expect(m0 - (await st(p.id)).money).toBeCloseTo(q.total, 2);
    const s = await st(p.id); expect(s.businesses.length).toBe(1); expect(s.businesses[0].lease).toMatchObject({ tier: 1, zone: "standart" }); expect(s.businesses[0].invested).toBe(q.fit);       // mülk bedeli yok: yatırım yalnız kurulum
    expect((await post(p.token, "/v1/lease/sign", { key: "sign-key-0001", sector: "cay", city: 34, tier: 1, zone: "standart", accept_total: Math.round(q.total * 100) })).json().lease).toBe(o.lease);       // idempotent
    expect(m0 - (await st(p.id)).money).toBeCloseTo(q.total, 2);       // ikinci ödeme yok
    const bad = await post(p.token, "/v1/lease/sign", { key: "sign-key-0002", sector: "cay", city: 34, tier: 1, zone: "standart", accept_total: 1 }); expect(bad.statusCode).toBe(409);
    const tb = await trialBalance(db); expect(tb.ok).toBe(true);
    expect(Number((await db.query<any>("select count(*) n from fin_txn where category='kira_imza'")).rows[0].n)).toBe(1);
  });
  it("seviye kapısı, geçersiz bölge ve yetersiz nakit reddedilir; hiçbir şey ödenmez", async () => {
    const p = await player("fakir"); await db.query("update game_state set state = jsonb_set(jsonb_set(state,'{money}','50'),'{xp}','0') where user_id=$1", [p.id]);
    const a = await sign(p, "sign-key-0010", 3); expect(a.r.statusCode).toBe(422); const b = await sign(p, "sign-key-0011", 1, "prestij"); expect(b.r.statusCode).toBe(422);
    const c = await sign(p, "sign-key-0012"); expect(c.r.statusCode).toBe(422); expect((await st(p.id)).money).toBe(50); expect((await st(p.id)).businesses.length).toBe(0);
  });
  it("aylık kira: her 30 oyun günü (=15 gerçek saat) tek fatura, otomatik tahsil, tekrar süpürmek çift tahsil etmez", async () => {
    const p = await player("aylik"); const { r } = await sign(p, "sign-key-0020"); const lid = r.json().lease; const start = clock; const m1 = (await st(p.id)).money;
    clock = start + 29 * DAYMS; await sweepLeases(db, clock); expect((await st(p.id)).money).toBe(m1);       // ay dolmadı
    clock = start + 30 * DAYMS + 5000; await sweepLeases(db, clock); await sweepLeases(db, clock); const rent = (await get(p.token, "/v1/lease")).rows[0].rent;
    const rentMinor = Number((await db.query<any>("select amount_minor::bigint a from lease_invoices where lease_id=$1 and month=1", [lid])).rows[0].a); expect(rentMinor).toBe(Math.round(rent * 100));       // ay 1 faturası tam kira
    const paid = Number((await db.query<any>("select coalesce(sum(e.amount_minor),0)::bigint s from fin_entry e join fin_txn t on t.id=e.txn_id where t.category='kira' and t.source_id=$1 and e.side='debit'", [`lease:${lid}`])).rows[0].s); expect(paid).toBe(rentMinor);       // deftere tam bir kez
    expect(Number((await db.query<any>("select count(*) n from lease_invoices where lease_id=$1 and status='paid'", [lid])).rows[0].n)).toBe(2);       // ay 0 + ay 1
    expect(Number((await db.query<any>("select count(*) n from fin_txn where category='kira' and source_id=$1", [`lease:${lid}`])).rows[0].n)).toBe(1);
    expect((await trialBalance(db)).ok).toBe(true);
  });
  it("yıllık zam: 7 oyun günü önceden bildirim (eski→yeni kira + gerekçe), ilk yıl yalnız enflasyon, yeni kira sonraki ayda uygulanır, geçmiş fatura değişmez", async () => {
    const p = await player("zamli"); const { r } = await sign(p, "sign-key-0030"); const lid = r.json().lease; const start = clock;
    await db.query("update game_state set state = jsonb_set(state,'{money}','1e9') where user_id=$1", [p.id]); const rent0 = Number((await db.query<any>("select rents->0 r from leases where id=$1", [lid])).rows[0].r);
    clock = start + 352 * DAYMS; await sweepLeases(db, clock); let n = (await get(p.token, "/v1/lease")).rows[0].notice; expect(n).toBeNull();       // 8 gün kala: henüz bildirim yok (7 gün kala başlar)
    // aylık faturalar ödenirken zaman ilerlesin
    for (let m = 1; m <= 11; m++) { clock = start + (m * 30 + 1) * DAYMS; await sweepLeases(db, clock); await db.query("update game_state set state = jsonb_set(state,'{money}','1e9') where user_id=$1", [p.id]); }
    clock = start + 354 * DAYMS; await sweepLeases(db, clock); n = (await get(p.token, "/v1/lease")).rows[0].notice; expect(n).not.toBeNull(); expect(n.bp).toBe(800); expect(n.why).toContain("ilk yıl"); expect(n.to).toBeCloseTo(n.from * 1.08, 0);
    clock = start + 361 * DAYMS; await sweepLeases(db, clock); const inv = (await db.query<any>("select month, amount_minor::bigint a from lease_invoices where lease_id=$1 order by month", [lid])).rows;
    expect(Number(inv[11].a)).toBe(rent0); expect(Number(inv[12].a)).toBe(Math.round(rent0 * 1.08));       // 12. ay (yeni yıl) zamlı, öncekiler değişmedi
  });
  it("ödeyemeyen oyuncu: fatura açık kalır, grace sonrası faaliyet askıya alınır (işletme ve borç silinmez), ödeyince yeniden başlar; açık fatura en çok 3", async () => {
    const p = await player("borclu"); const { r } = await sign(p, "sign-key-0040"); const lid = r.json().lease; const start = clock;
    await db.query("update game_state set state = jsonb_set(jsonb_set(state,'{money}','0'),'{businesses,0,staff}','0') where user_id=$1", [p.id]);       // gelir yok: ödeyemez
    clock = start + 31 * DAYMS; await sweepLeases(db, clock); expect((await get(p.token, "/v1/lease")).rows[0].status).toBe("active");       // grace içinde
    clock = start + 36 * DAYMS; await sweepLeases(db, clock); let L = (await get(p.token, "/v1/lease")).rows[0]; expect(L.status).toBe("suspended"); expect((await st(p.id)).businesses[0].paused).toBe(true); expect((await st(p.id)).money).toBeGreaterThanOrEqual(0);
    clock = start + 400 * DAYMS; await sweepLeases(db, clock); expect(Number((await db.query<any>("select count(*) n from lease_invoices where lease_id=$1 and status='open'", [lid])).rows[0].n)).toBe(3);       // sınırsız borç birikmez
    await db.query("update game_state set state = jsonb_set(state,'{money}','1e9') where user_id=$1", [p.id]); clock += 1000; await sweepLeases(db, clock); L = (await get(p.token, "/v1/lease")).rows[0];
    expect(L.status).toBe("active"); expect((await st(p.id)).businesses[0].paused).toBeFalsy(); expect((await st(p.id)).businesses.length).toBe(1);
  });
  it("kapatma: depozito tek sefer iade, ödenmemiş fatura düşülür, ikinci kapatma/aynı anahtar çift iade yok; stoklu işletme kapatılamaz", async () => {
    const p = await player("kapatan"); const { r } = await sign(p, "sign-key-0050"); const lid = r.json().lease; const dep = r.json().deposit; const m0 = (await st(p.id)).money;
    const c1 = await post(p.token, `/v1/lease/${lid}/close`, { key: "close-key-0001" }); expect(c1.statusCode).toBe(200); expect(c1.json().refund).toBeCloseTo(dep, 2); expect((await st(p.id)).money).toBeCloseTo(m0 + dep, 2); expect((await st(p.id)).businesses.length).toBe(0);
    expect((await post(p.token, `/v1/lease/${lid}/close`, { key: "close-key-0001" })).json().refund).toBeCloseTo(dep, 2); expect((await st(p.id)).money).toBeCloseTo(m0 + dep, 2);       // aynı anahtar: çift iade yok
    expect((await post(p.token, `/v1/lease/${lid}/close`, { key: "close-key-0002" })).statusCode).toBe(404);
    const q = await sign(p, "sign-key-0051"); const lid2 = q.r.json().lease; await db.query("update game_state set state = jsonb_set(state,'{businesses,0,stock}','{\"x\":{\"n\":5,\"cost\":1}}') where user_id=$1", [p.id]);
    expect((await post(p.token, `/v1/lease/${lid2}/close`, { key: "close-key-0003" })).statusCode).toBe(422); expect((await trialBalance(db)).ok).toBe(true);
  });
  it("kiralık işletme oyuncular arası satışa konamaz", async () => {
    const p = await player("satici"); const { r } = await sign(p, "sign-key-0060"); const bu = r.json().biz_uid;
    const x = await post(p.token, "/v1/bizsale/list", { key: "sale-key-0001", biz_uid: bu, price: 1000, hours: 24 }); expect(x.statusCode).toBe(422);
  });
});
