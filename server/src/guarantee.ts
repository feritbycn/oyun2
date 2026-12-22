/** 20 aşama / Aşama 5: kefillik. Teklif → süreli bekleme → kefilin açık onayı → nakit escrow (kredi anaparasının en çok %30'u). Kefilin bakiyesi borçluya gösterilmez.
 *  Geç kalmada: borçlunun müsait parası zaten bankStep ile otomatik tahsil edilir; 72 GERÇEK saat gecikmeden sonra kalan ödenmemiş tutar kefil escrow'undan ödenir,
 *  ödenen kadar borçluya rücu alacağı doğar (çift tahsil/para üretme yok), kefil ödemesi XP/puan/ödül değildir. Tek taraflı çıkış yok; kredi kapanınca escrow serbest kalır. */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import * as K from "../../mobile-app/src/engine/bankops";
import { newBank } from "../../mobile-app/src/engine/bank";
import { playerLevel } from "../../mobile-app/src/engine/xp";
import type { GameState } from "../../mobile-app/src/engine/types";
import { notify } from "./notify.js";
import type { Db } from "./db.js";
import { withStates, HttpErr } from "./market.js";
import { postTxnIn } from "./fin.js";
import { toMinor, toTL } from "../../mobile-app/src/engine/money";

export const G = { escrowMax: 0.30, escrowMin: 0.05, offerHours: 48, callHours: 72, maxPending: 3 };
const H = 3600_000;
const P = (uid: string, kind: any) => ({ owner_type: "player" as const, owner_id: uid, kind });
const bankOf = (s: GameState) => (s.bank = s.bank ?? newBank());
const note = (s: GameState, kind: string, text: string) => { const b = bankOf(s); b.notes.unshift({ id: b.nextId++, day: s.day, kind, text }); if (b.notes.length > 40) b.notes.length = 40; };
const related = async (t: Db, a: string, b: string) => {
  const [x, y] = a < b ? [a, b] : [b, a];
  if ((await t.query("select 1 from friendships where user_a=$1 and user_b=$2 and status='accepted'", [x, y])).rows.length) return true;
  return (await t.query("select 1 from clan_members a join clan_members c on c.clan_id=a.clan_id where a.user_id=$1 and c.user_id=$2", [a, b])).rows.length > 0;
};

/** Zamanlanmış: süresi dolan teklifleri kapat, geç kalan kredilerde kefil escrow'u devreye al, bitenleri serbest bırak, rücu tahsil et. */
export async function sweepGuarantees(db: Db, nowMs: number) {
  await db.query("update guarantees set status='expired' where status='pending' and expires_at <= $1", [new Date(nowMs).toISOString()]);
  const ids = (await db.query<any>("select id from guarantees where status in ('active','called')")).rows.map((r) => r.id);
  for (const id of ids) await db.tx((t) => one(t, id, nowMs));
}
async function one(t: Db, id: number, nowMs: number) {
  const g = (await t.query<any>("select * from guarantees where id=$1 for update", [id])).rows[0]; if (!g || !["active", "called"].includes(g.status)) return;
  const B = g.borrower_id as string, Gu = g.guarantor_id as string; let esc = Number(g.escrow_minor) - Number(g.paid_minor);
  let late = g.late_since_ms === null ? null : Number(g.late_since_ms), call = 0, recov = 0, release = false;
  await withStates(t, [B, Gu], nowMs, { cmd: "guarantee_sweep", idem: `gar-sw-${id}-${nowMs}` }, (st) => {
    const sb = st[B], sg = st[Gu], loan = sb.bank?.loans.find((l) => l.id === g.loan_id);
    if (!loan) { release = true; return; }                                                   // kredi kapandı → escrow serbest
    const unpaid = loan.overdue + loan.lateFee;
    if (unpaid <= 1e-6) late = null;
    else {
      if (late === null) { late = nowMs; note(sb, "guarantor_warn", "Kredin gecikti. 72 gerçek saat içinde ödenmezse kefilin escrow'u devreye girer."); note(sg, "guarantee_late", "Kefil olduğun kredi gecikti. Müsait bakiye otomatik tahsil edilir; 72 gerçek saat sonra escrow'undan ödenir."); }
      if (nowMs - late >= G.callHours * H && esc > 0) {
        const pay = Math.min(esc, toMinor(unpaid)), payTL = toTL(pay);
        let rest = payTL; for (const k of ["lateFee", "overdue"] as const) { const x = Math.min(loan[k], rest); loan[k] = Math.round((loan[k] - x) * 100) / 100; rest -= x; }
        if (loan.overdue <= 1e-6) { loan.overdue = 0; loan.lateMonths = 0; }
        sg.money = Math.round((sg.money - payTL) * 100) / 100; sg.gesc = Math.max(0, Math.round(((sg.gesc ?? 0) - payTL) * 100) / 100); if (!sg.gesc) delete sg.gesc; call = pay;
        note(sb, "guarantor_paid", `Kefilin ${payTL} TL ödedi; bu tutar sana rücu alacağı olarak yazıldı.`); note(sg, "guarantee_called", `Escrow'undan ${payTL} TL ödendi (rücu alacağın borçluda).`);
        late = null;
      }
    }
    // rücu: borçlunun SERBEST nakdinden kefile geri ödeme
    const owed = Number(g.recourse_minor) + call - Number(g.recovered_minor);
    if (owed > 0) { const take = Math.min(toMinor(K.freeCash(sb)), owed); if (take > 0) { sb.money = Math.round((sb.money - toTL(take)) * 100) / 100; sg.money = Math.round((sg.money + toTL(take)) * 100) / 100; recov = take; } }
    if (release) return;
  });
  if (release) {
    const left = Math.max(0, esc); await withStates(t, [Gu], nowMs, { cmd: "guarantee_release", idem: `gar-rel-${id}` }, (st) => { const s = st[Gu]; s.gesc = Math.max(0, Math.round(((s.gesc ?? 0) - toTL(left)) * 100) / 100); if (!s.gesc) delete s.gesc; note(s, "guarantee_release", "Kefil olduğun kredi kapandı; escrow serbest bırakıldı."); });
    await t.query("update guarantees set status='released' where id=$1", [id]); await t.query("insert into guarantee_consents(guarantee_id, actor_id, action) values ($1,$2,'release')", [id, Gu]); return;
  }
  const paid = Number(g.paid_minor) + call;
  await t.query("update guarantees set late_since_ms=$2, paid_minor=$3, recourse_minor=recourse_minor+$4, recovered_minor=recovered_minor+$5, status=$6 where id=$1", [id, late, paid, call, recov, paid > 0 ? "called" : g.status]);
  if (call > 0) await postTxnIn(t, { idem: `gar-call-${id}-${paid}`, category: "kefil_odeme", source_id: `guarantee:${id}`, occurred_at: new Date(nowMs), lines: [{ ...P(B, "receivable"), side: "debit", amount: call }, { ...P(Gu, "escrow"), side: "credit", amount: call }].map((x) => x as any) });
}

export async function guaranteeRoutes(app: FastifyInstance, now: () => number, rateScale = 1) {
  const db: Db = app.db, pre = { preHandler: app.authUser }, uidOf = (r: any) => (r.user as { sub: string }).sub;
  const lim = (max: number) => ({ config: { rateLimit: { max: max * rateScale, timeWindow: "1 minute" } } });
  const guard = (fn: (req: any, rep: any) => Promise<any>) => async (req: any, rep: any) => { try { return await fn(req, rep); } catch (e) { if (e instanceof HttpErr) return rep.code(e.code).send({ error: e.message }); throw e; } };
  const K8 = z.string().min(8).max(64).regex(/^[\w-]+$/);
  const idem = async (t: Db, uid: string, key: string, fn: () => Promise<any>) => { const k = `gr:${key}`; const d = (await t.query<{ response: unknown }>("select response from market_idem where user_id=$1 and key=$2", [uid, k])).rows[0]; if (d) return d.response; const out = await fn(); await t.query("insert into market_idem(user_id, key, response) values ($1,$2,$3)", [uid, k, JSON.stringify(out ?? {})]); return out; };

  app.post("/v1/guarantee/offer", { ...pre, ...lim(10) }, guard(async (req) => {
    const p = z.object({ guarantor: z.string().min(2).max(40), type: z.string().max(20), amount: z.number().positive().max(1e12), months: z.number().int().min(1).max(60), escrow: z.number().positive().max(1e12) }).safeParse(req.body); if (!p.success) throw new HttpErr(400, "Geçersiz teklif"); const uid = uidOf(req), d = p.data, nowMs = now();
    const gu = (await db.query<any>("select id from users where username=$1", [d.guarantor])).rows[0]; if (!gu || gu.id === uid) throw new HttpErr(404, "Kefil bulunamadı");
    if (!(await related(db, uid, gu.id))) throw new HttpErr(422, "Kefil yalnız arkadaşın veya klan üyen olabilir");
    return db.tx(async (t) => {
      if (Number((await t.query<any>("select count(*) n from guarantees where borrower_id=$1 and status='pending'", [uid])).rows[0].n) >= G.maxPending) throw new HttpErr(429, "En çok 3 bekleyen kefil teklifin olabilir");
      const bs = (await t.query<any>("select state from game_state where user_id=$1", [uid])).rows[0]?.state as GameState; if (!bs) throw new HttpErr(422, "Oyun durumu yok");
      const q = K.quoteLoan(bs, d.type, d.amount, d.months); if (!q.ok) throw new HttpErr(422, q.err[0]);
      if (d.escrow > q.principal * G.escrowMax + 1e-6 || d.escrow < q.principal * G.escrowMin - 1e-6) throw new HttpErr(422, `Escrow kredi anaparasının %${G.escrowMin * 100}–%${G.escrowMax * 100} arasında olmalı`);
      const name = (await t.query<any>("select username from users where id=$1", [uid])).rows[0].username;
      const r = await t.query<any>("insert into guarantees(borrower_id, guarantor_id, terms, escrow_minor, expires_at) values ($1,$2,$3,$4,$5) returning id", [uid, gu.id, JSON.stringify({ type: d.type, principal: q.principal, months: d.months, rate: q.rate, total: q.total, inst: q.inst, escrow: d.escrow, borrower: name }), toMinor(d.escrow), new Date(nowMs + G.offerHours * H).toISOString()]);
      await notify(t, gu.id, { cat: "guarantee", kind: "request", title: "Kefillik isteği", body: "Biri senden kefil olmanı istiyor. Teklifi incele; kabul etmeden yükümlülük doğmaz.", screen: "guarantee", id: r.rows[0].id, dedup: `gr-offer:${r.rows[0].id}` }, Date.now());
      return { id: String(r.rows[0].id), expires_in_hours: G.offerHours };
    });
  }));
  /** Kefile gösterilen: borçlu adı, kredi amacı/tutarı/vadesi, azami sorumluluk, otomatik tahsil koşulu. Borçlunun bakiyesi ve diğer özel bilgileri YOK. */
  app.get("/v1/guarantee", { ...pre, ...lim(60) }, guard(async (req) => {
    const uid = uidOf(req), rows = (await db.query<any>("select id::text, borrower_id, guarantor_id, terms, status, expires_at, paid_minor::text paid, recourse_minor::text recourse, recovered_minor::text recovered from guarantees where borrower_id=$1 or guarantor_id=$1 order by id desc limit 50", [uid])).rows;
    return { rows: rows.map((r) => ({ id: r.id, role: r.guarantor_id === uid ? "guarantor" : "borrower", status: r.status, expires_at: r.expires_at, borrower: r.terms.borrower, type: r.terms.type, principal: r.terms.principal, months: r.terms.months, installment: r.terms.inst, max_liability: r.terms.escrow, condition: "Borçlunun müsait parası otomatik tahsil edilir; 72 gerçek saat gecikmede kalan ödenmemiş tutar, azami sorumluluk kadar escrow'undan ödenir. Ödediğin kadar borçluya rücu alacağın olur.", paid: Number(r.paid) / 100, recourse_left: (Number(r.recourse) - Number(r.recovered)) / 100 })), limits: G };
  }));
  app.post("/v1/guarantee/:id/accept", { ...pre, ...lim(10) }, guard(async (req) => {
    const p = z.object({ key: K8 }).safeParse(req.body), id = String((req.params as any).id); if (!p.success || !/^\d+$/.test(id)) throw new HttpErr(400, "invalid"); const uid = uidOf(req), nowMs = now();
    return db.tx((t) => idem(t, uid, p.data.key, async () => {
      const g = (await t.query<any>("select * from guarantees where id=$1 and guarantor_id=$2 for update", [id, uid])).rows[0]; if (!g) throw new HttpErr(404, "Teklif yok");
      if (g.status !== "pending" || new Date(g.expires_at).getTime() <= nowMs) throw new HttpErr(409, "Teklif artık geçerli değil");
      const tm = g.terms, esc = Number(g.escrow_minor) / 100; let loanId = 0;
      await withStates(t, [g.borrower_id, uid], nowMs, { cmd: "guarantee_accept", idem: `gar-acc-${id}` }, (st) => {
        const sb = st[g.borrower_id], sg = st[uid];
        if (playerLevel(sg.xp) < 5) throw new HttpErr(422, "Kefil olmak için uygun değilsin");
        if (K.freeCash(sg) < esc) throw new HttpErr(422, "Escrow için yeterli serbest nakdin yok");           // kefilin bilançosu borçluya sızmaz: genel mesaj
        const r = K.takeLoan(sb, tm.type, tm.principal, tm.months); if (!r.ok) throw new HttpErr(422, "Kredi şartları değişti; teklif geçersiz");
        Object.assign(sb, r.s); loanId = sb.bank!.loans[sb.bank!.loans.length - 1].id;
        sg.gesc = Math.round(((sg.gesc ?? 0) + esc) * 100) / 100; note(sg, "guarantee_active", `${tm.borrower} için ${esc} TL escrow bloke edildi (kredi ${tm.principal} TL).`);
      });
      await t.query("update guarantees set status='active', loan_id=$2, consent_at=$3 where id=$1", [id, loanId, new Date(nowMs).toISOString()]);
      await t.query("insert into guarantee_consents(guarantee_id, actor_id, action, detail) values ($1,$2,'accept',$3)", [id, uid, JSON.stringify({ escrow: esc, terms: tm })]);
      await postTxnIn(t, { idem: `gar-esc-${id}`, category: "kefil_escrow", source_id: `guarantee:${id}`, occurred_at: new Date(nowMs), lines: [{ ...P(uid, "escrow"), side: "debit", amount: Number(g.escrow_minor) } as any, { ...P(uid, "cash"), side: "credit", amount: Number(g.escrow_minor) } as any] });
      return { ok: true, loan: loanId };
    }));
  }));
  const close = (status: string, who: "guarantor_id" | "borrower_id") => guard(async (req) => {
    const id = String((req.params as any).id); if (!/^\d+$/.test(id)) throw new HttpErr(400, "invalid"); const uid = uidOf(req);
    const r = await db.query<any>(`update guarantees set status=$3 where id=$1 and ${who}=$2 and status='pending' returning id`, [id, uid, status]); if (!r.rows.length) throw new HttpErr(409, "Teklif artık geçerli değil");
    await db.query("insert into guarantee_consents(guarantee_id, actor_id, action) values ($1,$2,$3)", [id, uid, status]); return { ok: true };
  });
  app.post("/v1/guarantee/:id/decline", { ...pre, ...lim(20) }, close("declined", "guarantor_id"));
  app.post("/v1/guarantee/:id/cancel", { ...pre, ...lim(20) }, close("cancelled", "borrower_id"));       // kabulden önce iptal ücretsiz
}
