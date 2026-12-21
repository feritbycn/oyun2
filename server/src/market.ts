/**
 * Aşama 9: gerçek oyuncu pazarı, pazarlık, açık artırma ve ihale. Sanal oyun parası; hepsi sunucuda, tek DB işleminde, ilgili oyuncu satırları kilitli (sıralı) yürür.
 * Stok ve ödeme ESCROW'dadır (ilan/teklif/teminat anında rezerve). Süre kontrolü sunucu saatiyledir; vadesi geçenler her istekte "süpürülür" (lazy sweep).
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import * as E from "../../mobile-app/src/engine/economy";
import * as PR from "../../mobile-app/src/engine/production";
import type { GameState } from "../../mobile-app/src/engine/types";
import type { Db } from "./db.js";
import { advanceTo, dec, ledger } from "./game.js";

export class HttpErr extends Error { constructor(public code: number, msg: string, public riskEv?: { uid: string; kind: string; detail: unknown }) { super(msg); } }
const r2 = (n: number) => Math.round(n * 100) / 100;
type States = Record<string, GameState>;
type Row = { user_id: string; state: GameState; version: string };

/** Oyuncu satırlarını sıralı kilitle, sunucu saatine ilerlet, fn içinde değiştir, hepsini kaydet + deftere yaz. */
export async function withStates<T>(t: Db, uids: string[], nowMs: number, tag: { cmd: string; idem: string }, fn: (st: States) => Promise<T> | T): Promise<T> {
  const ids = [...new Set(uids)].sort(); const rows: Record<string, Row> = {}, st: States = {}, before: States = {};
  for (const id of ids) { const r = (await t.query<Row>("select user_id, state, version from game_state where user_id=$1 for update", [id])).rows[0]; if (!r) throw new HttpErr(422, "Oyuncunun oyun durumu yok"); rows[id] = r; st[id] = advanceTo(r.state, nowMs); before[id] = structuredClone(st[id]); }
  const out = await fn(st);
  for (const id of ids) {
    const s = st[id]; s.money = r2(s.money); if (!(Math.abs(s.money) < 9e15)) throw new HttpErr(422, "Tutar sınırı"); if (s.money < -1e-6) throw new HttpErr(422, "Yetersiz nakit");
    const v = Number(rows[id].version) + 1; await t.query("update game_state set state=$2, version=$3, updated_at=now() where user_id=$1", [id, JSON.stringify(s), v]);
    await ledger(t, id, "market", tag.cmd, `${tag.idem}:${id}`, before[id], s, v, { cmd: tag.cmd });
  }
  return out;
}
const bizOf = (s: GameState, uid: string) => { const b = s.businesses.find((x) => x.uid === uid); if (!b) throw new HttpErr(422, "İşletme bulunamadı"); return b; };
const cap = (s: GameState, b: ReturnType<typeof bizOf>, add: number) => { if (PR.invCount(b) + add > PR.warehouseCap(b) + 1e-9) throw new HttpErr(422, `Depo kapasitesi yetmez (${PR.warehouseCap(b)})`); void s; };

export async function marketRoutes(app: FastifyInstance, now: () => number, rateScale = 1) {
  const db = app.db; const uidOf = (req: any) => (req.user as { sub: string }).sub;
  const lim = (max: number) => ({ config: { rateLimit: { max: max * rateScale, timeWindow: "1 minute" } } });
  const cfg = async (t: Db) => (await t.query<{ fee_pct: string; band_lo: string; band_hi: string; max_listings: number }>("select fee_pct, band_lo, band_hi, max_listings from market_config where id=1")).rows[0];
  const guard = (fn: (req: any, rep: any) => Promise<any>) => async (req: any, rep: any) => { try { return await fn(req, rep); } catch (e) { if (e instanceof HttpErr) { if (e.riskEv) await db.query("insert into risk_events(user_id, kind, detail) values ($1,$2,$3)", [e.riskEv.uid, e.riskEv.kind, JSON.stringify(e.riskEv.detail)]); return rep.code(e.code).send({ error: e.message }); } throw e; } };
  const idem = async (t: Db, uid: string, key: string, fn: () => Promise<any>) => {
    const d = (await t.query<{ response: unknown }>("select response from market_idem where user_id=$1 and key=$2", [uid, key])).rows[0]; if (d) return d.response;
    const out = await fn(); await t.query("insert into market_idem(user_id, key, response) values ($1,$2,$3)", [uid, key, JSON.stringify(out ?? {})]); return out;
  };
    const K = z.string().min(8).max(64).regex(/^[\w-]+$/);

  // ---------- süpürme: vadesi geçen ilan/teklif/açık artırma/ihale ----------
  async function returnStock(t: Db, nowMs: number, sellerId: string, bizUid: string, pid: string, qty: number, unitCost: number, tag: string) {
    await withStates(t, [sellerId], nowMs, { cmd: "market_return", idem: tag }, (st) => { const s = st[sellerId]; const b = s.businesses.find((x) => x.uid === bizUid) ?? s.businesses[0]; if (b && qty > 0) PR.addLot(b, pid, qty, unitCost, s.day); });
  }
  async function refundOffer(t: Db, nowMs: number, o: { id: string; buyer_id: string; escrow: string }, status: string) {
    await withStates(t, [o.buyer_id], nowMs, { cmd: "offer_refund", idem: `of-${o.id}-${status}` }, (st) => { st[o.buyer_id].money += Number(o.escrow); });
    await t.query("update market_offers set status=$2 where id=$1", [o.id, status]);
  }
  async function settleAuction(t: Db, nowMs: number, a: any) {
    if (!a.bidder_id) { await returnStock(t, nowMs, a.seller_id, a.biz_uid, a.pid, a.qty, Number(a.cost_basis), `au-ret-${a.id}`); await t.query("update auctions set status='bitti' where id=$1", [a.id]); return; }
    const c = await cfg(t), total = Number(a.current_bid), fee = r2(total * Number(c.fee_pct));
    await withStates(t, [a.seller_id, a.bidder_id], nowMs, { cmd: "auction_settle", idem: `au-set-${a.id}` }, (st) => {
      const buyer = st[a.bidder_id], seller = st[a.seller_id]; const bb = buyer.businesses.find((x) => x.uid === a.bidder_biz) ?? buyer.businesses[0];
      if (bb) PR.addLot(bb, a.pid, a.qty, total / a.qty, buyer.day); seller.money += total - fee;
      const sb = seller.businesses.find((x) => x.uid === a.biz_uid); if (sb) sb.totalEarned += total - fee - Number(a.cost_basis) * a.qty;
    });
    await t.query("insert into market_trades(listing_id, buyer_id, seller_id, pid, qty, unit_price, fee, kind) values (null,$1,$2,$3,$4,$5,$6,'muzayede')", [a.bidder_id, a.seller_id, a.pid, a.qty, dec(total / a.qty), dec(fee)]);
    await t.query("update auctions set status='bitti' where id=$1", [a.id]);
  }
  async function sweep(t: Db) {
    const nowMs = now(), ts = new Date(nowMs).toISOString();
    for (const l of (await t.query<any>("select * from market_listings where status='acik' and expires_at <= $1 order by expires_at limit 20 for update", [ts])).rows) {
      for (const o of (await t.query<any>("select id, buyer_id, escrow from market_offers where listing_id=$1 and status='acik'", [l.id])).rows) await refundOffer(t, nowMs, o, "bitti");
      await returnStock(t, nowMs, l.seller_id, l.biz_uid, l.pid, l.qty, Number(l.cost_basis), `ls-exp-${l.id}`); await t.query("update market_listings set status='bitti', qty=0 where id=$1", [l.id]);
    }
    for (const o of (await t.query<any>("select id, buyer_id, escrow from market_offers where status='acik' and expires_at <= $1 limit 20 for update", [ts])).rows) await refundOffer(t, nowMs, o, "bitti");
    for (const a of (await t.query<any>("select * from auctions where status='acik' and ends_at <= $1 order by ends_at limit 10 for update", [ts])).rows) await settleAuction(t, nowMs, a);
    await settleTenders(t, nowMs);
  }

  // ---------- ilan / satın alma ----------
  const tradable = (pid: string) => !!PR.PRODUCTS[pid] && pid !== "energy";
  app.post("/v1/market/list", { preHandler: app.authUser, ...lim(20) }, guard(async (req, rep) => {
    const p = z.object({ key: K, biz_uid: z.string().max(40), pid: z.string().max(20), qty: z.number().int().min(1).max(100000), unit_price: z.number().positive().max(1e9), hours: z.number().int().min(1).max(72) }).safeParse(req.body);
    if (!p.success || !tradable(p.data.pid)) return rep.code(400).send({ error: "invalid" }); const uid = uidOf(req), d = p.data;
    return db.tx(async (t) => { await sweep(t); return idem(t, uid, d.key, async () => {
      const c = await cfg(t); const open = Number((await t.query<{ n: string }>("select count(*) n from market_listings where seller_id=$1 and status='acik'", [uid])).rows[0].n); if (open >= c.max_listings) throw new HttpErr(422, `En fazla ${c.max_listings} açık ilan`);
      const id = await withStates(t, [uid], now(), { cmd: "market_list", idem: `ls-${d.key}` }, async (st) => {
        const s = st[uid], b = bizOf(s, d.biz_uid);
        const ref = PR.spot(d.pid, s.day); if (d.unit_price < ref * Number(c.band_lo) || d.unit_price > ref * Number(c.band_hi)) throw new HttpErr(422, `Fiyat bandı dışında (${r2(ref * Number(c.band_lo))} – ${r2(ref * Number(c.band_hi))})`);
        const tk = PR.take(b, d.pid, d.qty); if (!tk) throw new HttpErr(422, "Yetersiz stok");
        const city = b.city ?? 0, country = city >= 1000 ? String(Math.floor((city - 1) / 1000)) : "TR";
        const ins = await t.query<{ id: string }>("insert into market_listings(seller_id, biz_uid, pid, qty, unit_price, cost_basis, city, country, expires_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id",
          [uid, d.biz_uid, d.pid, d.qty, dec(d.unit_price), (tk.cost / d.qty).toFixed(4), city, country, new Date(now() + d.hours * 3600_000).toISOString()]); return ins.rows[0].id;
      }); return { id };
    }); });
  }));

  app.get("/v1/market", { preHandler: app.authUser, ...lim(60) }, guard(async (req) => {
    const q = z.object({ pid: z.string().max(20).optional(), scope: z.enum(["global", "country", "city"]).default("global"), city: z.coerce.number().int().optional(), country: z.string().max(4).optional(), mine: z.string().optional() }).parse(req.query);
    const uid = uidOf(req); await db.tx((t) => sweep(t));
    const rows = (await db.query<any>(`select l.id, l.pid, l.qty, l.unit_price::float up, l.city, l.country, l.expires_at, u.username seller, (l.seller_id=$1) mine from market_listings l join users u on u.id=l.seller_id
      where l.status='acik' and l.qty>0 and ($2::text is null or l.pid=$2) and ($3::text <> 'city' or l.city=$4) and ($3::text <> 'country' or l.country=$5) and ($6::text is null or l.seller_id=$1) order by l.unit_price asc limit 100`,
      [uid, q.pid ?? null, q.scope, q.city ?? 0, q.country ?? "TR", q.mine ? "1" : null])).rows;
    return { source: "gercek_oyuncu", rows: rows.map((r) => ({ ...r, ref: PR.spot(r.pid, 0) })) };
  }));
  app.get("/v1/market/history", { preHandler: app.authUser, ...lim(60) }, guard(async (req) => {
    const q = z.object({ pid: z.string().max(20) }).parse(req.query);
    return { rows: (await db.query("select unit_price::float up, qty, kind, created_at from market_trades where pid=$1 order by id desc limit 50", [q.pid])).rows };
  }));

  /** Ortak işlem: ilan stoğundan alıcıya devret (escrow'dan). payer: alıcı kasadan öder (doğrudan alım) ya da teklif escrow'u kullanılır. */
  async function executeTrade(t: Db, nowMs: number, l: any, buyerId: string, buyerBiz: string, qty: number, unit: number, fromEscrow: boolean, tag: string, kind: string) {
    const c = await cfg(t), total = r2(qty * unit), fee = r2(total * Number(c.fee_pct));
    await withStates(t, [buyerId, l.seller_id], nowMs, { cmd: "market_trade", idem: tag }, (st) => {
      const buyer = st[buyerId], seller = st[l.seller_id], bb = bizOf(buyer, buyerBiz); cap(buyer, bb, qty);
      if (!fromEscrow) { if (buyer.money < total) throw new HttpErr(422, "Yetersiz nakit"); buyer.money -= total; }
      PR.addLot(bb, l.pid, qty, unit, buyer.day); seller.money += total - fee;
      const sb = seller.businesses.find((x) => x.uid === l.biz_uid); if (sb) sb.totalEarned += total - fee - Number(l.cost_basis) * qty;
    });
    await t.query("insert into market_trades(listing_id, buyer_id, seller_id, pid, qty, unit_price, fee, kind) values ($1,$2,$3,$4,$5,$6,$7,$8)", [l.id, buyerId, l.seller_id, l.pid, qty, dec(unit), dec(fee), kind]);
    const left = l.qty - qty; await t.query("update market_listings set qty=$2, status=$3 where id=$1", [l.id, left, left <= 0 ? "satildi" : "acik"]); l.qty = left;
  }
  async function pairGuard(t: Db, a: string, b: string) {
    if (a === b) throw new HttpErr(422, "Kendi ilanınla işlem yapılamaz", { uid: a, kind: "self_trade", detail: {} });
    const n = Number((await t.query<{ n: string }>("select count(*) n from market_trades where created_at > now() - interval '24 hours' and ((buyer_id=$1 and seller_id=$2) or (buyer_id=$2 and seller_id=$1))", [a, b])).rows[0].n);
    if (n >= 10) throw new HttpErr(429, "Aynı oyuncuyla günlük işlem sınırı doldu (inceleme)", { uid: a, kind: "market_pair", detail: { with: b, trades24h: n } });
  }
  app.post("/v1/market/buy", { preHandler: app.authUser, ...lim(30) }, guard(async (req, rep) => {
    const p = z.object({ key: K, listing_id: z.string().uuid(), qty: z.number().int().min(1).max(100000), biz_uid: z.string().max(40) }).safeParse(req.body); if (!p.success) return rep.code(400).send({ error: "invalid" });
    const uid = uidOf(req), d = p.data;
    return db.tx(async (t) => { await sweep(t); return idem(t, uid, d.key, async () => {
      const l = (await t.query<any>("select * from market_listings where id=$1 for update", [d.listing_id])).rows[0]; if (!l || l.status !== "acik" || l.qty <= 0) throw new HttpErr(409, "İlan artık geçerli değil");
      await pairGuard(t, uid, l.seller_id); if (d.qty > l.qty) throw new HttpErr(409, `İlanda yalnız ${l.qty} adet var`);
      await executeTrade(t, now(), l, uid, d.biz_uid, d.qty, Number(l.unit_price), false, `buy-${d.key}`, "liste"); return { ok: true, left: l.qty };
    }); });
  }));
  app.post("/v1/market/:id/cancel", { preHandler: app.authUser, ...lim(20) }, guard(async (req, rep) => {
    const id = z.string().uuid().safeParse((req.params as any).id), k = K.safeParse((req.body as any)?.key); if (!id.success || !k.success) return rep.code(400).send({ error: "invalid" }); const uid = uidOf(req);
    return db.tx(async (t) => idem(t, uid, k.data, async () => {
      const l = (await t.query<any>("select * from market_listings where id=$1 for update", [id.data])).rows[0]; if (!l || l.seller_id !== uid) throw new HttpErr(404, "İlan bulunamadı"); if (l.status !== "acik") throw new HttpErr(409, "İlan zaten kapalı");
      for (const o of (await t.query<any>("select id, buyer_id, escrow from market_offers where listing_id=$1 and status='acik'", [l.id])).rows) await refundOffer(t, now(), o, "bitti");
      await returnStock(t, now(), uid, l.biz_uid, l.pid, l.qty, Number(l.cost_basis), `ls-can-${l.id}`); await t.query("update market_listings set status='iptal', qty=0 where id=$1", [l.id]); return { ok: true };
    }));
  }));

  // ---------- pazarlık (teklif; ödeme escrow'da) ----------
  app.post("/v1/market/offer", { preHandler: app.authUser, ...lim(20) }, guard(async (req, rep) => {
    const p = z.object({ key: K, listing_id: z.string().uuid(), qty: z.number().int().min(1).max(100000), unit_price: z.number().positive().max(1e9), biz_uid: z.string().max(40) }).safeParse(req.body); if (!p.success) return rep.code(400).send({ error: "invalid" });
    const uid = uidOf(req), d = p.data;
    return db.tx(async (t) => { await sweep(t); return idem(t, uid, d.key, async () => {
      const l = (await t.query<any>("select * from market_listings where id=$1 for update", [d.listing_id])).rows[0]; if (!l || l.status !== "acik") throw new HttpErr(409, "İlan geçerli değil"); await pairGuard(t, uid, l.seller_id);
      if (d.qty > l.qty) throw new HttpErr(409, "İlanda yeterli adet yok"); const c = await cfg(t), ref = PR.spot(l.pid, 0);
      if (d.unit_price < Number(l.unit_price) * 0.5 || d.unit_price > Number(l.unit_price)) throw new HttpErr(422, "Teklif, ilan fiyatının %50–%100'ü arasında olmalı"); void c; void ref;
      if (Number((await t.query<{ n: string }>("select count(*) n from market_offers where buyer_id=$1 and status='acik'", [uid])).rows[0].n) >= 5) throw new HttpErr(422, "En fazla 5 açık teklif");
      const esc = r2(d.qty * d.unit_price);
      await withStates(t, [uid], now(), { cmd: "offer_escrow", idem: `of-${d.key}` }, (st) => { const s = st[uid]; bizOf(s, d.biz_uid); if (s.money < esc) throw new HttpErr(422, "Yetersiz nakit"); s.money -= esc; });
      const r = await t.query<{ id: string }>("insert into market_offers(listing_id, buyer_id, biz_uid, qty, unit_price, escrow, expires_at) values ($1,$2,$3,$4,$5,$6,$7) returning id", [l.id, uid, d.biz_uid, d.qty, dec(d.unit_price), dec(esc), new Date(now() + 6 * 3600_000).toISOString()]);
      return { id: r.rows[0].id };
    }); });
  }));
  app.post("/v1/market/offer/:id/:act", { preHandler: app.authUser, ...lim(30) }, guard(async (req, rep) => {
    const id = z.string().uuid().safeParse((req.params as any).id), act = z.enum(["accept", "reject", "withdraw"]).safeParse((req.params as any).act), k = K.safeParse((req.body as any)?.key); if (!id.success || !act.success || !k.success) return rep.code(400).send({ error: "invalid" }); const uid = uidOf(req);
    return db.tx(async (t) => { await sweep(t); return idem(t, uid, k.data, async () => {
      const o = (await t.query<any>("select * from market_offers where id=$1 for update", [id.data])).rows[0]; if (!o) throw new HttpErr(404, "Teklif yok"); const l = (await t.query<any>("select * from market_listings where id=$1 for update", [o.listing_id])).rows[0];
      if (o.status !== "acik") throw new HttpErr(409, "Teklif artık açık değil");
      if (act.data === "withdraw") { if (o.buyer_id !== uid) throw new HttpErr(404, "Teklif yok"); await refundOffer(t, now(), o, "geri"); return { ok: true }; }
      if (!l || l.seller_id !== uid) throw new HttpErr(404, "Teklif yok");
      if (act.data === "reject") { await refundOffer(t, now(), o, "red"); return { ok: true }; }
      if (l.status !== "acik" || l.qty < o.qty) { await refundOffer(t, now(), o, "bitti"); throw new HttpErr(409, "İlanda yeterli stok kalmadı; teklif iade edildi"); }
      await executeTrade(t, now(), l, o.buyer_id, o.biz_uid, o.qty, Number(o.unit_price), true, `of-acc-${o.id}`, "teklif"); await t.query("update market_offers set status='kabul' where id=$1", [o.id]); return { ok: true };
    }); });
  }));
  app.get("/v1/market/offers", { preHandler: app.authUser, ...lim(30) }, guard(async (req) => {
    const uid = uidOf(req); return { rows: (await db.query("select o.id, o.listing_id, o.qty, o.unit_price::float up, o.status, o.expires_at, l.pid, (o.buyer_id=$1) as mine_buyer, ub.username buyer from market_offers o join market_listings l on l.id=o.listing_id join users ub on ub.id=o.buyer_id where (o.buyer_id=$1 or l.seller_id=$1) and o.status='acik' order by o.created_at desc limit 50", [uid])).rows };
  }));

  // ---------- açık artırma ----------
  const MIN_INC = 0.02, SNIPE = 60_000, MAX_EXT = 3;
  app.post("/v1/auction", { preHandler: app.authUser, ...lim(10) }, guard(async (req, rep) => {
    const p = z.object({ key: K, biz_uid: z.string().max(40), pid: z.string().max(20), qty: z.number().int().min(1).max(100000), start_price: z.number().positive().max(1e12), minutes: z.number().int().min(10).max(1440) }).safeParse(req.body);
    if (!p.success || !tradable(p.data.pid)) return rep.code(400).send({ error: "invalid" }); const uid = uidOf(req), d = p.data;
    return db.tx(async (t) => { await sweep(t); return idem(t, uid, d.key, async () => {
      const c = await cfg(t); const id = await withStates(t, [uid], now(), { cmd: "auction_create", idem: `au-${d.key}` }, async (st) => {
        const s = st[uid], b = bizOf(s, d.biz_uid), ref = PR.spot(d.pid, s.day) * d.qty; if (d.start_price < ref * Number(c.band_lo) * 0.6 || d.start_price > ref * Number(c.band_hi) * 2) throw new HttpErr(422, "Başlangıç fiyatı makul banda uymuyor");
        const tk = PR.take(b, d.pid, d.qty); if (!tk) throw new HttpErr(422, "Yetersiz stok");
        const r = await t.query<{ id: string }>("insert into auctions(seller_id, biz_uid, pid, qty, cost_basis, start_price, min_inc_pct, ends_at) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id", [uid, d.biz_uid, d.pid, d.qty, (tk.cost / d.qty).toFixed(4), dec(d.start_price), MIN_INC, new Date(now() + d.minutes * 60_000).toISOString()]); return r.rows[0].id;
      }); return { id };
    }); });
  }));
  app.post("/v1/auction/:id/bid", { preHandler: app.authUser, ...lim(60) }, guard(async (req, rep) => {
    const id = z.string().uuid().safeParse((req.params as any).id), p = z.object({ key: K, amount: z.number().positive().max(1e13), biz_uid: z.string().max(40) }).safeParse(req.body); if (!id.success || !p.success) return rep.code(400).send({ error: "invalid" });
    const uid = uidOf(req), d = p.data;
    return db.tx(async (t) => { await sweep(t); return idem(t, uid, d.key, async () => {
      const a = (await t.query<any>("select * from auctions where id=$1 for update", [id.data])).rows[0]; if (!a || a.status !== "acik" || new Date(a.ends_at).getTime() <= now()) throw new HttpErr(409, "Açık artırma bitti");
      if (a.seller_id === uid) throw new HttpErr(422, "Kendi açık artırmana teklif veremezsin", { uid, kind: "self_bid", detail: { auction: a.id } });
      if (a.bidder_id === uid) throw new HttpErr(422, "En yüksek teklif zaten sende");
      const min = a.bidder_id ? Math.max(Number(a.current_bid) * (1 + Number(a.min_inc_pct)), Number(a.current_bid) + 1) : Number(a.start_price); if (d.amount + 1e-9 < min) throw new HttpErr(422, `Minimum teklif ${r2(min)}`);
      const amount = r2(d.amount);
      await withStates(t, [uid, ...(a.bidder_id ? [a.bidder_id] : [])], now(), { cmd: "auction_bid", idem: `ab-${d.key}` }, (st) => {
        const s = st[uid]; bizOf(s, d.biz_uid); if (s.money < amount) throw new HttpErr(422, "Yetersiz nakit (teklif tutarı escrow'a alınır)"); s.money -= amount;
        if (a.bidder_id) st[a.bidder_id].money += Number(a.current_bid);                            // önceki en yüksek teklif sahibine otomatik iade
      });
      const left = new Date(a.ends_at).getTime() - now(); const ext = left <= SNIPE && a.ext < MAX_EXT;
      await t.query("update auctions set current_bid=$2, bidder_id=$3, bidder_biz=$4, ends_at=$5, ext=$6 where id=$1", [a.id, dec(amount), uid, d.biz_uid, ext ? new Date(new Date(a.ends_at).getTime() + SNIPE).toISOString() : a.ends_at, ext ? a.ext + 1 : a.ext]);
      await t.query("insert into auction_bids(auction_id, bidder_id, amount) values ($1,$2,$3)", [a.id, uid, dec(amount)]); return { ok: true, extended: ext };
    }); });
  }));
  app.post("/v1/auction/:id/cancel", { preHandler: app.authUser, ...lim(10) }, guard(async (req, rep) => {
    const id = z.string().uuid().safeParse((req.params as any).id), k = K.safeParse((req.body as any)?.key); if (!id.success || !k.success) return rep.code(400).send({ error: "invalid" }); const uid = uidOf(req);
    return db.tx(async (t) => idem(t, uid, k.data, async () => {
      const a = (await t.query<any>("select * from auctions where id=$1 for update", [id.data])).rows[0]; if (!a || a.seller_id !== uid) throw new HttpErr(404, "Bulunamadı"); if (a.status !== "acik") throw new HttpErr(409, "Kapalı");
      if (a.bidder_id) throw new HttpErr(422, "Teklif gelmiş açık artırma iptal edilemez");
      await returnStock(t, now(), uid, a.biz_uid, a.pid, a.qty, Number(a.cost_basis), `au-can-${a.id}`); await t.query("update auctions set status='iptal' where id=$1", [a.id]); return { ok: true };
    }));
  }));
  app.get("/v1/auctions", { preHandler: app.authUser, ...lim(60) }, guard(async (req) => {
    await db.tx((t) => sweep(t)); const uid = uidOf(req);
    return { rows: (await db.query("select a.id, a.pid, a.qty, a.start_price::float start_price, a.current_bid::float current_bid, a.ends_at, a.ext, (a.seller_id=$1) mine, (a.bidder_id=$1) leading, u.username seller from auctions a join users u on u.id=a.seller_id where a.status='acik' order by a.ends_at limit 50", [uid])).rows };
  }));

  // ---------- ihaleler ----------
  const KINDS: [string, string, string, number][] = [["yol", "Yol yapımı", "insaat", 12], ["egitim", "Eğitim binası", "insaat", 12], ["hastane", "Hastane inşaatı", "insaat", 12], ["filo", "Araç filosu tedariği", "galeri", 4], ["lojistik", "Lojistik hizmeti", "lojistik", 14], ["fabrika", "Fabrika kurulumu", "tekstil", 20], ["enerji", "Enerji santrali", "enerji", 6], ["sehir", "Şehir hizmeti (temizlik)", "cay", 1]];
  const TIERS: [string, number, number, number][] = [["kucuk", 1, 60_000, 1], ["orta", 20, 2_000_000, 2], ["buyuk", 50, 60_000_000, 3]];   // [ad, min seviye, bütçe, teslim ölçeği]
  const hsh = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  async function ensureTenders(t: Db, nowMs: number) {
    const day = Math.floor(nowMs / 86400_000), closes = new Date((day + 1) * 86400_000).toISOString();
    for (let i = 0; i < KINDS.length; i++) {
      const [kind, title, sector, minStaff] = KINDS[i], h = hsh(kind + day), tier = TIERS[h % 3 === 2 && i % 3 ? 1 : h % 3];
      const sec = kind === "sehir" ? "cay" : sector;   // küçük başlangıç ihalesi için ucuz sektör
      await t.query("insert into tenders(id, kind, tier, title, min_level, sector, min_staff, budget, exec_pct, delivery_max, closes_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) on conflict do nothing",
        [`t${day}-${kind}`, kind, tier[0], `${title} (${tier[0]}) — oyun içi senaryo`, tier[1], sec, tier[0] === "kucuk" ? 1 : minStaff, dec(tier[2] * (1 + (h % 50) / 100)), (0.55 + (h % 10) / 100).toFixed(4), 3 + tier[3] * 2, closes]);
    }
  }
  const quality = (b: any, s: GameState) => Math.max(0.3, Math.min(1, 0.35 + 0.08 * (b.stars - 1) + Math.min(0.25, b.level / 120) + (E.satisfaction(b, s.unpaid) - 50) / 250));
  const scoreOf = (budget: number, price: number, q: number, days: number, dmax: number) => r2(50 * Math.max(0, Math.min(1, (budget - price) / (budget * 0.4))) + 30 * q + 20 * Math.max(0, Math.min(1, (dmax - days) / Math.max(1, dmax - 1))));
  async function settleTenders(t: Db, nowMs: number) {
    await ensureTenders(t, nowMs);
    for (const td of (await t.query<any>("select * from tenders where status='acik' and closes_at <= $1 limit 10 for update", [new Date(nowMs).toISOString()])).rows) {
      const bids = (await t.query<any>("select * from tender_bids where tender_id=$1 and status='acik' order by score desc, created_at asc", [td.id])).rows;
      const win = bids[0]; await t.query("update tenders set status=$2 where id=$1", [td.id, win ? "secildi" : "bos"]);
      for (const b of bids) {
        const won = b === win; const exec = r2(Number(td.budget) * Number(td.exec_pct)); let ok = won;
        await withStates(t, [b.user_id], nowMs, { cmd: "tender_settle", idem: `td-${b.id}` }, (st) => {
          const s = st[b.user_id]; if (!won) { s.money += Number(b.deposit); return; }
          const biz = s.businesses.find((x) => x.uid === b.biz_uid);
          if (!biz || s.money < exec) { ok = false; return; }                                    // uygulama maliyeti ödenemez/işletme yok: teminat yanar
          s.money -= exec;
        });
        await t.query("update tender_bids set status=$2 where id=$1", [b.id, won && ok ? "kazandi" : "kaybetti"]);
        if (won && ok) await t.query("insert into tender_contracts(tender_id, user_id, biz_uid, price, exec_cost, deposit, delivery_days, starts_at) values ($1,$2,$3,$4,$5,$6,$7,$8)", [td.id, b.user_id, b.biz_uid, b.price, dec(exec), b.deposit, b.delivery_days, new Date(nowMs).toISOString()]);
      }
    }
    // gecikme: teslim süresinin 2 katı geçtiyse iptal (teminat ve kalan ödemeler kaybı)
    await t.query("update tender_contracts set status='iptal' where status='aktif' and starts_at + (delivery_days * 2 || ' days')::interval <= $1", [new Date(nowMs).toISOString()]);
  }
  app.get("/v1/tenders", { preHandler: app.authUser, ...lim(60) }, guard(async (req) => {
    const uid = uidOf(req); await db.tx((t) => sweep(t));
    const rows = (await db.query<any>("select t.id, t.kind, t.tier, t.title, t.min_level, t.sector, t.min_staff, t.budget::float budget, t.exec_pct::float exec_pct, t.delivery_max, t.closes_at, t.status, (select count(*) from tender_bids b where b.tender_id=t.id)::int bids, (select json_build_object('price', b.price::float, 'score', b.score::float, 'status', b.status) from tender_bids b where b.tender_id=t.id and b.user_id=$1) mybid from tenders t order by t.closes_at desc, t.id limit 40", [uid])).rows;
    return { rule: "puan = 50×fiyat + 30×kalite + 20×teslim; fiyat bütçenin %60–%100'ü; kazanan en yüksek puan", rows };
  }));
  app.post("/v1/tender/:id/bid", { preHandler: app.authUser, ...lim(20) }, guard(async (req, rep) => {
    const id = z.string().max(60).safeParse((req.params as any).id), p = z.object({ key: K, biz_uid: z.string().max(40), price: z.number().positive().max(1e13), delivery_days: z.number().int().min(1).max(30) }).safeParse(req.body); if (!id.success || !p.success) return rep.code(400).send({ error: "invalid" });
    const uid = uidOf(req), d = p.data;
    return db.tx(async (t) => { await sweep(t); return idem(t, uid, d.key, async () => {
      const td = (await t.query<any>("select * from tenders where id=$1 for update", [id.data])).rows[0]; if (!td || td.status !== "acik" || new Date(td.closes_at).getTime() <= now()) throw new HttpErr(409, "İhale kapandı");
      const budget = Number(td.budget); if (d.price < budget * 0.6 || d.price > budget) throw new HttpErr(422, `Fiyat ${r2(budget * 0.6)} – ${r2(budget)} arasında olmalı`); if (d.delivery_days > td.delivery_max) throw new HttpErr(422, `Teslim en çok ${td.delivery_max} gün`);
      if ((await t.query("select 1 from tender_bids where tender_id=$1 and user_id=$2", [td.id, uid])).rows[0]) throw new HttpErr(409, "Bu ihaleye zaten teklif verdin");
      if (Number((await t.query<{ n: string }>("select count(*) n from tender_bids where user_id=$1 and status='acik'", [uid])).rows[0].n) >= 3) throw new HttpErr(422, "En fazla 3 açık ihale teklifi");
      if (Number((await t.query<{ n: string }>("select count(*) n from tender_contracts where user_id=$1 and status='aktif'", [uid])).rows[0].n) >= 2) throw new HttpErr(422, "En fazla 2 aktif ihale sözleşmesi");
      const deposit = r2(budget * 0.05), exec = r2(budget * Number(td.exec_pct)); let q = 0;
      await withStates(t, [uid], now(), { cmd: "tender_deposit", idem: `tb-${d.key}` }, (st) => {
        const s = st[uid], b = bizOf(s, d.biz_uid); if (E.playerLevel(s.xp) < td.min_level) throw new HttpErr(422, `Seviye ${td.min_level} gerekli`);
        if (b.type !== td.sector) throw new HttpErr(422, `Bu ihale için ${td.sector} sektöründe işletme gerekli`); if (b.staff < td.min_staff) throw new HttpErr(422, `En az ${td.min_staff} personel gerekli`); if (b.paused) throw new HttpErr(422, "İşletme durdurulmuş");
        if (s.money < deposit + exec) throw new HttpErr(422, `Sermaye yetersiz: teminat ${deposit} + uygulama maliyeti ${exec} nakit gerekir`); s.money -= deposit; q = quality(b, s);
      });
      await t.query("insert into tender_bids(tender_id, user_id, biz_uid, price, delivery_days, quality, score, deposit) values ($1,$2,$3,$4,$5,$6,$7,$8)", [td.id, uid, d.biz_uid, dec(d.price), d.delivery_days, q.toFixed(4), scoreOf(budget, d.price, q, d.delivery_days, td.delivery_max), dec(deposit)]);
      return { ok: true, quality: q };
    }); });
  }));
  app.get("/v1/tender/contracts", { preHandler: app.authUser, ...lim(30) }, guard(async (req) => {
    await db.tx((t) => sweep(t)); return { rows: (await db.query("select c.id, c.tender_id, c.price::float price, c.exec_cost::float exec_cost, c.deposit::float deposit, c.delivery_days, c.paid, c.starts_at, c.status from tender_contracts c where c.user_id=$1 order by c.starts_at desc limit 20", [uidOf(req)])).rows };
  }));
  /** Aşamalı ödeme: 3 dilim; k. dilim başlangıç + k×teslim/3 gün sonra talep edilir; son dilimde teminat iade. İşletme kadrosu eksikse ödeme yapılmaz. */
  app.post("/v1/tender/contract/:id/claim", { preHandler: app.authUser, ...lim(20) }, guard(async (req, rep) => {
    const id = z.string().uuid().safeParse((req.params as any).id), k = K.safeParse((req.body as any)?.key); if (!id.success || !k.success) return rep.code(400).send({ error: "invalid" }); const uid = uidOf(req);
    return db.tx(async (t) => { await sweep(t); return idem(t, uid, k.data, async () => {
      const c = (await t.query<any>("select c.*, td.min_staff from tender_contracts c join tenders td on td.id=c.tender_id where c.id=$1 for update of c", [id.data])).rows[0]; if (!c || c.user_id !== uid) throw new HttpErr(404, "Sözleşme yok"); if (c.status !== "aktif") throw new HttpErr(409, "Sözleşme kapalı");
      const due = Math.floor(((now() - new Date(c.starts_at).getTime()) / 86400_000) / (c.delivery_days / 3) + 1e-9); if (c.paid >= 3 || due <= c.paid) throw new HttpErr(422, "Henüz ödeme dilimi gelmedi");
      const part = r2(Number(c.price) / 3), last = c.paid + 1 >= 3;
      await withStates(t, [uid], now(), { cmd: "tender_claim", idem: `tc-${k.data}` }, (st) => { const s = st[uid], b = bizOf(s, c.biz_uid); if (b.staff < c.min_staff) throw new HttpErr(422, "Performans şartı: işletme kadrosu eksik"); s.money += part + (last ? Number(c.deposit) : 0); b.totalEarned += part - Number(c.exec_cost) / 3; });
      await t.query("update tender_contracts set paid=paid+1, status=$2 where id=$1", [c.id, last ? "tamam" : "aktif"]);
      if (last) await t.query("insert into weekly_events(user_id, ref, kind, day) values ($1,$2,'goal',$3) on conflict do nothing", [uid, `tender:${c.id}`, new Date(now()).toISOString().slice(0, 10)]); return { paid: part, last };
    }); });
  }));

  // ---------- yönetici ----------
  app.get("/admin/market", { preHandler: app.authAdmin }, async () => ({ config: (await db.query("select * from market_config where id=1")).rows[0], trades: (await db.query("select t.id, t.pid, t.qty, t.unit_price::text, t.fee::text, t.kind, t.created_at, ub.username buyer, us.username seller from market_trades t join users ub on ub.id=t.buyer_id join users us on us.id=t.seller_id order by t.id desc limit 100")).rows }));
  app.put("/admin/market", { preHandler: app.authAdmin }, guard(async (req, rep) => {
    const p = z.object({ fee_pct: z.number().min(0.03).max(0.06), band_lo: z.number().min(0.1).max(1), band_hi: z.number().min(1).max(10), max_listings: z.number().int().min(1).max(200) }).safeParse(req.body); if (!p.success) return rep.code(400).send({ error: "invalid" });
    await db.query("update market_config set fee_pct=$1, band_lo=$2, band_hi=$3, max_listings=$4, updated_at=now() where id=1", [p.data.fee_pct, p.data.band_lo, p.data.band_hi, p.data.max_listings]); return { ok: true };
  }));
}
