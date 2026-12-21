/** Aşama 8 eksiği: ortak şirket. Kurucu BİR işletmesinin net kârından 1–4 ortağa sabit pay verir (toplam ≤%49; kurucu çoğunlukta kalır).
 *  Ortak giriş bedelini (buy_in) kurucuya öder. Pay motorda net kârdan ayrılır (para yaratılmaz); ortak kendi payını tahsil eder. Ayrılırsa giriş bedeli iade EDİLMEZ. */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { GameState } from "../../mobile-app/src/engine/types";
import { businessValue } from "../../mobile-app/src/engine/economy";
import { CO_MAX_BP } from "../../mobile-app/src/engine/brand";
import type { Db } from "./db.js";
import { advanceTo, dec, ledger } from "./game.js";

type Row = { user_id: string; state: GameState; version: string };
class HttpErr extends Error { constructor(public code: number, msg: string) { super(msg); } }
async function lock(t: Db, ids: string[]): Promise<Record<string, Row>> {
  const out: Record<string, Row> = {};
  for (const id of [...new Set(ids)].sort()) { const r = (await t.query<Row>("select user_id, state, version from game_state where user_id=$1 for update", [id])).rows[0]; if (!r) throw new HttpErr(422, "Oyun durumu bulunamadı"); out[id] = r; }
  return out;
}
const save = (t: Db, uid: string, s: GameState, v: number) => t.query("update game_state set state=$2, version=$3, updated_at=now() where user_id=$1", [uid, JSON.stringify(s), v]);
const r2 = (x: number) => Math.round(x * 100) / 100;

export async function companyRoutes(app: FastifyInstance, now: () => number, rateScale = 1) {
  const db: Db = app.db, pre = { preHandler: app.authUser }, uidOf = (r: any) => (r.user as { sub: string }).sub;
  const lim = (max: number) => ({ config: { rateLimit: { max: max * rateScale, timeWindow: "1 minute" } } });
  const guard = (fn: (req: any, rep: any) => Promise<any>) => async (req: any, rep: any) => { try { return await fn(req, rep); } catch (e) { if (e instanceof HttpErr) return rep.code(e.code).send({ error: e.message }); throw e; } };
  const co = async (t: Db, id: string) => { const c = (await t.query<any>("select * from companies where id=$1 for update", [id])).rows[0]; if (!c) throw new HttpErr(404, "Şirket yok"); return c; };

  app.post("/v1/company/create", { ...pre, ...lim(5) }, guard(async (req) => {
    const b = z.object({ name: z.string().trim().min(3).max(40), biz_uid: z.string().min(1).max(40), partners: z.array(z.object({ to: z.string().min(1).max(40), pct: z.number().int().min(1).max(49), buy_in: z.number().int().min(0).max(1e9) })).min(1).max(4) }).safeParse(req.body);
    if (!b.success) throw new HttpErr(400, "Ad 3–40, 1–4 ortak, pay %1–49"); const uid = uidOf(req), total = b.data.partners.reduce((a, p) => a + p.pct, 0); if (total > CO_MAX_BP / 100) throw new HttpErr(422, `Ortaklara verilen toplam pay en fazla %${CO_MAX_BP / 100} (kurucu çoğunlukta kalır)`);
    return db.tx(async (t) => {
      const st = (await t.query<Row>("select state from game_state where user_id=$1", [uid])).rows[0]?.state; const biz = st?.businesses.find((x) => x.uid === b.data.biz_uid);
      if (!biz) throw new HttpErr(404, "İşletme bulunamadı"); if (biz.fr || biz.hold || biz.brand || biz.co) throw new HttpErr(422, "Bu işletme ortaklığa uygun değil (franchise/iştirak/markalı/zaten ortak)");
      for (const p of b.data.partners) { const cap = Math.round(businessValue(biz) * p.pct / 100 * 2); if (p.buy_in > cap) throw new HttpErr(422, `Giriş bedeli en çok ${cap} TL olabilir (işletme değerinin payının 2 katı) — hesaplar arası para aktarımını önlemek için`); }
      const names = b.data.partners.map((p) => p.to); if (new Set(names).size !== names.length) throw new HttpErr(422, "Aynı ortak iki kez eklenemez");
      const us: { id: string; p: (typeof b.data.partners)[0] }[] = [];
      for (const p of b.data.partners) { const u = (await t.query<{ id: string }>("select id from users where username=$1", [p.to])).rows[0]; if (!u) throw new HttpErr(404, `Oyuncu bulunamadı: ${p.to}`); if (u.id === uid) throw new HttpErr(422, "Kendini ortak ekleyemezsin"); us.push({ id: u.id, p }); }
      let id: string; try { id = String((await t.query<any>("insert into companies(name, owner_id, biz_uid) values ($1,$2,$3) returning id", [b.data.name, uid, b.data.biz_uid])).rows[0].id); } catch { throw new HttpErr(409, "Bu işletme için aktif bir ortaklık var"); }
      for (const u of us) await t.query("insert into company_partners(company_id, user_id, share_bp, buy_in) values ($1,$2,$3,$4)", [id, u.id, u.p.pct * 100, dec(u.p.buy_in)]);
      return { id };
    });
  }));

  app.get("/v1/company", { ...pre, ...lim(30) }, async (req) => {
    const uid = uidOf(req);
    return { rows: (await db.query(`select c.id, c.name, c.status, c.biz_uid, (c.owner_id=$1) as mine_owner, uo.username as owner, p.user_id, up.username as partner, p.share_bp, p.buy_in::text, p.taken::text, p.status as pstatus
      from companies c join users uo on uo.id=c.owner_id join company_partners p on p.company_id=c.id join users up on up.id=p.user_id where c.owner_id=$1 or p.user_id=$1 order by c.id desc, p.created_at limit 200`, [uid])).rows };
  });

  app.post("/v1/company/:id/accept", { ...pre, ...lim(10) }, guard(async (req) => {
    const uid = uidOf(req), id = String((req.params as any).id); if (!/^\d+$/.test(id)) throw new HttpErr(400, "invalid");
    return db.tx(async (t) => {
      const c = await co(t, id), p = (await t.query<any>("select * from company_partners where company_id=$1 and user_id=$2 for update", [id, uid])).rows[0];
      if (c.status !== "active" || !p || p.status !== "invited") throw new HttpErr(409, "Davet geçerli değil");
      const rows = await lock(t, [uid, c.owner_id]), nowMs = now(), me = advanceTo(rows[uid].state, nowMs), ow = advanceTo(rows[c.owner_id].state, nowMs), biz = ow.businesses.find((x) => x.uid === c.biz_uid);
      if (!biz) throw new HttpErr(409, "Kurucunun işletmesi artık yok"); if (biz.fr || biz.hold || biz.brand) throw new HttpErr(409, "İşletme artık ortaklığa uygun değil");
      const sum = (biz.co?.p ?? []).reduce((a, x) => a + x.bp, 0) + p.share_bp; if (sum > CO_MAX_BP) throw new HttpErr(422, "Toplam ortak payı sınırı aşılır");
      const fee = Number(p.buy_in); if (fee > Math.round(businessValue(biz) * p.share_bp / 10000 * 2)) throw new HttpErr(422, "Giriş bedeli işletme değerine göre fazla"); if (me.money < fee) throw new HttpErr(422, "Giriş bedeli için nakit yetersiz");
      const bm = structuredClone(me), bo = structuredClone(ow);
      me.money = r2(me.money - fee); ow.money = r2(ow.money + fee); biz.co = { id: String(c.id), p: [...(biz.co?.p ?? []), { u: uid, bp: p.share_bp }] };
      const vm = Number(rows[uid].version) + 1, vo = Number(rows[c.owner_id].version) + 1; await save(t, uid, me, vm); await save(t, c.owner_id, ow, vo);
      await ledger(t, uid, "company", "company_join", `co-j-${id}-${uid}`, bm, me, vm, { company: id, buy_in: fee }); await ledger(t, c.owner_id, "company", "company_buyin", `co-b-${id}-${uid}`, bo, ow, vo, { company: id, from: uid, buy_in: fee });
      await t.query("update company_partners set status='active' where company_id=$1 and user_id=$2", [id, uid]); return { ok: true };
    });
  }));
  app.post("/v1/company/:id/decline", { ...pre, ...lim(10) }, guard(async (req) => {
    const r = await db.query("update company_partners set status='declined' where company_id=$1 and user_id=$2 and status='invited' returning 1", [String((req.params as any).id), uidOf(req)]); if (!r.rows.length) throw new HttpErr(409, "Davet geçerli değil"); return { ok: true };
  }));

  /** Ortak kendi payını tahsil eder (kurucunun durumundaki birikimden). Sıfırlama + kredi tek işlemde: çift tahsilat yok. */
  const collectIn = async (t: Db, c: any, uid: string) => {
    const rows = await lock(t, [uid, c.owner_id]), nowMs = now(), me = advanceTo(rows[uid].state, nowMs), ow = advanceTo(rows[c.owner_id].state, nowMs), key = `${c.id}:${uid}`, due = r2(ow.coAccrued?.[key] ?? 0);
    if (due <= 0) return 0; const bm = structuredClone(me); ow.coAccrued![key] = 0; me.money = r2(me.money + due);
    const vm = Number(rows[uid].version) + 1, vo = Number(rows[c.owner_id].version) + 1; await save(t, uid, me, vm); await save(t, c.owner_id, ow, vo);
    await ledger(t, uid, "company", "company_collect", `co-c-${c.id}-${vm}`, bm, me, vm, { company: c.id, due }); await t.query("update company_partners set taken = taken + $3 where company_id=$1 and user_id=$2", [c.id, uid, dec(due)]); return due;
  };
  app.post("/v1/company/:id/collect", { ...pre, ...lim(20) }, guard(async (req) => db.tx(async (t) => {
    const c = await co(t, String((req.params as any).id)), p = (await t.query<any>("select status from company_partners where company_id=$1 and user_id=$2", [c.id, uidOf(req)])).rows[0]; if (!p || p.status !== "active") throw new HttpErr(403, "Aktif ortak değilsin");
    return { collected: dec(await collectIn(t, c, uidOf(req))) };
  })));
  app.post("/v1/company/:id/leave", { ...pre, ...lim(10) }, guard(async (req) => db.tx(async (t) => {
    const uid = uidOf(req), c = await co(t, String((req.params as any).id)), p = (await t.query<any>("select status from company_partners where company_id=$1 and user_id=$2 for update", [c.id, uid])).rows[0]; if (!p || p.status !== "active") throw new HttpErr(403, "Aktif ortak değilsin");
    const got = await collectIn(t, c, uid); const ow = (await lock(t, [c.owner_id]))[c.owner_id], s = advanceTo(ow.state, now()), biz = s.businesses.find((x) => x.uid === c.biz_uid);
    if (biz?.co) { biz.co.p = biz.co.p.filter((x) => x.u !== uid); if (!biz.co.p.length) delete biz.co; await save(t, c.owner_id, s, Number(ow.version) + 1); }
    await t.query("update company_partners set status='left' where company_id=$1 and user_id=$2", [c.id, uid]); return { ok: true, collected: dec(got), note: "Giriş bedeli iade edilmez" };
  })));
  app.post("/v1/company/:id/dissolve", { ...pre, ...lim(10) }, guard(async (req) => db.tx(async (t) => {
    const uid = uidOf(req), c = await co(t, String((req.params as any).id)); if (c.owner_id !== uid) throw new HttpErr(403, "Yalnız kurucu feshedebilir"); if (c.status !== "active") throw new HttpErr(409, "Zaten kapalı");
    const ow = (await lock(t, [uid]))[uid], s = advanceTo(ow.state, now()), biz = s.businesses.find((x) => x.uid === c.biz_uid); if (biz?.co?.id === String(c.id)) delete biz.co;
    await save(t, uid, s, Number(ow.version) + 1); await t.query("update companies set status='dissolved' where id=$1", [c.id]); await t.query("update company_partners set status='left' where company_id=$1 and status='invited'", [c.id]);
    return { ok: true, note: "Ortaklar biriken paylarını tahsil edebilir; giriş bedelleri iade edilmez" };
  })));

  // ===== Halka arz (kurgusal; yalnız oyun parası): kurucu net kâr payını %1'lik lotlarla ve fiyat bandında satar =====
  const IPO = { lo: 0.6, hi: 1.6, fee: 0.05, maxHolders: 20, perHolderBp: 1000, hoursMax: 168 };
  const upsertHolder = async (t: Db, cid: string, uid: string, addBp: number, buyIn: number) => {
    await t.query("insert into company_partners(company_id, user_id, share_bp, buy_in, status) values ($1,$2,$3,$4,'active') on conflict (company_id, user_id) do update set share_bp = company_partners.share_bp + $3, buy_in = company_partners.buy_in + $4, status='active'", [cid, uid, addBp, dec(buyIn)]);
  };
  app.post("/v1/company/ipo", { ...pre, ...lim(5) }, guard(async (req) => {
    const b = z.object({ name: z.string().trim().min(3).max(40), biz_uid: z.string().min(1).max(40), pct: z.number().int().min(1).max(49), price_per_pct: z.number().positive().max(1e12), hours: z.number().int().min(1).max(IPO.hoursMax) }).safeParse(req.body);
    if (!b.success) throw new HttpErr(400, "Ad 3–40, pay %1–49, süre 1–168 saat"); const uid = uidOf(req);
    return db.tx(async (t) => {
      const biz = (await t.query<Row>("select state from game_state where user_id=$1", [uid])).rows[0]?.state.businesses.find((x) => x.uid === b.data.biz_uid); if (!biz) throw new HttpErr(404, "İşletme bulunamadı");
      if (biz.fr || biz.hold || biz.brand || biz.co) throw new HttpErr(422, "Bu işletme halka arza uygun değil (franchise/iştirak/markalı/zaten ortak)");
      const fair = businessValue(biz) / 100; if (b.data.price_per_pct < fair * IPO.lo || b.data.price_per_pct > fair * IPO.hi) throw new HttpErr(422, `%1 pay fiyatı ${Math.round(fair * IPO.lo)} – ${Math.round(fair * IPO.hi)} TL aralığında olmalı (işletme değerinin %1'i ±)`);
      try { const r = await t.query<any>("insert into companies(name, owner_id, biz_uid, ipo_price_pct, ipo_left_bp, ipo_until) values ($1,$2,$3,$4,$5,$6) returning id", [b.data.name, uid, b.data.biz_uid, dec(b.data.price_per_pct), b.data.pct * 100, new Date(now() + b.data.hours * 3600_000).toISOString()]); return { id: String(r.rows[0].id) }; }
      catch { throw new HttpErr(409, "Bu işletme için aktif bir ortaklık/halka arz var"); }
    });
  }));
  app.post("/v1/company/:id/ipo-buy", { ...pre, ...lim(20) }, guard(async (req) => {
    const b = z.object({ pct: z.number().int().min(1).max(10), key: z.string().min(8).max(64).regex(/^[\w-]+$/) }).safeParse(req.body); const id = String((req.params as any).id); if (!b.success || !/^\d+$/.test(id)) throw new HttpErr(400, "Pay %1–10");
    const uid = uidOf(req);
    return db.tx(async (t) => {
      const kk = `ipo:${b.data.key}`, dup = (await t.query<any>("select response from market_idem where user_id=$1 and key=$2", [uid, kk])).rows[0]; if (dup) return dup.response;
      const c = await co(t, id); if (c.status !== "active" || !c.ipo_price_pct) throw new HttpErr(409, "Halka arz açık değil"); if (c.owner_id === uid) throw new HttpErr(422, "Kurucu kendi arzından alamaz");
      if (new Date(c.ipo_until).getTime() <= now()) throw new HttpErr(409, "Halka arz süresi doldu"); const bp = b.data.pct * 100; if (bp > c.ipo_left_bp) throw new HttpErr(409, `Arzda yalnız %${c.ipo_left_bp / 100} kaldı`);
      const mine = Number((await t.query<any>("select coalesce(sum(share_bp),0) s from company_partners where company_id=$1 and user_id=$2 and status='active'", [id, uid])).rows[0].s); if (mine + bp > IPO.perHolderBp) throw new HttpErr(422, `Bir oyuncu en fazla %${IPO.perHolderBp / 100} pay tutabilir`);
      const holders = Number((await t.query<any>("select count(*) n from company_partners where company_id=$1 and status='active'", [id])).rows[0].n); if (!mine && holders >= IPO.maxHolders) throw new HttpErr(422, "Pay sahibi sınırı doldu");
      const price = r2(b.data.pct * Number(c.ipo_price_pct)), fee = r2(price * IPO.fee), rows = await lock(t, [uid, c.owner_id]), nowMs = now(), me = advanceTo(rows[uid].state, nowMs), ow = advanceTo(rows[c.owner_id].state, nowMs), biz = ow.businesses.find((x) => x.uid === c.biz_uid);
      if (!biz) throw new HttpErr(409, "Kurucunun işletmesi artık yok"); if (me.money < price) throw new HttpErr(422, "Yetersiz nakit");
      const bm = structuredClone(me), bo = structuredClone(ow); me.money = r2(me.money - price); ow.money = r2(ow.money + price - fee);
      biz.co = biz.co ?? { id: String(c.id), p: [] }; const ex = biz.co.p.find((x) => x.u === uid); if (ex) ex.bp += bp; else biz.co.p.push({ u: uid, bp });
      const vm = Number(rows[uid].version) + 1, vo = Number(rows[c.owner_id].version) + 1; await save(t, uid, me, vm); await save(t, c.owner_id, ow, vo);
      await ledger(t, uid, "company", "ipo_buy", `ipo-b-${id}-${b.data.key}`, bm, me, vm, { company: id, pct: b.data.pct, price }); await ledger(t, c.owner_id, "company", "ipo_proceeds", `ipo-p-${id}-${uid}-${b.data.key}`, bo, ow, vo, { company: id, from: uid, price, fee });
      await upsertHolder(t, id, uid, bp, price); await t.query("update companies set ipo_left_bp = ipo_left_bp - $2 where id=$1", [id, bp]);
      const out = { ok: true, pct: b.data.pct, price }; await t.query("insert into market_idem(user_id, key, response) values ($1,$2,$3)", [uid, kk, JSON.stringify(out)]); return out;
    });
  }));
  /** İkincil devir: pay sahibi payını (tamamını ya da bir kısmını) fiyat bandında satışa koyar; satışta birikmiş payı satıcıya tahsil edilir, pay alıcıya geçer. */
  app.post("/v1/company/:id/stake/list", { ...pre, ...lim(10) }, guard(async (req) => {
    const b = z.object({ pct: z.number().int().min(1).max(10), price_per_pct: z.number().positive().max(1e12), hours: z.number().int().min(1).max(IPO.hoursMax) }).safeParse(req.body); const id = String((req.params as any).id); if (!b.success || !/^\d+$/.test(id)) throw new HttpErr(400, "invalid"); const uid = uidOf(req);
    return db.tx(async (t) => { const c = await co(t, id), p = (await t.query<any>("select share_bp from company_partners where company_id=$1 and user_id=$2 and status='active' for update", [id, uid])).rows[0]; if (!p) throw new HttpErr(403, "Pay sahibi değilsin");
      const listed = Number((await t.query<any>("select coalesce(sum(bp),0) s from company_stakes where company_id=$1 and seller_id=$2 and status='acik'", [id, uid])).rows[0].s); if (listed + b.data.pct * 100 > p.share_bp) throw new HttpErr(422, "Elindeki paydan fazlasını satışa koyamazsın");
      const st = (await t.query<{ state: GameState }>("select state from game_state where user_id=$1", [c.owner_id])).rows[0]?.state, biz = st?.businesses.find((x) => x.uid === c.biz_uid); if (!biz) throw new HttpErr(409, "Şirketin işletmesi yok");
      const fair = businessValue(biz) / 100; if (b.data.price_per_pct < fair * IPO.lo || b.data.price_per_pct > fair * IPO.hi) throw new HttpErr(422, `%1 pay fiyatı ${Math.round(fair * IPO.lo)} – ${Math.round(fair * IPO.hi)} TL aralığında olmalı`);
      const r = await t.query<any>("insert into company_stakes(company_id, seller_id, bp, price, expires_at) values ($1,$2,$3,$4,$5) returning id", [id, uid, b.data.pct * 100, dec(b.data.pct * b.data.price_per_pct), new Date(now() + b.data.hours * 3600_000).toISOString()]); return { id: String(r.rows[0].id) }; });
  }));
  app.post("/v1/company/stake/:sid/buy", { ...pre, ...lim(20) }, guard(async (req) => {
    const sid = String((req.params as any).sid); if (!/^\d+$/.test(sid)) throw new HttpErr(400, "invalid"); const uid = uidOf(req);
    return db.tx(async (t) => {
      const x = (await t.query<any>("select * from company_stakes where id=$1 for update", [sid])).rows[0]; if (!x || x.status !== "acik" || new Date(x.expires_at).getTime() <= now()) throw new HttpErr(409, "Satış geçerli değil"); if (x.seller_id === uid) throw new HttpErr(422, "Kendi payını alamazsın");
      const c = await co(t, String(x.company_id)); if (c.status !== "active") throw new HttpErr(409, "Şirket kapalı"); const sp = (await t.query<any>("select share_bp from company_partners where company_id=$1 and user_id=$2 and status='active' for update", [c.id, x.seller_id])).rows[0]; if (!sp || sp.share_bp < x.bp) throw new HttpErr(409, "Satıcının payı artık yetmiyor");
      const mine = Number((await t.query<any>("select coalesce(sum(share_bp),0) s from company_partners where company_id=$1 and user_id=$2 and status='active'", [c.id, uid])).rows[0].s); if (mine + x.bp > IPO.perHolderBp) throw new HttpErr(422, `Bir oyuncu en fazla %${IPO.perHolderBp / 100} pay tutabilir`);
      if (!mine && uid !== c.owner_id) { const h = Number((await t.query<any>("select count(*) n from company_partners where company_id=$1 and status='active'", [c.id])).rows[0].n); if (h >= IPO.maxHolders) throw new HttpErr(422, "Pay sahibi sınırı doldu"); }
      if (uid === c.owner_id) throw new HttpErr(422, "Kurucu pay satın alamaz");
      await collectIn(t, c, x.seller_id);       // satıcının biriken payı önce kendisine ödenir (alıcı eski kârı almaz)
      const price = Number(x.price), fee = r2(price * IPO.fee), rows = await lock(t, [uid, x.seller_id, c.owner_id]), nowMs = now(), me = advanceTo(rows[uid].state, nowMs), sl = advanceTo(rows[x.seller_id].state, nowMs), ow = advanceTo(rows[c.owner_id].state, nowMs), biz = ow.businesses.find((y) => y.uid === c.biz_uid);
      if (!biz?.co) throw new HttpErr(409, "Şirket işletmesi yok"); if (me.money < price) throw new HttpErr(422, "Yetersiz nakit");
      const bm = structuredClone(me), bs = structuredClone(sl); me.money = r2(me.money - price); sl.money = r2(sl.money + price - fee);
      const sx = biz.co.p.find((y) => y.u === x.seller_id)!; sx.bp -= x.bp; if (sx.bp <= 0) biz.co.p = biz.co.p.filter((y) => y.u !== x.seller_id); const bx = biz.co.p.find((y) => y.u === uid); if (bx) bx.bp += x.bp; else biz.co.p.push({ u: uid, bp: x.bp });
      const vm = Number(rows[uid].version) + 1, vs = Number(rows[x.seller_id].version) + 1, vo = Number(rows[c.owner_id].version) + 1; await save(t, uid, me, vm); await save(t, x.seller_id, sl, vs); await save(t, c.owner_id, ow, vo);
      await ledger(t, uid, "company", "stake_buy", `stk-b-${sid}`, bm, me, vm, { stake: sid, price }); await ledger(t, x.seller_id, "company", "stake_sell", `stk-s-${sid}`, bs, sl, vs, { stake: sid, price, fee });
      await t.query("update company_partners set share_bp = share_bp - $3, status = case when share_bp - $3 <= 0 then 'left' else status end where company_id=$1 and user_id=$2", [c.id, x.seller_id, x.bp]); await upsertHolder(t, String(c.id), uid, x.bp, price);
      await t.query("update company_stakes set status='satildi', buyer_id=$2, closed_at=$3 where id=$1", [sid, uid, new Date(now()).toISOString()]);
      await t.query("insert into market_trades(listing_id, buyer_id, seller_id, pid, qty, unit_price, fee, kind) values (null,$1,$2,$3,$4,$5,$6,'hisse')", [uid, x.seller_id, `co:${c.id}`, x.bp / 100, dec(price / (x.bp / 100)), dec(fee)]); return { ok: true };
    });
  }));
  app.post("/v1/company/stake/:sid/cancel", { ...pre, ...lim(10) }, guard(async (req) => { const r = await db.query("update company_stakes set status='iptal', closed_at=$3 where id=$1 and seller_id=$2 and status='acik' returning 1", [String((req.params as any).sid), uidOf(req), new Date(now()).toISOString()]); if (!r.rows.length) throw new HttpErr(409, "Satış geçerli değil"); return { ok: true }; }));
  app.get("/v1/company/stakes", { ...pre, ...lim(30) }, async () => { const nw = new Date(now()).toISOString(); return { fee_pct: IPO.fee, rows: (await db.query(`select s.id, s.company_id, c.name, s.bp, s.price::text, s.expires_at, u.username as seller, c.ipo_price_pct::text from company_stakes s join companies c on c.id=s.company_id join users u on u.id=s.seller_id where s.status='acik' and s.expires_at > $1 order by s.id desc limit 50`, [nw])).rows,
    ipos: (await db.query(`select c.id, c.name, c.ipo_price_pct::text, c.ipo_left_bp, c.ipo_until, u.username as owner from companies c join users u on u.id=c.owner_id where c.status='active' and c.ipo_left_bp > 0 and c.ipo_until > $1 order by c.id desc limit 50`, [nw])).rows }; });
}
