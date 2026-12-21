/** Aşama 2/20 · Merkezi finans motoru: çift taraflı, dengeli, idempotent defter + zamanlanmış iş kiralama kilidi.
 *  Tüm tutarlar kuruş (güvenli tam sayı). Denge: Σborç = Σalacak her işlemde; aksi halde işlem reddedilir ve `fin_rejected`'a yazılır. */
import { randomUUID } from "node:crypto";
import type { Db } from "./db.js";
import { assertMinor, MoneyError } from "../../mobile-app/src/engine/money";

export type AccKind = "cash" | "escrow" | "deposit" | "stock" | "equipment" | "payable" | "receivable" | "loan_principal" | "revenue" | "expense" | "equity" | "sink";
export type OwnerType = "player" | "clan" | "vendor" | "tax" | "system";
export interface AccRef { owner_type: OwnerType; owner_id: string; kind: AccKind }
export interface Line extends AccRef { side: "debit" | "credit"; amount: number }
export interface Txn { idem: string; category: string; source_id?: string; game_period?: string; settlement_due?: Date; occurred_at: Date; lines: Line[] }
export class FinError extends Error { constructor(public code: string, msg: string) { super(msg); } }
/** Varlık-hesap normal bakiyesi borç yanlıdır; borç/gelir/özkaynak alacak yanlı. */
const DEBIT_NORMAL: Record<AccKind, boolean> = { cash: true, escrow: true, deposit: true, stock: true, equipment: true, receivable: true, expense: true, sink: true, payable: false, loan_principal: false, revenue: false, equity: false };

async function reject(db: Db, t: Txn, code: string, msg: string): Promise<never> {
  await db.query("insert into fin_rejected(idem_key, category, reason, detail) values ($1,$2,$3,$4)", [t.idem, t.category, code, JSON.stringify({ msg })]);
  throw new FinError(code, msg);
}
async function account(t: Db, a: AccRef): Promise<number> {
  const r = await t.query<any>("insert into fin_accounts(owner_type, owner_id, kind) values ($1,$2,$3) on conflict (owner_type, owner_id, kind, currency) do update set owner_id = excluded.owner_id returning id", [a.owner_type, a.owner_id, a.kind]);
  return Number(r.rows[0].id);
}
/** İşlem gönder. Aynı `idem` ikinci kez gelirse aynı sonucu döner (çift ödeme yok). Reddedilen işlem `fin_rejected`'a yazılır (ayrı bağlantı gerektirmez: tx dışı çağrılmalı). */
export async function postTxn(db: Db, tx: Txn): Promise<{ id: string; replay: boolean }> {
  const dup = (await db.query<any>("select id from fin_txn where idem_key=$1", [tx.idem])).rows[0]; if (dup) return { id: String(dup.id), replay: true };
  if (tx.lines.length < 2) await reject(db, tx, "lines", "en az iki satır gerekir");
  let d = 0, c = 0;
  for (const l of tx.lines) {
    try { assertMinor(l.amount, "satır"); } catch (e) { return reject(db, tx, "money", (e as MoneyError).message); }
    if (l.amount <= 0) await reject(db, tx, "positive", "tutar pozitif olmalı"); if (l.side === "debit") d += l.amount; else c += l.amount;
    if (!Number.isSafeInteger(d) || !Number.isSafeInteger(c)) await reject(db, tx, "overflow", "toplam taşıyor");
  }
  if (d !== c) await reject(db, tx, "unbalanced", `borç ${d} ≠ alacak ${c}`);
  return db.tx((t) => insertTxn(t, tx, d));
}
/** Çağıran zaten bir transaction içindeyse: aynı doğrulama + yazma, iç içe tx açmadan (dengesizlik hata fırlatır, çağıranın işlemi geri alınır). */
export async function postTxnIn(t: Db, tx: Txn): Promise<{ id: string; replay: boolean }> {
  const dup = (await t.query<any>("select id from fin_txn where idem_key=$1", [tx.idem])).rows[0]; if (dup) return { id: String(dup.id), replay: true };
  let d = 0, c = 0; if (tx.lines.length < 2) throw new FinError("lines", "en az iki satır gerekir");
  for (const l of tx.lines) { assertMinor(l.amount, "satır"); if (l.amount <= 0) throw new FinError("positive", "tutar pozitif olmalı"); if (l.side === "debit") d += l.amount; else c += l.amount; }
  if (d !== c) throw new FinError("unbalanced", `borç ${d} ≠ alacak ${c}`);
  return insertTxn(t, tx, d);
}
async function insertTxn(t: Db, tx: Txn, d: number): Promise<{ id: string; replay: boolean }> {
  const again = (await t.query<any>("select id from fin_txn where idem_key=$1", [tx.idem])).rows[0]; if (again) return { id: String(again.id), replay: true };
  let r: any;
  try { r = await t.query<any>("insert into fin_txn(idem_key, category, source_id, game_period, settlement_due, total_minor, occurred_at) values ($1,$2,$3,$4,$5,$6,$7) returning id", [tx.idem, tx.category, tx.source_id ?? null, tx.game_period ?? null, tx.settlement_due?.toISOString() ?? null, d, tx.occurred_at.toISOString()]); }
  catch (e: any) { throw new FinError("duplicate_period", "bu kalem bu dönemde zaten kayıtlı"); }
  for (const l of tx.lines) await t.query("insert into fin_entry(txn_id, account_id, side, amount_minor) values ($1,$2,$3,$4)", [r.rows[0].id, await account(t, l), l.side, l.amount]);
  return { id: String(r.rows[0].id), replay: false };
}
/** Düzeltme: orijinali silmez; yönleri ters çevrilmiş yeni işlem ekler ve orijinali `reversed` işaretler (tek kez). */
export async function reverseTxn(db: Db, id: string, idem: string, at: Date): Promise<{ id: string }> {
  return db.tx(async (t) => {
    const o = (await t.query<any>("select * from fin_txn where id=$1 for update", [id])).rows[0]; if (!o) throw new FinError("missing", "işlem yok"); if (o.state === "reversed") throw new FinError("already", "zaten düzeltildi");
    const es = (await t.query<any>("select e.side, e.amount_minor, a.owner_type, a.owner_id, a.kind from fin_entry e join fin_accounts a on a.id=e.account_id where e.txn_id=$1", [id])).rows;
    const n = await t.query<any>("insert into fin_txn(idem_key, category, source_id, game_period, total_minor, reverses, occurred_at) values ($1,$2,$3,$4,$5,$6,$7) returning id", [idem, `reversal:${o.category}`, o.source_id, null, o.total_minor, id, at.toISOString()]);
    for (const e of es) await t.query("insert into fin_entry(txn_id, account_id, side, amount_minor) select $1, a.id, $2, $3 from fin_accounts a where a.owner_type=$4 and a.owner_id=$5 and a.kind=$6 and a.currency='TRY'", [n.rows[0].id, e.side === "debit" ? "credit" : "debit", e.amount_minor, e.owner_type, e.owner_id, e.kind]);
    await t.query("update fin_txn set state='reversed' where id=$1", [id]);
    return { id: String(n.rows[0].id) };
  });
}
/** Hesap bakiyesi (normal yönde pozitif). */
export async function balance(db: Db, a: AccRef): Promise<number> {
  const r = (await db.query<any>("select coalesce(sum(case when e.side='debit' then e.amount_minor else -e.amount_minor end),0)::text s from fin_entry e join fin_accounts x on x.id=e.account_id where x.owner_type=$1 and x.owner_id=$2 and x.kind=$3", [a.owner_type, a.owner_id, a.kind])).rows[0];
  const net = Number(r.s); const v = DEBIT_NORMAL[a.kind] ? net : -net; return v === 0 ? 0 : v;
}
/** Mizan: Σborç = Σalacak (tüm defter) ve her işlemde dengeli. Sapma varsa işlem kimliklerini döner. */
export async function trialBalance(db: Db): Promise<{ ok: boolean; debit: number; credit: number; bad: string[] }> {
  const t = (await db.query<any>("select coalesce(sum(case when side='debit' then amount_minor end),0)::text d, coalesce(sum(case when side='credit' then amount_minor end),0)::text c from fin_entry")).rows[0];
  const bad = (await db.query<any>("select t.id::text id from fin_txn t join fin_entry e on e.txn_id=t.id group by t.id, t.total_minor having sum(case when e.side='debit' then e.amount_minor else 0 end) <> sum(case when e.side='credit' then e.amount_minor else 0 end) or sum(case when e.side='debit' then e.amount_minor else 0 end) <> t.total_minor")).rows.map((r) => r.id);
  return { ok: Number(t.d) === Number(t.c) && bad.length === 0, debit: Number(t.d), credit: Number(t.c), bad };
}
// ---- Zamanlanmış iş kirası ----
const HOLDER = randomUUID();
/** İşi yalnız kira alabilen örnek çalıştırır. Kira süresi dolmuşsa (çöken örnek) devralınır. Hata kaydedilir ve bir sonraki turda yeniden denenir. */
export async function leased(db: Db, name: string, ttlMs: number, nowMs: number, fn: () => Promise<void>, holder: string = HOLDER): Promise<boolean> {
  const until = new Date(nowMs + ttlMs).toISOString(), now = new Date(nowMs).toISOString();
  const got = await db.query("insert into job_leases(name, holder, leased_until) values ($1,$2,$3) on conflict (name) do update set holder=$2, leased_until=$3 where job_leases.leased_until <= $4 or job_leases.holder = $2 returning name", [name, holder, until, now]);
  if (!got.rows.length) return false;
  try { await fn(); await db.query("update job_leases set runs = runs + 1, last_error = null, leased_until = $3 where name=$1 and holder=$2", [name, holder, now]); }
  catch (e: any) { await db.query("update job_leases set last_error=$3, leased_until=$4 where name=$1 and holder=$2", [name, holder, String(e?.message ?? e).slice(0, 300), now]); throw e; }
  return true;
}
