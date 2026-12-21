/** Klan kasası harcaması: yalnız "üye desteği" (kasadan üyelere eşit pay). Lider önerir; üyelerin yeterli onayı gerekir; haftada 1 yürütme; tek işlemde atomik; kasa negatif olamaz. */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Db } from "./db.js";
import { creditGameState } from "./game.js";

export const TR = { maxPerMember: 5000, minMembers: 5, weekMs: 7 * 86400_000, ttlMs: 48 * 3600_000, approvalPct: 0.5 };
class HttpErr extends Error { constructor(public code: number, msg: string) { super(msg); } }
export async function treasuryRoutes(app: FastifyInstance, now: () => number, rateScale = 1) {
  const db: Db = app.db, pre = { preHandler: app.authUser }, uid = (r: any) => (r.user as { sub: string }).sub, lim = { config: { rateLimit: { max: 10 * rateScale, timeWindow: "1 minute" } } };
  const guard = (fn: (req: any, rep: any) => Promise<any>) => async (req: any, rep: any) => { try { return await fn(req, rep); } catch (e) { if (e instanceof HttpErr) return rep.code(e.code).send({ error: e.message }); throw e; } };
  const mine = async (t: Db, u: string) => (await t.query<{ clan_id: string; role: string }>("select clan_id, role from clan_members where user_id=$1", [u])).rows[0];
  const iso = (ms: number) => new Date(ms).toISOString();

  /** Süresi dolan teklifleri kapatır, onay eşiği dolmuşsa yürütür. Tek yerden (oy + liste + cron) çağrılır. */
  async function settle(t: Db, clanId: string) {
    await t.query("update clan_spend set status='expired' where clan_id=$1 and status='pending' and ends_at <= $2", [clanId, iso(now())]);
    const p = (await t.query<any>("select * from clan_spend where clan_id=$1 and status='pending' order by id limit 1 for update", [clanId])).rows[0]; if (!p) return;
    const members = (await t.query<{ user_id: string }>("select user_id from clan_members where clan_id=$1", [clanId])).rows; const ids = new Set(members.map((m) => m.user_id));
    const votes = (await t.query<any>("select user_id, approve from clan_spend_votes where spend_id=$1", [p.id])).rows.filter((v) => ids.has(v.user_id) && v.user_id !== p.proposer);
    const yes = votes.filter((v) => v.approve).length, no = votes.filter((v) => !v.approve).length, others = members.length - 1, need = Math.ceil(others * TR.approvalPct);
    if (no > others - need) { await t.query("update clan_spend set status='rejected' where id=$1", [p.id]); return; }
    if (yes < need) return;
    const last = (await t.query<any>("select executed_at from clan_spend where clan_id=$1 and status='executed' order by executed_at desc limit 1", [clanId])).rows[0];
    if (last && now() - new Date(last.executed_at).getTime() < TR.weekMs) { await t.query("update clan_spend set status='rejected' where id=$1", [p.id]); return; }
    const c = (await t.query<any>("select treasury from clans where id=$1 for update", [clanId])).rows[0], per = Math.min(TR.maxPerMember, Math.floor(Number(p.amount) / members.length)), total = per * members.length;
    if (per < 100 || Number(c.treasury) < total) { await t.query("update clan_spend set status='rejected' where id=$1", [p.id]); return; }
    for (const m of members) await creditGameState(t, m.user_id, now(), "clan", "clan_aid", `spend:${p.id}:${m.user_id}`, (s) => { const n = structuredClone(s); n.money = Math.round((n.money + per) * 100) / 100; return n; });
    await t.query("update clans set treasury = treasury - $2 where id=$1", [clanId, total]);
    await t.query("insert into clan_ledger(clan_id, actor_id, currency, delta, kind, detail, client_tx_id, created_at) values ($1,$2,'money',$3,'member_aid',$4,$5,$6)", [clanId, p.proposer, -total, JSON.stringify({ spend: p.id, per_member: per, members: members.length }), `spend:${p.id}`, iso(now())]);
    await t.query("update clan_spend set status='executed', per_member=$2, executed_at=$3 where id=$1", [p.id, per, iso(now())]);
  }

  app.post("/v1/clans/mine/spend", { ...pre, ...lim }, guard(async (req) => {
    const b = z.object({ amount: z.number().int().min(1000).max(5_000_000), note: z.string().trim().min(3).max(120), key: z.string().min(8).max(64).regex(/^[\w-]+$/) }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Tutar ≥1000, açıklama 3–120 karakter");
    return db.tx(async (t) => {
      const m = await mine(t, uid(req)); if (!m) throw new HttpErr(403, "Klan üyesi değilsin"); if (m.role !== "leader") throw new HttpErr(403, "Yalnız lider harcama önerebilir");
      const dup = (await t.query<any>("select id from clan_spend where clan_id=$1 and key=$2", [m.clan_id, b.data.key])).rows[0]; if (dup) return { id: Number(dup.id), duplicate: true };
      await settle(t, m.clan_id);
      if ((await t.query("select 1 from clan_spend where clan_id=$1 and status='pending'", [m.clan_id])).rows.length) throw new HttpErr(409, "Bekleyen bir öneri var");
      const n = Number((await t.query<any>("select count(*) n from clan_members where clan_id=$1", [m.clan_id])).rows[0].n); if (n < TR.minMembers) throw new HttpErr(422, `Kasa harcaması için en az ${TR.minMembers} üye gerekir`);
      const last = (await t.query<any>("select executed_at from clan_spend where clan_id=$1 and status='executed' order by executed_at desc limit 1", [m.clan_id])).rows[0]; if (last && now() - new Date(last.executed_at).getTime() < TR.weekMs) throw new HttpErr(429, "Haftada en fazla 1 harcama");
      const tr = Number((await t.query<any>("select treasury from clans where id=$1", [m.clan_id])).rows[0].treasury); if (tr < b.data.amount) throw new HttpErr(422, "Kasa yetersiz");
      const r = (await t.query<any>("insert into clan_spend(clan_id, proposer, amount, note, key, created_at, ends_at) values ($1,$2,$3,$4,$5,$6,$7) returning id", [m.clan_id, uid(req), b.data.amount, b.data.note, b.data.key, iso(now()), iso(now() + TR.ttlMs)])).rows[0];
      return { id: Number(r.id), ends_at: iso(now() + TR.ttlMs), rule: `Lider dışındaki üyelerin en az %${TR.approvalPct * 100}'i onaylamalı; üye başı en fazla ${TR.maxPerMember} TL` };
    });
  }));
  app.post("/v1/clans/mine/spend/:id/vote", { ...pre, ...lim }, guard(async (req) => {
    const b = z.object({ approve: z.boolean() }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz"); const id = Number((req.params as any).id);
    return db.tx(async (t) => {
      const m = await mine(t, uid(req)); if (!m) throw new HttpErr(403, "Klan üyesi değilsin"); const p = (await t.query<any>("select * from clan_spend where id=$1 and clan_id=$2", [id, m.clan_id])).rows[0]; if (!p) throw new HttpErr(404, "Öneri yok");
      await settle(t, m.clan_id); const cur = (await t.query<any>("select status from clan_spend where id=$1", [id])).rows[0]; if (cur.status !== "pending") throw new HttpErr(409, "Öneri artık açık değil");
      if (p.proposer === uid(req)) throw new HttpErr(403, "Öneri sahibi oy kullanamaz"); if ((await t.query("select 1 from clan_spend_votes where spend_id=$1 and user_id=$2", [id, uid(req)])).rows.length) throw new HttpErr(409, "Zaten oy verdin");
      await t.query("insert into clan_spend_votes(spend_id, user_id, approve) values ($1,$2,$3)", [id, uid(req), b.data.approve]); await settle(t, m.clan_id);
      return { status: (await t.query<any>("select status from clan_spend where id=$1", [id])).rows[0].status };
    });
  }));
  app.get("/v1/clans/mine/spend", pre, guard(async (req) => db.tx(async (t) => {
    const m = await mine(t, uid(req)); if (!m) throw new HttpErr(403, "Klan üyesi değilsin"); await settle(t, m.clan_id);
    const rows = (await t.query<any>("select s.id, s.amount::text, s.per_member::text, s.note, s.status, s.ends_at, (select count(*) from clan_spend_votes v where v.spend_id=s.id and v.approve) yes, (select count(*) from clan_spend_votes v where v.spend_id=s.id and not v.approve) no, exists (select 1 from clan_spend_votes v where v.spend_id=s.id and v.user_id=$2) voted from clan_spend s where s.clan_id=$1 order by s.id desc limit 10", [m.clan_id, uid(req)])).rows;
    return { treasury: Number((await t.query<any>("select treasury from clans where id=$1", [m.clan_id])).rows[0].treasury), rows };
  })));
}
