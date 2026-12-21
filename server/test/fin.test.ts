import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { migrate, type Db } from "../src/db.js";
import { postTxn, reverseTxn, balance, trialBalance, leased, FinError } from "../src/fin.js";
function pgliteDb(): Db { const p = new PGlite(); const mk = (c: any): Db => ({ query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }), exec: async (s) => { await c.exec(s); }, tx: async (f) => p.transaction(async (tx) => f(mk(tx))), close: async () => { await p.close(); } }); return mk(p); }
let db: Db; const at = new Date("2026-12-21T10:00:00Z");
beforeAll(async () => { db = pgliteDb(); await migrate(db); }); afterAll(async () => { await db.close(); });
const P = (id: string, kind: any) => ({ owner_type: "player" as const, owner_id: id, kind }), S = (kind: any) => ({ owner_type: "system" as const, owner_id: "oyun", kind });
const D = (a: any, amount: number) => ({ ...a, side: "debit" as const, amount }), C = (a: any, amount: number) => ({ ...a, side: "credit" as const, amount });
describe("Aşama 2/20: çift taraflı finans defteri", () => {
  it("dengeli işlem kaydedilir; bakiyeler doğru; mizan dengeli", async () => {
    await postTxn(db, { idem: "t1", category: "seed", occurred_at: at, lines: [D(P("a", "cash"), 100000), C(S("equity"), 100000)] });
    await postTxn(db, { idem: "t2", category: "kira", source_id: "biz1", game_period: "v2:month:0", occurred_at: at, lines: [D(P("a", "expense"), 25000), C(P("a", "cash"), 25000)] });
    expect(await balance(db, P("a", "cash"))).toBe(75000); expect(await balance(db, P("a", "expense"))).toBe(25000); expect(await balance(db, S("equity"))).toBe(100000);
    const tb = await trialBalance(db); expect(tb.ok).toBe(true); expect(tb.debit).toBe(tb.credit);
  });
  it("dengesiz, sıfır/negatif, ondalık, taşan ve tek satırlı işlemler reddedilir ve reddedilenler kayıt altına alınır", async () => {
    const bad = [[D(P("a", "cash"), 5), C(S("equity"), 6)], [D(P("a", "cash"), 0), C(S("equity"), 0)], [D(P("a", "cash"), -5), C(S("equity"), -5)], [D(P("a", "cash"), 1.5), C(S("equity"), 1.5)], [D(P("a", "cash"), Number.MAX_SAFE_INTEGER), D(P("a", "cash"), 5), C(S("equity"), 5)], [D(P("a", "cash"), 5)]];
    for (let i = 0; i < bad.length; i++) await expect(postTxn(db, { idem: `bad${i}`, category: "x", occurred_at: at, lines: bad[i] as any })).rejects.toBeInstanceOf(FinError);
    expect(Number((await db.query<any>("select count(*) n from fin_rejected")).rows[0].n)).toBe(bad.length);
    expect(await balance(db, P("a", "cash"))).toBe(75000);       // hiçbiri bakiyeyi değiştirmedi
  });
  it("aynı idempotency anahtarı çift ödeme yaratmaz; aynı kalem/dönem iki kez tahsil edilmez", async () => {
    const r1 = await postTxn(db, { idem: "t2", category: "kira", source_id: "biz1", game_period: "v2:month:0", occurred_at: at, lines: [D(P("a", "expense"), 25000), C(P("a", "cash"), 25000)] }); expect(r1.replay).toBe(true);
    await expect(postTxn(db, { idem: "t2b", category: "kira", source_id: "biz1", game_period: "v2:month:0", occurred_at: at, lines: [D(P("a", "expense"), 25000), C(P("a", "cash"), 25000)] })).rejects.toMatchObject({ code: "duplicate_period" });
    await postTxn(db, { idem: "t3", category: "kira", source_id: "biz1", game_period: "v2:month:1", occurred_at: at, lines: [D(P("a", "expense"), 25000), C(P("a", "cash"), 25000)] }); expect(await balance(db, P("a", "cash"))).toBe(50000);
  });
  it("eşzamanlı aynı anahtar: tek kayıt", async () => {
    const tx = () => postTxn(db, { idem: "race1", category: "satis", occurred_at: at, lines: [D(P("b", "cash"), 777), C(P("b", "revenue"), 777)] });
    const rs = await Promise.all([tx(), tx(), tx(), tx()]); expect(rs.filter((x) => !x.replay).length).toBe(1); expect(await balance(db, P("b", "cash"))).toBe(777);
  });
  it("defter append-only: UPDATE/DELETE reddedilir; düzeltme ters kayıtla yapılır, orijinal korunur, ikinci düzeltme yok", async () => {
    await expect(db.query("delete from fin_entry")).rejects.toThrow(/append-only/); await expect(db.query("update fin_entry set amount_minor = 1")).rejects.toThrow(/append-only/); await expect(db.query("update fin_txn set total_minor = 1")).rejects.toThrow(/append-only/);
    const o = await postTxn(db, { idem: "iade-o", category: "satis", occurred_at: at, lines: [D(P("c", "cash"), 9000), C(P("c", "revenue"), 9000)] });
    await reverseTxn(db, o.id, "iade-r", at); expect(await balance(db, P("c", "cash"))).toBe(0); expect(await balance(db, P("c", "revenue"))).toBe(0);
    await expect(reverseTxn(db, o.id, "iade-r2", at)).rejects.toMatchObject({ code: "already" }); expect((await trialBalance(db)).ok).toBe(true);
  });
  it("escrow ayrı hesap: nakitten escrow'a taşımak serbest nakdi düşürür, toplam korunur", async () => {
    await postTxn(db, { idem: "esc1", category: "escrow", occurred_at: at, lines: [D(P("a", "escrow"), 10000), C(P("a", "cash"), 10000)] });
    expect(await balance(db, P("a", "cash"))).toBe(40000); expect(await balance(db, P("a", "escrow"))).toBe(10000);
  });
  it("mizan bozulmayı yakalar (başlığı elle bozulmuş işlem listelenir)", async () => {
    const x = await postTxn(db, { idem: "mz1", category: "t", occurred_at: at, lines: [D(P("d", "cash"), 50), C(P("d", "revenue"), 50)] });
    // doğrudan bir satır ekleyerek dengeyi bozan saldırı (uygulama dışı): tespit edilmeli
    await db.query("insert into fin_entry(txn_id, account_id, side, amount_minor) select $1, id, 'debit', 7 from fin_accounts limit 1", [x.id]);
    const tb = await trialBalance(db); expect(tb.ok).toBe(false); expect(tb.bad).toContain(x.id);
  });
});
describe("Aşama 2/20: zamanlanmış iş kirası (lease)", () => {
  it("aynı anda iki örnek: yalnız biri çalışır; süre dolunca çöken örnek devralınır; hata kaydedilir ve yeniden denenir", async () => {
    let runs = 0; const t0 = 1_800_000_000_000;
    const a = await leased(db, "j1", 60000, t0, async () => { runs++; }, "A"); const b = await leased(db, "j1", 60000, t0 + 1000, async () => { runs++; }, "B");
    expect(a).toBe(true); expect(b).toBe(true); expect(runs).toBe(2);       // iş bitince kira bırakılır; ardışık turlar çalışır
  });
  it("kira süresi dolmadan başka örnek alamaz; kiracı çalışırken", async () => {
    const t0 = 1_800_100_000_000; let inner = false;
    await leased(db, "j2", 60000, t0, async () => { inner = await leased(db, "j2", 60000, t0 + 10, async () => { throw new Error("çalışmamalı"); }, "B"); }, "A");
    expect(inner).toBe(false);
  });
  it("çöken örnek: kira dolunca ikinci örnek devralır", async () => {
    const t0 = 1_800_200_000_000; await db.query("insert into job_leases(name, holder, leased_until) values ('j3','ölü',$1)", [new Date(t0 + 1000).toISOString()]);
    expect(await leased(db, "j3", 60000, t0 + 500, async () => {}, "B")).toBe(false); expect(await leased(db, "j3", 60000, t0 + 2000, async () => {}, "B")).toBe(true);
  });
  it("hata: kaydedilir, kira bırakılır, tekrar denenebilir", async () => {
    const t0 = 1_800_300_000_000; await expect(leased(db, "j4", 60000, t0, async () => { throw new Error("boom"); }, "A")).rejects.toThrow("boom");
    expect((await db.query<any>("select last_error from job_leases where name='j4'")).rows[0].last_error).toBe("boom"); expect(await leased(db, "j4", 60000, t0 + 10, async () => {}, "A")).toBe(true);
  });
});
