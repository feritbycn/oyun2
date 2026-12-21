/** Klan kasası harcaması: yalnız "üye desteği" (kasadan üyelere eşit pay). Lider önerir; üyelerin yeterli onayı gerekir; haftada 1 yürütme; tek işlemde atomik; kasa negatif olamaz. */
import type { FastifyInstance } from "fastify";
import type { Db } from "./db.js";

export const TR = { maxPerMember: 5000, minMembers: 5, weekMs: 7 * 86400_000, ttlMs: 48 * 3600_000, approvalPct: 0.5 };
/** Aşama 15: kasadan üyelerin KİŞİSEL bakiyesine ödeme (eski "üye desteği") kapatıldı. Klan parası kişisel hesaba geçemez; klan harcaması /v1/clans/mine/econ/* üzerinden klan ekonomisine yapılır. Eski clan_spend kayıtları arşiv olarak kalır. */
export async function treasuryRoutes(app: FastifyInstance, _now: () => number, _rateScale = 1) {
  const pre = { preHandler: app.authUser }, db: Db = app.db, uid = (r: any) => (r.user as { sub: string }).sub;
  const closed = async (_req: any, rep: any) => rep.code(410).send({ error: "Klan kasasından üyelere ödeme kapatıldı: klan parası kişisel bakiyeye geçemez. Klan ortak ekonomisini kullan." });
  app.post("/v1/clans/mine/spend", pre, closed); app.post("/v1/clans/mine/spend/:id/vote", pre, closed);
  app.get("/v1/clans/mine/spend", pre, async (req) => ({ closed: true, rows: (await db.query("select s.id, s.amount::text, s.note, s.status, s.created_at from clan_spend s join clan_members m on m.clan_id=s.clan_id where m.user_id=$1 order by s.id desc limit 20", [uid(req)])).rows }));
}
