/** Oyuncular arası İŞLETME satışı. Kurallar: işletme ilanla birlikte emanete alınır (satılana dek gelir üretmez → ilan maliyetsiz değil); fiyat değerin %60–160'ı;
 *  alıcı seviye/işletme sayısı/ülke girişi şartlarını sağlamalı; %5 komisyon yok edilir; marka/holding/franchise/ortak şirket bağlı işletme satılamaz; aynı çift 7 günde ≤2 satış. */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import * as E from "../../mobile-app/src/engine/economy";
import { ECON, playerLevel } from "../../mobile-app/src/engine/xp";
import { SECTOR_MAP } from "../../mobile-app/src/engine/data";
import { entryCheck, countryOfCity } from "../../mobile-app/src/engine/world";
import type { Business } from "../../mobile-app/src/engine/types";
import type { Db } from "./db.js";
import { dec } from "./game.js";
import { withStates, HttpErr } from "./market.js";

const r2 = (n: number) => Math.round(n * 100) / 100;
export const BS = { lo: 0.6, hi: 1.6, fee: 0.05, maxHours: 72, maxOpen: 3, pairWeek: 2 };
export async function sweepSales(db: Db, nowMs: number) {
  const due = (await db.query<any>("select id from biz_sales where status='acik' and expires_at <= $1", [new Date(nowMs).toISOString()])).rows;
  for (const d of due) await db.tx(async (t) => { const x = (await t.query<any>("select * from biz_sales where id=$1 for update", [d.id])).rows[0]; if (x?.status === "acik") await giveBack(t, nowMs, x, "suresi_doldu"); });
}
async function giveBack(t: Db, nowMs: number, x: any, status: string) {
  await withStates(t, [x.seller_id], nowMs, { cmd: "bizsale_return", idem: `bs-ret-${x.id}` }, (st) => { const s = st[x.seller_id], b: Business = x.snapshot; b.uid = `b${s.seq++}`; s.businesses.push(b); });
  await t.query("update biz_sales set status=$2, closed_at=$3 where id=$1", [x.id, status, new Date(nowMs).toISOString()]);
}

export async function bizsaleRoutes(app: FastifyInstance, now: () => number, rateScale = 1) {
  const db: Db = app.db, pre = { preHandler: app.authUser }, uidOf = (r: any) => (r.user as { sub: string }).sub;
  const lim = (max: number) => ({ config: { rateLimit: { max: max * rateScale, timeWindow: "1 minute" } } });
  const guard = (fn: (req: any, rep: any) => Promise<any>) => async (req: any, rep: any) => { try { return await fn(req, rep); } catch (e) { if (e instanceof HttpErr) return rep.code(e.code).send({ error: e.message }); throw e; } };
  const K = z.string().min(8).max(64).regex(/^[\w-]+$/);
  const idem = async (t: Db, uid: string, key: string, fn: () => Promise<any>) => { const k = `bs:${key}`; const d = (await t.query<{ response: unknown }>("select response from market_idem where user_id=$1 and key=$2", [uid, k])).rows[0]; if (d) return d.response; const out = await fn(); await t.query("insert into market_idem(user_id, key, response) values ($1,$2,$3)", [uid, k, JSON.stringify(out ?? {})]); return out; };

  app.post("/v1/bizsale/list", { ...pre, ...lim(5) }, guard(async (req) => {
    const p = z.object({ key: K, biz_uid: z.string().max(40), price: z.number().positive().max(1e12), hours: z.number().int().min(1).max(BS.maxHours) }).safeParse(req.body); if (!p.success) throw new HttpErr(400, "Geçersiz ilan"); const uid = uidOf(req), d = p.data;
    await sweepSales(db, now());
    return db.tx(async (t) => idem(t, uid, d.key, async () => {
      if (Number((await t.query<any>("select count(*) n from biz_sales where seller_id=$1 and status='acik'", [uid])).rows[0].n) >= BS.maxOpen) throw new HttpErr(422, `En fazla ${BS.maxOpen} açık işletme ilanı`);
      const id = await withStates(t, [uid], now(), { cmd: "bizsale_list", idem: `bs-ls-${d.key}` }, async (st) => {
        const s = st[uid], i = s.businesses.findIndex((x) => x.uid === d.biz_uid); if (i < 0) throw new HttpErr(422, "İşletme bulunamadı"); const b = s.businesses[i];
        if (b.brand || b.hold || b.fr || b.co || b.lease) throw new HttpErr(422, "Marka/iştirak/franchise/ortak şirket/kiralık mekânlı işletme satılamaz"); if (b.lst?.some((l) => l.qty - l.sold > 0)) throw new HttpErr(422, "Açık pazar ilanı olan işletme satılamaz; önce ilanları kapat");
        const val = E.businessValue(b); if (d.price < val * BS.lo || d.price > val * BS.hi) throw new HttpErr(422, `Fiyat değerin %${BS.lo * 100}–%${BS.hi * 100} aralığında olmalı (${Math.round(val * BS.lo)} – ${Math.round(val * BS.hi)})`);
        s.businesses.splice(i, 1); if (s.hq === b.city && !s.businesses.some((x) => x.city === b.city)) s.hq = s.businesses[0]?.city ?? s.hq;
        return (await t.query<{ id: string }>("insert into biz_sales(seller_id, snapshot, price, sector, city, expires_at) values ($1,$2,$3,$4,$5,$6) returning id", [uid, JSON.stringify(b), dec(d.price), b.type, b.city ?? 0, new Date(now() + d.hours * 3600_000).toISOString()])).rows[0].id; });
      return { id };
    }));
  }));
  app.get("/v1/bizsale", { ...pre, ...lim(30) }, guard(async (req) => { await sweepSales(db, now()); const uid = uidOf(req);
    return { fee_pct: BS.fee, rows: (await db.query(`select b.id, b.sector, b.city, b.price::text, b.expires_at, (b.seller_id=$1) as mine, b.status, b.snapshot->>'name' as name, (b.snapshot->>'level')::int as level, (b.snapshot->>'stars')::int as stars, (b.snapshot->>'staff')::int as staff, u.username as seller
      from biz_sales b join users u on u.id=b.seller_id where (b.status='acik') or (b.seller_id=$1 and b.status<>'acik' and b.closed_at > now() - interval '3 days') order by b.created_at desc limit 60`, [uid])).rows }; }));
  app.post("/v1/bizsale/:id/cancel", { ...pre, ...lim(10) }, guard(async (req) => { const id = z.string().uuid().safeParse((req.params as any).id); if (!id.success) throw new HttpErr(400, "invalid");
    return db.tx(async (t) => { const x = (await t.query<any>("select * from biz_sales where id=$1 for update", [id.data])).rows[0]; if (!x || x.seller_id !== uidOf(req) || x.status !== "acik") throw new HttpErr(409, "İlan geçerli değil"); await giveBack(t, now(), x, "iptal"); return { ok: true }; }); }));
  app.post("/v1/bizsale/:id/buy", { ...pre, ...lim(10) }, guard(async (req) => {
    const id = z.string().uuid().safeParse((req.params as any).id), k = K.safeParse((req.body as any)?.key); if (!id.success || !k.success) throw new HttpErr(400, "invalid"); const uid = uidOf(req); await sweepSales(db, now());
    return db.tx(async (t) => idem(t, uid, k.data, async () => {
      const x = (await t.query<any>("select * from biz_sales where id=$1 for update", [id.data])).rows[0]; if (!x || x.status !== "acik") throw new HttpErr(409, "İlan artık geçerli değil"); if (x.seller_id === uid) throw new HttpErr(422, "Kendi işletmeni alamazsın");
      const pair = Number((await t.query<any>("select count(*) n from biz_sales where status='satildi' and closed_at > $3 and ((seller_id=$1 and buyer_id=$2) or (seller_id=$2 and buyer_id=$1))", [uid, x.seller_id, new Date(now() - 7 * 86400_000).toISOString()])).rows[0].n); if (pair >= BS.pairWeek) throw new HttpErr(429, "Aynı oyuncuyla 7 günde en fazla 2 işletme satışı");
      const price = Number(x.price), fee = r2(price * BS.fee);
      await withStates(t, [uid, x.seller_id], now(), { cmd: "bizsale_buy", idem: `bs-by-${x.id}` }, (st) => {
        const me = st[uid], b: Business = x.snapshot, sec = SECTOR_MAP[b.type], lvl = playerLevel(me.xp);
        if (!sec) throw new HttpErr(422, "Sektör geçersiz"); const need = ECON.unlock[b.type] ?? sec.reqLevel; if (lvl < need) throw new HttpErr(422, `Oyuncu seviyesi ${need} gerekli`);
        if (me.businesses.length >= E.maxBusinesses(lvl)) throw new HttpErr(422, `Bu seviyede en fazla ${E.maxBusinesses(lvl)} işletme`);
        const ent = entryCheck(me, lvl, countryOfCity(b.city ?? 1).id); if (!ent.ok) throw new HttpErr(422, `${countryOfCity(b.city ?? 1).name}: ${ent.reasons.join(", ")}`);
        if (me.money < price) throw new HttpErr(422, "Yetersiz nakit"); me.money -= price; st[x.seller_id].money += price - fee;
        b.uid = `b${me.seq++}`; b.paused = false; b.pending = 0; me.businesses.push(b); if (!me.hq) me.hq = b.city;
      });
      await t.query("update biz_sales set status='satildi', buyer_id=$2, closed_at=$3 where id=$1", [x.id, uid, new Date(now()).toISOString()]);
      await t.query("insert into market_trades(listing_id, buyer_id, seller_id, pid, qty, unit_price, fee, kind) values (null,$1,$2,$3,1,$4,$5,'isletme')", [uid, x.seller_id, `biz:${x.sector}`, dec(price), dec(fee)]);
      return { ok: true };
    }));
  }));
}
