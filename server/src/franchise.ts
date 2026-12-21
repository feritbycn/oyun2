/** Aşama 8: oyuncular arası franchise (sanal oyun parası). Tek taraf diğerinin varlığına el koyamaz: yalnız sabit giriş ücreti + net kâr komisyonu (≤%10). */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import * as E from "../../mobile-app/src/engine/economy";
import type { GameState } from "../../mobile-app/src/engine/types";
import type { Db } from "./db.js";
import { advanceTo, dec, ledger } from "./game.js";

const GAME_DAYS_PER_REAL_DAY = 288;
type Row = { user_id: string; state: GameState; version: string };
async function lockBoth(t: Db, a: string, b: string): Promise<Record<string, Row> | null> {
  const out: Record<string, Row> = {};
  for (const id of [a, b].sort()) { const r = (await t.query<Row>("select user_id, state, version from game_state where user_id=$1 for update", [id])).rows[0]; if (!r) return null; out[id] = r; }
  return out;
}
const save = (t: Db, uid: string, s: GameState, v: number) => t.query("update game_state set state=$2, version=$3, updated_at=now() where user_id=$1", [uid, JSON.stringify(s), v]);

export async function franchiseRoutes(app: FastifyInstance, now: () => number, rateScale = 1) {
  const db = app.db; const uidOf = (req: any) => (req.user as { sub: string }).sub;
  const lim = (max: number) => ({ config: { rateLimit: { max: max * rateScale, timeWindow: "1 minute" } } });

  app.get("/v1/brands", { preHandler: app.authUser, ...lim(30) }, async () => ({ rows: (await db.query("select b.code, b.name, b.color, b.logo, u.username from brands b join users u on u.id=b.user_id order by b.created_at desc limit 100")).rows }));

  app.post("/v1/franchise/offer", { preHandler: app.authUser, ...lim(10) }, async (req, rep) => {
    const p = z.object({ to: z.string().min(1).max(40), fee: z.number().int().min(0).max(1e9), pct: z.number().min(0).max(0.10), term_days: z.number().int().min(7).max(90) }).safeParse(req.body);
    if (!p.success) return rep.code(400).send({ error: "invalid" }); const uid = uidOf(req);
    return db.tx(async (t) => {
      const br = (await t.query<{ code: string }>("select code from brands where user_id=$1", [uid])).rows[0]; if (!br) return rep.code(422).send({ error: "Önce marka kurmalısın" });
      const to = (await t.query<{ id: string }>("select id from users where username=$1", [p.data.to])).rows[0]; if (!to) return rep.code(404).send({ error: "Oyuncu bulunamadı" });
      if (to.id === uid) return rep.code(422).send({ error: "Kendine teklif veremezsin" });
      const open = Number((await t.query<{ n: string }>("select count(*) n from franchise_contracts where owner_id=$1 and status in ('teklif','aktif')", [uid])).rows[0].n); if (open >= 20) return rep.code(422).send({ error: "En fazla 20 açık/aktif sözleşme" });
      const r = await t.query<{ id: string }>("insert into franchise_contracts(brand_code, owner_id, franchisee_id, fee, pct, term_days) values ($1,$2,$3,$4,$5,$6) returning id", [br.code, uid, to.id, dec(p.data.fee), p.data.pct, p.data.term_days]);
      return { id: r.rows[0].id };
    });
  });

  app.get("/v1/franchise", { preHandler: app.authUser, ...lim(30) }, async (req) => {
    const uid = uidOf(req);
    return { rows: (await db.query(`select c.id, c.brand_code, c.fee::text, c.pct::float, c.term_days, c.status, c.biz_uid, c.collected::text, c.created_at, (c.owner_id=$1) as mine_owner, uo.username as owner, uf.username as franchisee
      from franchise_contracts c join users uo on uo.id=c.owner_id join users uf on uf.id=c.franchisee_id where c.owner_id=$1 or c.franchisee_id=$1 order by c.created_at desc limit 100`, [uid])).rows };
  });

  app.post("/v1/franchise/:id/accept", { preHandler: app.authUser, ...lim(10) }, async (req, rep) => {
    const id = z.string().uuid().safeParse((req.params as any).id), b = z.object({ biz_uid: z.string().max(40) }).safeParse(req.body); if (!id.success || !b.success) return rep.code(400).send({ error: "invalid" });
    const uid = uidOf(req);
    return db.tx(async (t) => {
      const c = (await t.query<any>("select * from franchise_contracts where id=$1 for update", [id.data])).rows[0];
      if (!c || c.franchisee_id !== uid) return rep.code(404).send({ error: "not_found" }); if (c.status !== "teklif") return rep.code(409).send({ error: "Teklif artık geçerli değil" });
      const rows = await lockBoth(t, c.owner_id, uid); if (!rows) return rep.code(422).send({ error: "Oyun durumu bulunamadı" });
      const nowMs = now(), ob = advanceTo(rows[c.owner_id].state, nowMs), fb = advanceTo(rows[uid].state, nowMs), fee = Number(c.fee);
      const biz = fb.businesses.find((x) => x.uid === b.data.biz_uid); if (!biz) return rep.code(422).send({ error: "Şube bulunamadı" });
      if (biz.fr || biz.hold || biz.brand || biz.co) return rep.code(422).send({ error: "Bu şube franchise için uygun değil (markalı/iştirak/zaten franchise)" });
      if (fb.money < fee) return rep.code(422).send({ error: "Yetersiz nakit" });
      if (fee > E.netWorth(fb) * 0.10 + 1000) return rep.code(422).send({ error: "Giriş ücreti net servetinin %10'unu aşamaz (koruma)" });
      const before = { f: structuredClone(fb), o: structuredClone(ob) };
      fb.money = Math.round((fb.money - fee) * 100) / 100; ob.money = Math.round((ob.money + fee) * 100) / 100;
      biz.fr = { id: c.id, code: c.brand_code, owner: c.owner_id, pct: Number(c.pct), until: fb.day + c.term_days * GAME_DAYS_PER_REAL_DAY };
      const vf = Number(rows[uid].version) + 1, vo = Number(rows[c.owner_id].version) + 1;
      await save(t, uid, fb, vf); await save(t, c.owner_id, ob, vo);
      await ledger(t, uid, "franchise", "franchise_fee_pay", `fr-acc-${c.id}-f`, before.f, fb, vf, { contract: c.id });
      await ledger(t, c.owner_id, "franchise", "franchise_fee_recv", `fr-acc-${c.id}-o`, before.o, ob, vo, { contract: c.id });
      await t.query("update franchise_contracts set status='aktif', biz_uid=$2, accepted_at=now() where id=$1", [c.id, biz.uid]);
      return { ok: true };
    });
  });

  app.post("/v1/franchise/:id/collect", { preHandler: app.authUser, ...lim(20) }, async (req, rep) => {
    const id = z.string().uuid().safeParse((req.params as any).id); if (!id.success) return rep.code(400).send({ error: "invalid" }); const uid = uidOf(req);
    return db.tx(async (t) => {
      const c = (await t.query<any>("select * from franchise_contracts where id=$1 for update", [id.data])).rows[0]; if (!c || c.owner_id !== uid) return rep.code(404).send({ error: "not_found" });
      const rows = await lockBoth(t, uid, c.franchisee_id); if (!rows) return rep.code(422).send({ error: "Oyun durumu bulunamadı" });
      const nowMs = now(), fb = advanceTo(rows[c.franchisee_id].state, nowMs), ob = advanceTo(rows[uid].state, nowMs);
      const due = Math.round((fb.frAccrued?.[c.id] ?? 0) * 100) / 100; if (due <= 0) return { collected: "0.00" };
      const before = structuredClone(ob); fb.frAccrued![c.id] = 0;                                    // sıfırlama + kredi aynı işlemde: çift tahsilat yok
      ob.money = Math.round((ob.money + due) * 100) / 100;
      const vf = Number(rows[c.franchisee_id].version) + 1, vo = Number(rows[uid].version) + 1;
      await save(t, c.franchisee_id, fb, vf); await save(t, uid, ob, vo);
      await ledger(t, uid, "franchise", "franchise_collect", `fr-col-${c.id}-${vo}`, before, ob, vo, { contract: c.id, due });
      await t.query("update franchise_contracts set collected = collected + $2 where id=$1", [c.id, dec(due)]);
      return { collected: dec(due) };
    });
  });

  /** İptal/ret: teklifi iptal (marka sahibi) ya da reddet (alan); aktif sözleşmeyi iki taraf da bitirebilir (lisans kalkar, ücret iade edilmez, birikmiş komisyon tahsil edilebilir kalır). */
  app.post("/v1/franchise/:id/cancel", { preHandler: app.authUser, ...lim(20) }, async (req, rep) => {
    const id = z.string().uuid().safeParse((req.params as any).id); if (!id.success) return rep.code(400).send({ error: "invalid" }); const uid = uidOf(req);
    return db.tx(async (t) => {
      const c = (await t.query<any>("select * from franchise_contracts where id=$1 for update", [id.data])).rows[0]; if (!c || (c.owner_id !== uid && c.franchisee_id !== uid)) return rep.code(404).send({ error: "not_found" });
      if (c.status === "teklif") { await t.query("update franchise_contracts set status=$2 where id=$1", [c.id, c.owner_id === uid ? "iptal" : "reddedildi"]); return { status: "kapandi" }; }
      if (c.status !== "aktif") return rep.code(409).send({ error: "Sözleşme zaten kapalı" });
      const row = (await t.query<Row>("select user_id, state, version from game_state where user_id=$1 for update", [c.franchisee_id])).rows[0];
      if (row) { const fb = structuredClone(row.state); const b = fb.businesses.find((x) => x.uid === c.biz_uid); if (b && b.fr?.id === c.id) delete b.fr; await save(t, c.franchisee_id, fb, Number(row.version) + 1); }
      await t.query("update franchise_contracts set status='iptal' where id=$1", [c.id]); return { status: "iptal" };
    });
  });
}
