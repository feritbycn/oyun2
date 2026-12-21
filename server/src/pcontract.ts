/** Oyuncu–oyuncu tedarik sözleşmesi. Alıcı toplam bedeli PEŞİN emanete koyar; satıcı %10 teminat yatırır; teslim parça parça; süre dolarsa satıcının teminatı eksik teslim oranında alıcıya geçer.
 *  Pazar komisyonu her ödemeden kesilir (hesaplar arası para aktarımı/wash maliyetli). Fiyat pazar bandı içinde olmalı. */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import * as PR from "../../mobile-app/src/engine/production";
import type { Db } from "./db.js";
import { withStates, HttpErr } from "./market.js";

const r2 = (n: number) => Math.round(n * 100) / 100;
export const PC = { collateralPct: 0.10, maxHours: 168, minHours: 6, maxActivePerPair: 3, maxOpen: 10 };
export async function sweepContracts(db: Db, nowMs: number) {
  const due = (await db.query<any>("select * from p_contracts where (status='teklif' and created_at < $1) or (status='aktif' and due_at <= $2)", [new Date(nowMs - 48 * 3600_000).toISOString(), new Date(nowMs).toISOString()])).rows;
  for (const c of due) await db.tx(async (t) => { const x = (await t.query<any>("select * from p_contracts where id=$1 for update", [c.id])).rows[0]; if (!x) return;
    if (x.status === "teklif") await cancelOffer(t, nowMs, x, "iptal"); else if (x.status === "aktif") await defaultContract(t, nowMs, x); });
}
async function cancelOffer(t: Db, nowMs: number, c: any, status: string) {
  await withStates(t, [c.buyer_id], nowMs, { cmd: "pc_refund", idem: `pc-ref-${c.id}` }, (st) => { st[c.buyer_id].money += Number(c.escrow); });
  await t.query("update p_contracts set status=$2, escrow=0, closed_at=$3 where id=$1", [c.id, status, new Date(nowMs).toISOString()]);
}
/** Süre doldu: kalan emanet alıcıya döner; teminatın eksik teslim oranı alıcıya, kalanı satıcıya döner. */
async function defaultContract(t: Db, nowMs: number, c: any) {
  const left = c.qty - c.delivered, share = left / c.qty, pen = r2(Number(c.collateral) * share), back = r2(Number(c.collateral) - pen), refund = r2(Number(c.escrow));
  await withStates(t, [c.buyer_id, c.seller_id], nowMs, { cmd: "pc_default", idem: `pc-def-${c.id}` }, (st) => { st[c.buyer_id].money += refund + pen; st[c.seller_id].money += back; });
  await t.query("update p_contracts set status=$2, escrow=0, collateral=0, closed_at=$3 where id=$1", [c.id, left > 0 ? "temerrut" : "tamam", new Date(nowMs).toISOString()]);
}

export async function pcontractRoutes(app: FastifyInstance, now: () => number, rateScale = 1) {
  const db: Db = app.db, pre = { preHandler: app.authUser }, uidOf = (r: any) => (r.user as { sub: string }).sub;
  const lim = (max: number) => ({ config: { rateLimit: { max: max * rateScale, timeWindow: "1 minute" } } });
  const guard = (fn: (req: any, rep: any) => Promise<any>) => async (req: any, rep: any) => { try { return await fn(req, rep); } catch (e) { if (e instanceof HttpErr) return rep.code(e.code).send({ error: e.message }); throw e; } };
  const K = z.string().min(8).max(64).regex(/^[\w-]+$/);
  const idem = async (t: Db, uid: string, key: string, fn: () => Promise<any>) => { const k = `pc:${key}`; const d = (await t.query<{ response: unknown }>("select response from market_idem where user_id=$1 and key=$2", [uid, k])).rows[0]; if (d) return d.response; const out = await fn(); await t.query("insert into market_idem(user_id, key, response) values ($1,$2,$3)", [uid, k, JSON.stringify(out ?? {})]); return out; };
  const fee = async (t: Db) => Number((await t.query<{ fee_pct: string }>("select fee_pct from market_config where id=1")).rows[0].fee_pct);
  const get = async (t: Db, id: string) => { const c = (await t.query<any>("select * from p_contracts where id=$1 for update", [id])).rows[0]; if (!c) throw new HttpErr(404, "Sözleşme yok"); return c; };

  app.post("/v1/pcontract/offer", { ...pre, ...lim(10) }, guard(async (req) => {
    const p = z.object({ key: K, to: z.string().min(1).max(40), pid: z.string().max(20), qty: z.number().int().min(1).max(100000), unit_price: z.number().positive().max(1e9), hours: z.number().int().min(PC.minHours).max(PC.maxHours), buyer_biz: z.string().max(40) }).safeParse(req.body);
    if (!p.success || !PR.PRODUCTS[p.data.pid] || p.data.pid === "energy") throw new HttpErr(400, "Geçersiz teklif"); const uid = uidOf(req), d = p.data;
    await sweepContracts(db, now());
    return db.tx(async (t) => { return idem(t, uid, d.key, async () => {
      const to = (await t.query<{ id: string }>("select id from users where username=$1", [d.to])).rows[0]; if (!to) throw new HttpErr(404, "Tedarikçi bulunamadı"); if (to.id === uid) throw new HttpErr(422, "Kendine sözleşme yapamazsın");
      const open = Number((await t.query<any>("select count(*) n from p_contracts where buyer_id=$1 and status in ('teklif','aktif')", [uid])).rows[0].n); if (open >= PC.maxOpen) throw new HttpErr(422, `En fazla ${PC.maxOpen} açık sözleşme`);
      const pair = Number((await t.query<any>("select count(*) n from p_contracts where status in ('teklif','aktif') and ((buyer_id=$1 and seller_id=$2) or (buyer_id=$2 and seller_id=$1))", [uid, to.id])).rows[0].n); if (pair >= PC.maxActivePerPair) throw new HttpErr(422, `Aynı oyuncuyla en fazla ${PC.maxActivePerPair} açık sözleşme`);
      const mc = (await t.query<any>("select band_lo, band_hi from market_config where id=1")).rows[0]; const total = r2(d.qty * d.unit_price);
      const id = await withStates(t, [uid], now(), { cmd: "pc_offer", idem: `pc-of-${d.key}` }, async (st) => { const s = st[uid]; if (!s.businesses.some((b) => b.uid === d.buyer_biz)) throw new HttpErr(422, "Teslim alacak işletme bulunamadı");
        const ref = PR.spot(d.pid, s.day); if (d.unit_price < ref * Number(mc.band_lo) || d.unit_price > ref * Number(mc.band_hi)) throw new HttpErr(422, `Fiyat bandı dışında (${r2(ref * Number(mc.band_lo))} – ${r2(ref * Number(mc.band_hi))})`);
        if (s.money < total) throw new HttpErr(422, "Emanet için nakit yetersiz"); s.money -= total;
        return (await t.query<{ id: string }>("insert into p_contracts(buyer_id, seller_id, buyer_biz, pid, qty, unit_price, escrow, deadline_hours) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id", [uid, to.id, d.buyer_biz, d.pid, d.qty, dec2(d.unit_price), dec2(total), d.hours])).rows[0].id; });
      return { id, escrow: total };
    }); });
  }));
  const dec2 = (n: number) => (Math.round(n * 100) / 100).toFixed(2);

  app.post("/v1/pcontract/:id/accept", { ...pre, ...lim(10) }, guard(async (req) => {
    const uid = uidOf(req), id = z.string().uuid().safeParse((req.params as any).id); if (!id.success) throw new HttpErr(400, "invalid");
    return db.tx(async (t) => { const c = await get(t, id.data); if (c.seller_id !== uid || c.status !== "teklif") throw new HttpErr(409, "Teklif geçerli değil");
      const col = r2(Number(c.escrow) * PC.collateralPct);
      await withStates(t, [uid], now(), { cmd: "pc_accept", idem: `pc-ac-${c.id}` }, (st) => { if (st[uid].money < col) throw new HttpErr(422, `Teminat için ${col} TL nakit gerekir`); st[uid].money -= col; });
      await t.query("update p_contracts set status='aktif', collateral=$2, due_at=$3 where id=$1", [c.id, dec2(col), new Date(now() + c.deadline_hours * 3600_000).toISOString()]); return { ok: true, collateral: col };
    });
  }));
  app.post("/v1/pcontract/:id/decline", { ...pre, ...lim(10) }, guard(async (req) => {
    const uid = uidOf(req), id = z.string().uuid().safeParse((req.params as any).id); if (!id.success) throw new HttpErr(400, "invalid");
    return db.tx(async (t) => { const c = await get(t, id.data); if (c.status !== "teklif" || (c.seller_id !== uid && c.buyer_id !== uid)) throw new HttpErr(409, "Teklif geçerli değil"); await cancelOffer(t, now(), c, c.seller_id === uid ? "reddedildi" : "iptal"); return { ok: true }; });
  }));
  /** Satıcı teslim eder: stok satıcının işletmesinden düşer, alıcının işletmesine eklenir; teslim edilen kısım için emanetten (komisyon düşülerek) ödenir. */
  app.post("/v1/pcontract/:id/deliver", { ...pre, ...lim(30) }, guard(async (req) => {
    const uid = uidOf(req), id = z.string().uuid().safeParse((req.params as any).id), b = z.object({ key: K, qty: z.number().int().min(1).max(100000), biz_uid: z.string().max(40) }).safeParse(req.body); if (!id.success || !b.success) throw new HttpErr(400, "invalid");
    await sweepContracts(db, now());
    return db.tx(async (t) => { return idem(t, uid, b.data.key, async () => {
      const c = await get(t, id.data); if (c.seller_id !== uid || c.status !== "aktif") throw new HttpErr(409, "Sözleşme aktif değil"); const q = b.data.qty; if (q > c.qty - c.delivered) throw new HttpErr(422, `Kalan teslimat ${c.qty - c.delivered}`);
      const pay = r2(q * Number(c.unit_price)), f = r2(pay * (await fee(t)));
      await withStates(t, [c.buyer_id, uid], now(), { cmd: "pc_deliver", idem: `pc-dl-${b.data.key}` }, (st) => {
        const sb = st[uid].businesses.find((x) => x.uid === b.data.biz_uid); if (!sb) throw new HttpErr(422, "İşletme bulunamadı"); const bb = st[c.buyer_id].businesses.find((x) => x.uid === c.buyer_biz) ?? st[c.buyer_id].businesses[0]; if (!bb) throw new HttpErr(422, "Alıcının teslim işletmesi yok");
        if (PR.invCount(bb) + q > PR.warehouseCap(bb) + 1e-9) throw new HttpErr(422, "Alıcının deposu dolu"); const tk = PR.take(sb, c.pid, q); if (!tk) throw new HttpErr(422, "Yetersiz stok");
        PR.addLot(bb, c.pid, q, pay / q, st[c.buyer_id].day); st[uid].money += pay - f; sb.totalEarned += pay - f - tk.cost; });
      const nd = c.delivered + q, done = nd >= c.qty; await t.query("update p_contracts set delivered=$2, escrow=escrow-$3 where id=$1", [c.id, nd, dec2(pay)]);
      if (done) { await withStates(t, [uid], now(), { cmd: "pc_done", idem: `pc-dn-${c.id}` }, (st) => { st[uid].money += Number(c.collateral); }); await t.query("update p_contracts set status='tamam', collateral=0, closed_at=$2 where id=$1", [c.id, new Date(now()).toISOString()]); }
      await t.query("insert into market_trades(listing_id, buyer_id, seller_id, pid, qty, unit_price, fee, kind) values (null,$1,$2,$3,$4,$5,$6,'sozlesme')", [c.buyer_id, uid, c.pid, q, dec2(Number(c.unit_price)), dec2(f)]);
      return { delivered: nd, done };
    }); });
  }));
  app.get("/v1/pcontract", { ...pre, ...lim(30) }, guard(async (req) => { await sweepContracts(db, now()); const uid = uidOf(req);
    return { fee_pct: await fee(db), collateral_pct: PC.collateralPct, rows: (await db.query(`select c.id, c.pid, c.qty, c.delivered, c.unit_price::text, c.escrow::text, c.collateral::text, c.status, c.due_at, (c.buyer_id=$1) as mine_buyer, ub.username as buyer, us.username as seller from p_contracts c join users ub on ub.id=c.buyer_id join users us on us.id=c.seller_id where c.buyer_id=$1 or c.seller_id=$1 order by c.created_at desc limit 50`, [uid])).rows }; }));
}
