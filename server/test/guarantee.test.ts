import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import type { FastifyInstance } from "fastify";
import * as E from "../../mobile-app/src/engine/economy";
import { LUXURY } from "../../mobile-app/src/engine/life";
import { sweepGuarantees } from "../src/guarantee.js";
import { trialBalance } from "../src/fin.js";
function pgliteDb(): Db { const p = new PGlite(); const mk = (c: any): Db => ({ query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }), exec: async (s) => { await c.exec(s); }, tx: async (fn) => c.transaction(async (t: any) => fn(mk(t))), close: async () => { await p.close(); } } as Db); return mk(p); }
let app: FastifyInstance, db: Db, clock = Date.UTC(2026, 11, 21, 10, 0, 0);
beforeAll(async () => { db = pgliteDb(); await migrate(db); app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000, rateScale: 1000, now: () => new Date(clock) }); });
afterAll(async () => { await app.close(); await db.close(); });
const H = (t: string) => ({ authorization: `Bearer ${t}` }); let n = 0;
async function player(name: string, opt: { biz?: boolean; xp?: number; money?: number } = {}) {
  const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: `dev-gr-test-${++n}-xxxxxxxx` } })).json(); const id = (JSON.parse(Buffer.from(g.token.split(".")[1], "base64url").toString()) as any).sub;
  await db.query("update users set username=$2 where id=$1", [id, name]); let s = E.newGame("S", 1); s.money = opt.money ?? 200000; s.xp = opt.xp ?? 20000; s.lastReal = clock;
  if (opt.biz !== false) { s.money = 1e6; const r: any = E.buyBusiness(s, "cay", 34); s = r.s; s.money = opt.money ?? 200000; s.businesses[0].staff = 1; }
  s.day = 100; s.ledger = Array.from({ length: 30 }, (_, i) => ({ day: 71 + i, income: 16000, salary: 800, opex: 11200, collected: 4000 })); s.core = 2_000_000;
  await db.query("insert into game_state(user_id, state, version) values ($1,$2,1)", [id, JSON.stringify(s)]); return { token: g.token as string, id, name };
}
const post = (t: string, url: string, payload: any = {}) => app.inject({ method: "POST", url, headers: H(t), payload });
const get = async (t: string, url: string) => (await app.inject({ method: "GET", url, headers: H(t) })).json();
const st = async (id: string) => (await db.query<any>("select state from game_state where user_id=$1", [id])).rows[0].state;
let k = 0; const key = () => `cmd-key-${++k}-${Math.random().toString(36).slice(2, 8)}`;
const cmd = (t: string, type: string, args: any) => post(t, "/v1/game/cmd", { key: key(), type, args });
const befriend = (a: string, b: string) => { const [x, y] = a < b ? [a, b] : [b, a]; return db.query("insert into friendships(user_a, user_b, status, requested_by, accepted_at) values ($1,$2,'accepted',$3,now())", [x, y, a]); };

describe("20 aşama · Aşama 5: kredi uygunluğu ve proje fonu", () => {
  it("yeni hesap (seviye 1) ve işletmesiz/gelir geçmişsiz oyuncu kredi alamaz; 100k kredi hayal", async () => {
    const fresh = await player("yeni", { xp: 0 }); expect((await cmd(fresh.token, "loan", { type: "isletme", amount: 100000, months: 12 })).statusCode).toBe(422);
    const nobiz = await player("isletmesiz", { biz: false }); expect((await cmd(nobiz.token, "loan", { type: "isletme", amount: 5000, months: 12 })).statusCode).toBe(422);
    const ok = await player("tecrubeli"); const r = await cmd(ok.token, "loan", { type: "isletme", amount: 100000, months: 12 }); expect(r.statusCode).toBe(422);       // seviye 5–9 tavanı 10k
  });
  it("kredi proje fonuna girer: lüks/yatırım/mevduat/borç kapatma ile harcanamaz; kurulum/ekipman/personel harcanabilir ve fonu tüketir", async () => {
    const p = await player("projeci"); const m0 = (await st(p.id)).money; const l = await cmd(p.token, "loan", { type: "isletme", amount: 5000, months: 12 }); expect(l.statusCode).toBe(200);
    let s = await st(p.id); expect(s.pf).toBe(5000); expect(s.money).toBeCloseTo(m0 + 5000, 2);
    await db.query("update game_state set state = jsonb_set(state,'{money}','5200') where user_id=$1", [p.id]);       // serbest nakit yalnız 200
    const lux = LUXURY[0].id; expect((await cmd(p.token, "luxBuy", { id: lux })).statusCode).toBe(422);       // fon lüksü karşılayamaz
    expect((await cmd(p.token, "deposit", { amount: 3000, days: 30 })).statusCode).toBe(422); expect((await cmd(p.token, "payEarly", { id: 1, amount: "full" })).statusCode).toBe(422);
    const up = await cmd(p.token, "upgrade", { uid: (await st(p.id)).businesses[0].uid }); expect(up.statusCode).toBe(200);       // proje harcaması serbest
    s = await st(p.id); expect(s.pf).toBeLessThan(5000); expect(s.money).toBeGreaterThanOrEqual(0);
  });
  it("art arda ikinci kredi: tek aktif (seviye<10) ve 24 gerçek saat", async () => {
    const p = await player("ardarda"); expect((await cmd(p.token, "loan", { type: "isletme", amount: 3000, months: 12 })).statusCode).toBe(200);
    expect((await cmd(p.token, "loan", { type: "isletme", amount: 2000, months: 12 })).statusCode).toBe(422);
  });
});
describe("20 aşama · Aşama 5: kefil", () => {
  const offer = async (b: any, g: any, amount = 5000, escrow = 1000) => post(b.token, "/v1/guarantee/offer", { guarantor: g.name, type: "isletme", amount, months: 12, escrow });
  it("teklif: yalnız arkadaş/klan üyesi; escrow %5–%30; kefil kabul etmeden hiçbir şey bloke edilmez; iptal ücretsiz", async () => {
    const b = await player("borclu1"), g = await player("kefil1"), x = await player("yabanci1");
    expect((await offer(b, x)).statusCode).toBe(422); await befriend(b.id, g.id);
    expect((await offer(b, g, 5000, 2000)).statusCode).toBe(422);       // %40 > %30
    const o = await offer(b, g); expect(o.statusCode).toBe(200); expect((await st(g.id)).gesc).toBeUndefined(); expect((await st(g.id)).money).toBe(200000);
    const nt = await get(g.token, "/v1/notifications"); expect(nt.rows.some((r: any) => r.category === "guarantee" && r.link.startsWith("patronlar://guarantee"))).toBe(true);       // kefile bildirim
    const view = await get(g.token, "/v1/guarantee"); expect(view.rows[0]).toMatchObject({ role: "guarantor", principal: 5000, max_liability: 1000, borrower: "borclu1" }); expect(JSON.stringify(view)).not.toMatch(/money|bakiye/i);
    expect((await post(b.token, `/v1/guarantee/${o.json().id}/cancel`)).statusCode).toBe(200); expect((await post(g.token, `/v1/guarantee/${o.json().id}/accept`, { key: "gacc-key-0001" })).statusCode).toBe(409);
  });
  it("kabul: kredi açılır, kefil nakdi bloke olur (harcanamaz), aynı anahtar tek kez; yetersiz serbest nakit reddedilir; kredi kapanınca escrow serbest kalır", async () => {
    const b = await player("borclu2"), g = await player("kefil2"), poor = await player("kefilfakir", { money: 500 }); await befriend(b.id, g.id); await befriend(b.id, poor.id);
    const o1 = (await offer(b, poor)).json(); expect((await post(poor.token, `/v1/guarantee/${o1.id}/accept`, { key: "gacc-key-0002" })).statusCode).toBe(422); expect((await st(b.id)).bank?.loans?.length ?? 0).toBe(0);
    const o = (await offer(b, g)).json(); const a = await post(g.token, `/v1/guarantee/${o.id}/accept`, { key: "gacc-key-0003" }); expect(a.statusCode).toBe(200); expect((await post(g.token, `/v1/guarantee/${o.id}/accept`, { key: "gacc-key-0003" })).json().loan).toBe(a.json().loan);
    expect((await st(b.id)).bank.loans.length).toBe(1); expect((await st(g.id)).gesc).toBe(1000); expect((await st(g.id)).money).toBe(200000);
    await db.query("update game_state set state = jsonb_set(state,'{money}','1000') where user_id=$1", [g.id]);       // kefilin tüm parası escrow
    expect((await cmd(g.token, "luxBuy", { id: LUXURY[0].id })).statusCode).toBe(422);       // bloke tutar harcanamaz
    await db.query("update game_state set state = jsonb_set(state,'{money}','200000') where user_id=$1", [g.id]);
    clock += 3600_000; await sweepGuarantees(db, clock); expect((await db.query<any>("select status from guarantees where id=$1", [o.id])).rows[0].status).toBe("active");
    await db.query("update game_state set state = jsonb_set(jsonb_set(state,'{bank,loans}','[]'),'{money}','200000') where user_id=$1", [b.id]);       // kredi kapandı
    clock += 3600_000; await sweepGuarantees(db, clock); expect((await db.query<any>("select status from guarantees where id=$1", [o.id])).rows[0].status).toBe("released"); expect((await st(g.id)).gesc).toBeUndefined();
    expect((await trialBalance(db)).ok).toBe(true);
  });
  it("gecikme: önce borçlunun parası; 72 gerçek saat sonra escrow'dan ödenmemiş tutar kadar; rücu alacağı doğar ve borçlunun serbest parasından kefile döner; çift tahsil yok", async () => {
    const b = await player("borclu3"), g = await player("kefil3", { biz: false }); await befriend(b.id, g.id);
    const o = (await offer(b, g, 5000, 1500)).json(); await post(g.token, `/v1/guarantee/${o.id}/accept`, { key: "gacc-key-0004" });
    // borçlu: parası yok, taksit vadesi geldi ve ödenemedi → gecikmiş borç oluşur
    await db.query("update game_state set state = jsonb_set(jsonb_set(jsonb_set(state,'{money}','0'),'{pf}','0'),'{businesses,0,staff}','0') where user_id=$1", [b.id]);
    clock += 8 * 3600_000; await sweepGuarantees(db, clock); clock += 8 * 3600_000; await sweepGuarantees(db, clock); const s1 = await st(b.id); const od = s1.bank.loans[0].overdue; expect(od).toBeGreaterThan(0);
    const gm0 = (await st(g.id)).money; expect((await db.query<any>("select late_since_ms from guarantees where id=$1", [o.id])).rows[0].late_since_ms).not.toBeNull();
    clock += 71 * 3600_000; await sweepGuarantees(db, clock); expect((await st(g.id)).money).toBeCloseTo(gm0, 0);       // 72 saat dolmadı: kefil ödemedi
    clock += 2 * 3600_000; await sweepGuarantees(db, clock); const g1 = await st(g.id), b1 = await st(b.id), row = (await db.query<any>("select * from guarantees where id=$1", [o.id])).rows[0];
    expect(row.status).toBe("called"); expect(Number(row.paid_minor)).toBeGreaterThan(0); expect(Number(row.paid_minor)).toBeLessThanOrEqual(150000);       // azami sorumluluk 1.500 TL
    expect(gm0 - g1.money).toBeCloseTo(Number(row.paid_minor) / 100, 1);
    expect(Number(row.recourse_minor)).toBe(Number(row.paid_minor)); expect(b1.xp).toBe(s1.xp); expect(g1.xp).toBe((await st(g.id)).xp);       // XP/ödül yok
    await db.query("update game_state set state = jsonb_set(state,'{money}','1000000') where user_id=$1", [b.id]); const gm1 = (await st(g.id)).money; clock += 600_000; await sweepGuarantees(db, clock);
    const g2 = await st(g.id), b2 = await st(b.id); expect(g2.money).toBeGreaterThan(gm1); expect(b2.money).toBeLessThan(1000000);       // rücu: borçludan kefile
    clock += 600_000; await sweepGuarantees(db, clock); const row2 = (await db.query<any>("select recovered_minor, recourse_minor from guarantees where id=$1", [o.id])).rows[0]; expect(Number(row2.recovered_minor)).toBeLessThanOrEqual(Number(row2.recourse_minor));
    expect((await trialBalance(db)).ok).toBe(true);
  });
});
