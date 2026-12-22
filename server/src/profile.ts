/**
 * Aşama 13/20: oyuncu profili (sıralama/sohbet/klan listesinden tıklanır) ve gizlilik.
 * Erişim denetimi SUNUCUDADIR: kategori görünürlüğü (public/friends/clan/me) ilişkiye göre süzülür; gizli kategorilerin içeriği yanıta hiç girmez.
 * Bakiye, banka borcu, kredi, ledger ve kefil bilgisi hiçbir koşulda dönmez. Net servet yalnız 'wealth' kategorisi izin verirse (varsayılan: yalnız ben); aksi halde yalnız lig bandı.
 * Yanıt önbelleğe alınmaz (cache-control: no-store).
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Db } from "./db.js";
import * as E from "../../mobile-app/src/engine/economy";
import { badges } from "../../mobile-app/src/engine/life";
import * as W from "../../mobile-app/src/engine/wealth";
import { weekId } from "./weekly.js";
import type { GameState } from "../../mobile-app/src/engine/types";

export const CATEGORIES = ["vehicles", "homes", "collection", "estates", "businesses", "investments", "achievements", "wealth"] as const;
export const LEVELS = ["public", "friends", "clan", "me"] as const;
export type Cat = (typeof CATEGORIES)[number]; export type Level = (typeof LEVELS)[number]; export type Rel = "self" | "friend" | "clan" | "other";
export const DEFAULTS: Record<Cat, Level> = { vehicles: "public", homes: "public", collection: "public", estates: "friends", businesses: "public", investments: "friends", achievements: "public", wealth: "me" };
/** Saf karar fonksiyonu (test edilir): 'me' yalnız kendisi; 'friends' kendisi+arkadaş; 'clan' kendisi+klan arkadaşı; 'public' herkes. */
export function canSee(level: Level, rel: Rel): boolean { if (rel === "self") return true; if (level === "public") return true; if (level === "friends") return rel === "friend"; if (level === "clan") return rel === "clan"; return false; }

export async function profileRoutes(app: FastifyInstance, now: () => number, rateScale = 1) {
  const db: Db = app.db, pre = { preHandler: app.authUser };
  const lim = (max: number) => ({ config: { rateLimit: { max: max * rateScale, timeWindow: "1 minute" } } });
  const uidOf = (req: any) => (req.user as { sub: string }).sub;
  const idSchema = z.string().uuid();

  const privacyOf = async (uid: string): Promise<Record<Cat, Level>> => {
    const out = { ...DEFAULTS }; for (const r of (await db.query<{ category: Cat; level: Level }>("select category, level from profile_privacy where user_id=$1", [uid])).rows) out[r.category] = r.level; return out;
  };
  const relation = async (viewer: string, target: string): Promise<Rel> => {
    if (viewer === target) return "self"; const [a, b] = viewer < target ? [viewer, target] : [target, viewer];
    if ((await db.query("select 1 from friendships where user_a=$1 and user_b=$2 and status='accepted'", [a, b])).rows.length) return "friend";
    if ((await db.query("select 1 from clan_members x join clan_members y on x.clan_id=y.clan_id where x.user_id=$1 and y.user_id=$2", [viewer, target])).rows.length) return "clan";
    return "other";
  };

  /** Kendi profil başlığı: klan simgesi + haftalık sıra (test hesapları sıralamada sayılmaz). */
  app.get("/v1/me/header", { ...pre, ...lim(30) }, async (req) => {
    const uid = uidOf(req), wk = weekId(now());
    const c = (await db.query<any>("select c.name, c.tag, c.emblem, c.banner_color from clan_members cm join clans c on c.id=cm.clan_id where cm.user_id=$1", [uid])).rows[0] ?? null;
    const m = (await db.query<any>("select points from weekly_scores where week=$1 and user_id=$2", [wk, uid])).rows[0];
    const rk = m ? Number((await db.query<any>("select count(*) c from weekly_scores w join users u on u.id=w.user_id where w.week=$1 and u.is_test=false and u.flagged=false and w.points > $2", [wk, m.points])).rows[0].c) + 1 : null;
    return { id: uid, clan: c, weekly_rank: rk, weekly_points: m?.points ?? 0, week: wk };
  });
  app.get("/v1/me/privacy", { ...pre, ...lim(30) }, async (req) => ({ privacy: await privacyOf(uidOf(req)), defaults: DEFAULTS, categories: CATEGORIES, levels: LEVELS }));
  app.put("/v1/me/privacy", { ...pre, ...lim(20) }, async (req, rep) => {
    const p = z.object({ category: z.enum(CATEGORIES), level: z.enum(LEVELS) }).safeParse(req.body); if (!p.success) return rep.code(400).send({ error: "invalid" });
    await db.query("insert into profile_privacy(user_id, category, level) values ($1,$2,$3) on conflict (user_id, category) do update set level=$3, updated_at=now()", [uidOf(req), p.data.category, p.data.level]);
    return { ok: true };
  });

  app.get("/v1/players/:id/profile", { ...pre, ...lim(40) }, async (req, rep) => {
    rep.header("cache-control", "no-store, private");
    const id = idSchema.safeParse((req.params as any).id); if (!id.success) return rep.code(400).send({ error: "invalid" }); const viewer = uidOf(req), target = id.data;
    const u = (await db.query<any>("select u.id, coalesce(u.display_name, u.username, 'Oyuncu-' || substr(u.id::text,1,5)) as name, u.flagged, u.banned_until, u.is_test, c.tag, c.name as clan_name, c.emblem, c.banner_color from users u left join clan_members cm on cm.user_id=u.id left join clans c on c.id=cm.clan_id where u.id=$1", [target])).rows[0];
    if (!u || (u.banned_until && new Date(u.banned_until).getTime() > now() && viewer !== target)) return rep.code(404).send({ error: "not_found" });
    if ((await db.query("select 1 from cm_blocks where (user_id=$1 and blocked_id=$2) or (user_id=$2 and blocked_id=$1)", [viewer, target])).rows.length) return rep.code(404).send({ error: "not_found" });   // engelli: varlığı bile ifşa edilmez
    const row = (await db.query<{ state: GameState }>("select state from game_state where user_id=$1", [target])).rows[0]; const pr = await privacyOf(target), rel = await relation(viewer, target);
    const out: any = { id: target, name: u.name, clan: u.tag ? { tag: u.tag, name: u.clan_name, emblem: u.emblem, banner_color: u.banner_color } : null, relation: rel, level: null, league: null, privacy: rel === "self" ? pr : undefined };
    const hidden: Cat[] = [];
    if (row) {
      const s = row.state, A = W.assets(s); out.level = E.playerLevel(s.xp); out.league = E.leagueOf(E.netWorth(s)).name; out.prestige = W.prestigeScore(s).total;
      const gate = (c: Cat, v: unknown) => { if (canSee(pr[c], rel)) out[c] = v; else hidden.push(c); };
      gate("vehicles", A.vehicles); gate("homes", A.homes); gate("collection", A.collection); gate("estates", A.estates); gate("businesses", A.businesses); gate("investments", A.investments);
      gate("achievements", badges(s).filter((b) => b.ok).map((b) => ({ id: b.id, name: b.name, icon: b.icon })));
      if (canSee(pr.wealth, rel)) { const w = W.wealth(s); out.wealth = { net: w.net }; } else hidden.push("wealth");      // borç/bakiye kalemleri hiçbir koşulda dönmez
    }
    // Vitrin: yalnızca izin verilen kategoriden, favori seçilmiş (veya ikamet) ev/araç; görselli kart olarak döner.
    out.showcase = { car: (out.vehicles ?? []).find((x: any) => x.showcase && x.img) ?? null, home: (out.homes ?? []).find((x: any) => x.showcase && x.img) ?? null };
    out.hidden = hidden; return out;
  });
}
