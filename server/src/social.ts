import { creditGameState } from "./game.js";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import crypto from "node:crypto";
import type { Db } from "./db.js";

export const LEAGUE_MINS = [0, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 5_000_000, 25_000_000, 100_000_000, 1_000_000_000, 10_000_000_000, 100_000_000_000, 1_000_000_000_000];
export const EMBLEMS = ["shield", "crown", "star", "bolt", "tower", "gear", "coin", "flame", "leaf", "anchor", "diamond", "rocket"];
export const COVERS = ["skyline", "harbor", "factory", "sunset", "night", "meadow"];
const ROLE_RANK: Record<string, number> = { leader: 0, deputy: 1, officer: 2, member: 3 };

/** İstanbul saatine göre dönem anahtarları */
export function periods(now = new Date()) {
  const t = new Date(now.getTime() + 3 * 3600_000).toISOString();
  return { d: "d:" + t.slice(0, 10), m: "m:" + t.slice(0, 7) };
}
const uidOf = (req: FastifyRequest) => (req.user as { sub: string }).sub;

export async function socialPlugin(app: FastifyInstance) {
  const db: Db = app.db;
  const pre = { preHandler: app.authUser };
  const err = (rep: any, code: number, error: string) => rep.code(code).send({ error });
  const ev = (q: Db, uid: string, kind: string, detail: unknown = {}) => q.query("insert into account_events(user_id, kind, detail) values ($1,$2,$3)", [uid, kind, JSON.stringify(detail)]);

  // ---------- profil ----------
  app.put("/v1/profile", pre, async (req, rep) => {
    const b = z.object({ name: z.string().trim().min(2).max(20).regex(/^[\p{L}\p{N} ._-]+$/u) }).safeParse(req.body);
    if (!b.success) return err(rep, 400, "Ad 2–20 karakter olmalı (harf, rakam, boşluk . _ -)");
    const uid = uidOf(req);
    const old = (await db.query("select display_name from users where id=$1", [uid])).rows[0]?.display_name;
    await db.query("update users set display_name=$2 where id=$1", [uid, b.data.name]);
    await ev(db, uid, "rename", { from: old, to: b.data.name });
    return { ok: true };
  });

  // ---------- hesap aktarma + bulut kayıt ----------
  app.post("/v1/account/transfer-code", { ...pre, config: { rateLimit: { max: 5, timeWindow: "10 minutes" } } }, async (req) => {
    const uid = uidOf(req);
    const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    const code = Array.from(crypto.randomBytes(8), (b) => alphabet[b % alphabet.length]).join("");
    await db.query("delete from transfer_codes where user_id=$1 and used_at is null", [uid]);
    await db.query("insert into transfer_codes(code, user_id, expires_at) values ($1,$2, now() + interval '10 minutes')", [code, uid]);
    await ev(db, uid, "transfer_code_created");
    return { code, expires_in: 600 };
  });
  app.post("/v1/auth/transfer", { config: { rateLimit: { max: 8, timeWindow: "10 minutes" } } }, async (req, rep) => {
    const b = z.object({ code: z.string().trim().toUpperCase().length(8), device_id: z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/) }).safeParse(req.body);
    if (!b.success) return err(rep, 400, "Kod 8 karakter olmalı");
    const out = await db.tx(async (q) => {
      const c = (await q.query<{ user_id: string }>("select user_id from transfer_codes where code=$1 and used_at is null and expires_at > now() for update", [b.data.code])).rows[0];
      if (!c) return null;
      await q.query("update transfer_codes set used_at=now() where code=$1", [b.data.code]);
      const other = (await q.query<{ id: string }>("select id from users where device_id=$1", [b.data.device_id])).rows[0];
      if (other && other.id !== c.user_id) await q.query("update users set device_id = 'old-' || id::text where id=$1", [other.id]);
      const old = (await q.query<{ device_id: string }>("select device_id from users where id=$1", [c.user_id])).rows[0];
      await q.query("update users set device_id=$2, last_seen=now() where id=$1", [c.user_id, b.data.device_id]);
      await ev(q, c.user_id, "account_transferred", { old_device: old?.device_id?.slice(0, 6), new_device: b.data.device_id.slice(0, 6) });
      const u = (await q.query("select display_name from users where id=$1", [c.user_id])).rows[0];
      const cs = (await q.query("select 1 from cloud_saves where user_id=$1", [c.user_id])).rows.length > 0;
      return { id: c.user_id, name: u?.display_name ?? null, has_cloud_save: cs };
    });
    if (!out) return err(rep, 400, "Kod geçersiz, kullanılmış veya süresi dolmuş");
    return { token: app.jwt.sign({ sub: out.id, role: "player" }, { expiresIn: "7d" }), name: out.name, has_cloud_save: out.has_cloud_save };
  });
  app.put("/v1/cloud-save", { ...pre, bodyLimit: 300_000 }, async (req, rep) => {
    const b = z.object({ data: z.record(z.string(), z.any()) }).safeParse(req.body);
    if (!b.success || JSON.stringify(b.data.data).length > 250_000) return err(rep, 400, "Kayıt geçersiz veya çok büyük");
    await db.query("insert into cloud_saves(user_id, data) values ($1,$2) on conflict (user_id) do update set data=$2, updated_at=now()", [uidOf(req), JSON.stringify(b.data.data)]);
    return { ok: true };
  });
  app.get("/v1/cloud-save", pre, async (req, rep) => {
    const r = (await db.query("select data, updated_at from cloud_saves where user_id=$1", [uidOf(req)])).rows[0];
    return r ?? err(rep, 404, "Bulut kaydı yok");
  });

  // ---------- yönetici para yüklemesi (oyuncu tarafı) ----------
  app.get("/v1/grants/pending", pre, async (req) =>
    (await db.query("select id, amount, note, created_at from admin_grants where user_id=$1 and claimed_at is null order by id", [uidOf(req)])).rows);
  app.post("/v1/grants/:id/claim", pre, async (req, rep) => {
    const id = Number((req.params as any).id), uid = uidOf(req);
    if (!Number.isInteger(id)) return err(rep, 400, "invalid");
    const out = await db.tx(async (q) => {
      const g = (await q.query<{ amount: string }>("select amount from admin_grants where id=$1 and user_id=$2 and claimed_at is null for update", [id, uid])).rows[0];
      if (!g) return null;
      const amount = Number(g.amount);
      await q.query("update admin_grants set claimed_at=now() where id=$1", [id]);
      await q.query("insert into player_economy(user_id) values ($1) on conflict do nothing", [uid]);
      const e = (await q.query<{ money: string }>(
        "update player_economy set money=money+$2, reported_net_worth=reported_net_worth+$2, validated_net_worth=validated_net_worth+$2, rev=rev+1 where user_id=$1 returning money", [uid, amount])).rows[0];
      await q.query("insert into money_ledger(user_id, client_tx_id, delta, reason, balance_after) values ($1,$2,$3,'admin_grant',$4)", [uid, `grant-${id}`, amount, Number(e.money)]);
      await ev(q, uid, "grant_claimed", { grant: id, amount });
      await creditGameState(q, uid, Date.now(), "admin", "grant", `grant-${id}`, (s) => ({ ...s, money: s.money + amount }));
      return amount;
    });
    if (out === null) return err(rep, 404, "Bu yükleme yok veya zaten alınmış");
    return { amount: out };
  });

  // ---------- oyuncu kodu ve klan davetleri ----------
  const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const mkcode = (n: number) => Array.from(crypto.randomBytes(n), (b) => ALPHA[b % ALPHA.length]).join("");
  app.get("/v1/me/code", pre, async (req) => {
    const uid = uidOf(req);
    let c = (await db.query<{ player_code: string | null }>("select player_code from users where id=$1", [uid])).rows[0]?.player_code;
    for (let i = 0; !c && i < 5; i++) { try { const k = mkcode(6); await db.query("update users set player_code=$2 where id=$1 and player_code is null", [uid, k]); c = (await db.query<{ player_code: string }>("select player_code from users where id=$1", [uid])).rows[0].player_code; } catch { /* çakışma: yeniden dene */ } }
    return { code: c };
  });
  const isStaff = (role?: string) => role === "leader" || role === "deputy" || role === "officer";
  app.post("/v1/clans/mine/invite-code", pre, async (req, rep) => {
    const uid = uidOf(req);
    return db.tx(async (q) => {
      const m = await myMembership(q, uid);
      if (!m || !isStaff(m.role)) return err(rep, 403, "Yetkin yok");
      const code = mkcode(7);
      await q.query("update clans set invite_code=$2 where id=$1", [m.clan_id, code]);
      await clog(q, m.clan_id, m.name, null, uid, "invite_code");
      return { code };
    });
  });
  app.get("/v1/clans/mine/invite-code", pre, async (req, rep) => {
    const m = await myMembership(db, uidOf(req));
    if (!m || !isStaff(m.role)) return err(rep, 403, "Yetkin yok");
    return { code: (await db.query<{ invite_code: string | null }>("select invite_code from clans where id=$1", [m.clan_id])).rows[0]?.invite_code ?? null };
  });
  app.post("/v1/clans/join-code", { ...pre, config: { rateLimit: { max: 10, timeWindow: "10 minutes" } } }, async (req, rep) => {
    const b = z.object({ code: z.string().trim().toUpperCase().min(4).max(12) }).safeParse(req.body);
    if (!b.success) return err(rep, 400, "Kod geçersiz");
    const uid = uidOf(req);
    return db.tx(async (q) => {
      if (await myMembership(q, uid)) return err(rep, 409, "Zaten bir klandasın; önce ayrıl");
      const c = (await q.query("select * from clans where invite_code=$1 for update", [b.data.code])).rows[0] as any;
      if (!c) return err(rep, 404, "Davet kodu geçersiz veya yenilenmiş");
      const n = Number((await q.query("select count(*) as n from clan_members where clan_id=$1", [c.id])).rows[0].n);
      if (n >= c.max_members) return err(rep, 403, "Klan dolu");
      await q.query("insert into clan_members(clan_id, user_id, role) values ($1,$2,'member')", [c.id, uid]);
      await clog(q, c.id, c.name, uid, uid, "join", { via: "invite_code" });
      return { status: "joined", clan_id: Number(c.id) };
    });
  });
  app.post("/v1/clans/invite", pre, async (req, rep) => {
    const b = z.object({ player_code: z.string().trim().toUpperCase().min(4).max(12) }).safeParse(req.body);
    if (!b.success) return err(rep, 400, "Oyuncu kodu geçersiz");
    const uid = uidOf(req);
    return db.tx(async (q) => {
      const m = await myMembership(q, uid);
      if (!m || !isStaff(m.role)) return err(rep, 403, "Yetkin yok");
      const t = (await q.query<{ id: string }>("select id from users where player_code=$1", [b.data.player_code])).rows[0];
      if (!t) return err(rep, 404, "Bu koda sahip oyuncu yok");
      if (await myMembership(q, t.id)) return err(rep, 409, "Oyuncu zaten bir klanda");
      const dup = (await q.query("select 1 from clan_invites where clan_id=$1 and user_id=$2 and status='pending'", [m.clan_id, t.id])).rows.length;
      if (dup) return err(rep, 409, "Bu oyuncuya zaten davet gönderilmiş");
      await q.query("insert into clan_invites(clan_id, user_id, invited_by) values ($1,$2,$3)", [m.clan_id, t.id, uid]);
      await clog(q, m.clan_id, m.name, t.id, uid, "invite");
      return { ok: true };
    });
  });
  app.get("/v1/invites", pre, async (req) =>
    (await db.query(`select i.id, c.id as clan_id, c.name, c.tag, c.emblem, c.banner_color, i.created_at from clan_invites i join clans c on c.id=i.clan_id
       where i.user_id=$1 and i.status='pending' order by i.id desc limit 20`, [uidOf(req)])).rows);
  app.post("/v1/invites/:id/:decision", pre, async (req, rep) => {
    const { id, decision } = req.params as any, iid = Number(id), uid = uidOf(req);
    if (!Number.isInteger(iid) || !["accept", "decline"].includes(decision)) return err(rep, 400, "invalid");
    return db.tx(async (q) => {
      const inv = (await q.query<{ clan_id: string }>("select clan_id from clan_invites where id=$1 and user_id=$2 and status='pending' for update", [iid, uid])).rows[0];
      if (!inv) return err(rep, 404, "Davet yok");
      if (decision === "decline") { await q.query("update clan_invites set status='declined' where id=$1", [iid]); return { ok: true }; }
      if (await myMembership(q, uid)) return err(rep, 409, "Zaten bir klandasın; önce ayrıl");
      const c = (await q.query("select * from clans where id=$1 for update", [inv.clan_id])).rows[0] as any;
      const n = Number((await q.query("select count(*) as n from clan_members where clan_id=$1", [inv.clan_id])).rows[0].n);
      if (n >= c.max_members) return err(rep, 403, "Klan dolu");
      await q.query("update clan_invites set status='accepted' where id=$1", [iid]);
      await q.query("insert into clan_members(clan_id, user_id, role) values ($1,$2,'member')", [inv.clan_id, uid]);
      await clog(q, inv.clan_id, c.name, uid, uid, "join", { via: "invite" });
      return { ok: true };
    });
  });

  // ---------- sıralamalar ----------
  const valueSql = (scope: string) => scope === "all" ? "e.validated_net_worth" :
    "greatest(0, e.validated_net_worth - coalesce(s.start_worth, e.validated_net_worth))";
  const joinSql = (scope: string) => scope === "all" ? "" : "left join score_snapshots s on s.user_id=e.user_id and s.period=$2";
  const periodOf = (scope: string) => (scope === "daily" ? periods().d : periods().m);
  const scopeSchema = z.enum(["all", "daily", "monthly"]);

  app.get("/v1/leaderboard", pre, async (req, rep) => {
    const q = z.object({ scope: scopeSchema.default("all"), league: z.coerce.number().int().min(0).max(15).default(0) }).safeParse(req.query);
    if (!q.success) return err(rep, 400, "invalid");
    const uid = uidOf(req), { scope, league } = q.data;
    const lo = league ? LEAGUE_MINS[league - 1] : 0, hi = league && league < 15 ? LEAGUE_MINS[league] : 9e15;
    const params: unknown[] = [lo, hi];
    if (scope !== "all") params.push(periodOf(scope));
    // $1,$2 = servet aralığı; dönem parametresi 3. sırada
    const sql = `with r as (
        select u.id, coalesce(u.display_name, u.username, 'Oyuncu-' || substr(u.id::text,1,5)) as name,
               e.validated_net_worth as net_worth, ${valueSql(scope).replace(/\$2/g, "$3")} as value,
               cm.clan_id, c.tag
        from player_economy e join users u on u.id=e.user_id
        ${scope === "all" ? "" : "left join score_snapshots s on s.user_id=e.user_id and s.period=$3"}
        left join clan_members cm on cm.user_id=u.id left join clans c on c.id=cm.clan_id
        where u.flagged=false and (u.banned_until is null or u.banned_until < now())
          and e.validated_net_worth >= $1 and e.validated_net_worth < $2)
      select id, name, net_worth, value, tag, rank() over (order by value desc, net_worth desc) as rank from r order by rank, id limit 100`;
    const top = (await db.query(sql, params)).rows.map((x: any) => ({ rank: Number(x.rank), name: x.name, tag: x.tag, net_worth: Number(x.net_worth), value: Number(x.value), me: x.id === uid, id: x.id }));
    const meSql = sql.replace("limit 100", "").replace("select id, name", "select id, name");
    const all = (await db.query(`select * from (${meSql}) z where id=$${params.length + 1}`, [...params, uid])).rows[0] as any;
    return { scope, league, top, me: all ? { rank: Number(all.rank), value: Number(all.value), net_worth: Number(all.net_worth) } : null };
  });

  app.get("/v1/clans/ranking", pre, async (req, rep) => {
    const q = z.object({ scope: scopeSchema.default("all") }).safeParse(req.query);
    if (!q.success) return err(rep, 400, "invalid");
    const { scope } = q.data, uid = uidOf(req);
    const params: unknown[] = scope === "all" ? [] : [periodOf(scope)];
    const val = scope === "all" ? "e.validated_net_worth" : "greatest(0, e.validated_net_worth - coalesce(s.start_worth, e.validated_net_worth))";
    const sql = `with r as (select c.id, c.name, c.tag, c.emblem, c.banner_color, count(*) as members, sum(${val}) as value
        from clans c join clan_members cm on cm.clan_id=c.id join player_economy e on e.user_id=cm.user_id join users u on u.id=cm.user_id and u.flagged=false
        ${scope === "all" ? "" : "left join score_snapshots s on s.user_id=e.user_id and s.period=$1"}
        group by c.id)
      select *, rank() over (order by value desc, id) as rank from r order by rank limit 100`;
    const top = (await db.query(sql, params)).rows.map((x: any) => ({ ...x, id: Number(x.id), members: Number(x.members), value: Number(x.value), rank: Number(x.rank) }));
    const mm = (await db.query("select clan_id, role from clan_members where user_id=$1", [uid])).rows[0];
    const myId = mm ? Number(mm.clan_id) : null, staff = mm && (mm.role === "leader" || mm.role === "deputy" || mm.role === "officer");
    // Klan serveti/parası yalnızca kendi klanının yetkililerine görünür; sıra, üye sayısı herkese açıktır.
    return { scope, top: top.map((c: any) => ({ ...c, value: c.id === myId && staff ? c.value : null })), my_clan_id: myId };
  });

  // ---------- klanlar ----------
  const clanBase = z.object({
    emblem: z.enum(EMBLEMS as [string, ...string[]]).default("shield"),
    banner_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#1d3a86"),
    cover: z.enum(COVERS as [string, ...string[]]).default("skyline"),
    description: z.string().trim().max(120).default(""),
    join_mode: z.enum(["open", "application", "closed"]).default("open"),
    min_net_worth: z.number().int().min(0).max(1e13).default(0),
  });
  const myMembership = async (q: Db, uid: string) => (await q.query<{ clan_id: string; role: string; name: string }>(
    "select cm.clan_id, cm.role, c.name from clan_members cm join clans c on c.id=cm.clan_id where cm.user_id=$1", [uid])).rows[0];
  const clog = (q: Db, clanId: string | number, name: string, uid: string | null, actor: string | null, kind: string, detail: unknown = {}) =>
    q.query("insert into clan_log(clan_id, clan_name, user_id, actor_id, kind, detail) values ($1,$2,$3,$4,$5,$6)", [clanId, name, uid, actor, kind, JSON.stringify(detail)]);

  app.post("/v1/clans", pre, async (req, rep) => {
    const b = clanBase.extend({ name: z.string().trim().min(3).max(24), tag: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,5}$/) }).safeParse(req.body);
    if (!b.success) return err(rep, 400, "Klan adı 3–24 karakter, etiket 2–5 harf/rakam olmalı");
    const uid = uidOf(req);
    try {
      return await db.tx(async (q) => {
        if (await myMembership(q, uid)) return err(rep, 409, "Zaten bir klandasın");
        const d = b.data;
        const c = (await q.query<{ id: string }>(
          `insert into clans(name, tag, description, join_mode, min_net_worth, emblem, banner_color, cover) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
          [d.name, d.tag, d.description, d.join_mode, d.min_net_worth, d.emblem, d.banner_color, d.cover])).rows[0];
        await q.query("insert into clan_members(clan_id, user_id, role) values ($1,$2,'leader')", [c.id, uid]);
        await clog(q, c.id, d.name, uid, uid, "create");
        return { id: Number(c.id) };
      });
    } catch (e: any) { if (String(e.message).includes("unique") || e.code === "23505") return err(rep, 409, "Bu klan adı veya etiketi alınmış"); throw e; }
  });

  app.get("/v1/clans", pre, async (req) => {
    const qs = String((req.query as any).q ?? "").trim().slice(0, 24);
    const r = await db.query(
      `select * from (select c.id, c.name, c.tag, c.description, c.join_mode, c.min_net_worth, c.emblem, c.banner_color, c.cover, c.max_members,
              count(cm.user_id) as members, coalesce(sum(e.validated_net_worth),0) as total_worth,
              rank() over (order by coalesce(sum(e.validated_net_worth),0) desc, c.id) as rank
       from clans c left join clan_members cm on cm.clan_id=c.id left join player_economy e on e.user_id=cm.user_id
       group by c.id) z
       where ($1 = '' or name ilike '%' || $1 || '%' or upper(tag) = upper($1) or tag ilike $1 || '%')
       order by rank limit 50`, [qs]);
    // Servet/kasa bilgisi dışarıya verilmez; yalnızca sıra ve üye sayısı.
    return r.rows.map((x: any) => ({ id: Number(x.id), name: x.name, tag: x.tag, description: x.description, join_mode: x.join_mode, min_net_worth: Number(x.min_net_worth),
      emblem: x.emblem, banner_color: x.banner_color, cover: x.cover, max_members: x.max_members, members: Number(x.members), rank: Number(x.rank) }));
  });

  app.get("/v1/clans/:id", pre, async (req, rep) => {
    const id = Number((req.params as any).id);
    if (!Number.isInteger(id)) return err(rep, 400, "invalid");
    const c = (await db.query("select * from clans where id=$1", [id])).rows[0] as any;
    if (!c) return err(rep, 404, "Klan yok");
    const members = (await db.query(
      `select u.id, coalesce(u.display_name, u.username, 'Oyuncu-' || substr(u.id::text,1,5)) as name, cm.role, cm.joined_at, u.last_seen, e.validated_net_worth as net_worth
       from clan_members cm join users u on u.id=cm.user_id left join player_economy e on e.user_id=u.id where cm.clan_id=$1`, [id])).rows as any[];
    members.sort((a, b) => ROLE_RANK[a.role] - ROLE_RANK[b.role] || Number(b.net_worth) - Number(a.net_worth));
    const uid = uidOf(req);
    const me = members.find((m) => m.id === uid);
    const canSee = !!me && (me.role === "leader" || me.role === "deputy" || me.role === "officer");
    const rk = (await db.query<{ rank: string }>(`select rank from (select c2.id, rank() over (order by coalesce(sum(e.validated_net_worth),0) desc, c2.id) as rank from clans c2
      left join clan_members cm on cm.clan_id=c2.id left join player_economy e on e.user_id=cm.user_id group by c2.id) z where id=$1`, [id])).rows[0];
    // Para bilgisi (klan toplamı ve üye serveti) yalnızca kendi klanının yetkililerine görünür.
    return {
      id, name: c.name, tag: c.tag, description: c.description, join_mode: c.join_mode, min_net_worth: Number(c.min_net_worth), emblem: c.emblem, banner_color: c.banner_color, cover: c.cover, max_members: c.max_members,
      rank: Number(rk?.rank ?? 0),
      members: members.map((m) => ({ id: m.id, name: m.name, role: m.role, joined_at: m.joined_at, last_seen: me ? m.last_seen : null, net_worth: canSee ? Number(m.net_worth ?? 0) : null, me: m.id === uid })), my_role: me?.role ?? null,
      total_worth: canSee ? members.reduce((a, m) => a + Number(m.net_worth ?? 0), 0) : null, money_visible: canSee,
    };
  });

  app.post("/v1/clans/:id/join", pre, async (req, rep) => {
    const id = Number((req.params as any).id), uid = uidOf(req);
    if (!Number.isInteger(id)) return err(rep, 400, "invalid");
    return db.tx(async (q) => {
      if (await myMembership(q, uid)) return err(rep, 409, "Zaten bir klandasın; önce ayrıl");
      const c = (await q.query("select * from clans where id=$1 for update", [id])).rows[0] as any;
      if (!c) return err(rep, 404, "Klan yok");
      if (c.join_mode === "closed") return err(rep, 403, "Klan katılıma kapalı");
      const w = Number((await q.query("select validated_net_worth from player_economy where user_id=$1", [uid])).rows[0]?.validated_net_worth ?? 0);
      if (w < Number(c.min_net_worth)) return err(rep, 403, `Minimum net servet gerekli: ${Number(c.min_net_worth)} (sende ${w})`);
      const n = Number((await q.query("select count(*) as n from clan_members where clan_id=$1", [id])).rows[0].n);
      if (n >= c.max_members) return err(rep, 403, "Klan dolu");
      if (c.join_mode === "application") {
        await q.query("update clan_applications set status='cancelled' where clan_id=$1 and user_id=$2 and status='pending'", [id, uid]);
        await q.query("insert into clan_applications(clan_id, user_id) values ($1,$2)", [id, uid]);
        await clog(q, id, c.name, uid, uid, "apply");
        return { status: "applied" };
      }
      await q.query("insert into clan_members(clan_id, user_id, role) values ($1,$2,'member')", [id, uid]);
      await clog(q, id, c.name, uid, uid, "join", { net_worth: w });
      return { status: "joined" };
    });
  });

  app.post("/v1/clans/leave", pre, async (req, rep) => {
    const uid = uidOf(req);
    return db.tx(async (q) => {
      const m = await myMembership(q, uid);
      if (!m) return err(rep, 404, "Klanda değilsin");
      const n = Number((await q.query("select count(*) as n from clan_members where clan_id=$1", [m.clan_id])).rows[0].n);
      if (m.role === "leader" && n > 1) return err(rep, 409, "Lider ayrılmadan önce liderliği devretmeli");
      await q.query("delete from clan_members where user_id=$1", [uid]);
      await clog(q, m.clan_id, m.name, uid, uid, "leave");
      if (n === 1) { await clog(q, m.clan_id, m.name, null, uid, "disband"); await q.query("delete from clans where id=$1", [m.clan_id]); }
      return { ok: true };
    });
  });

  const staffOnly = async (q: Db, uid: string) => { const m = await myMembership(q, uid); return m && (m.role === "leader" || m.role === "deputy") ? m : null; };
  app.put("/v1/clans/mine", pre, async (req, rep) => {
    const b = clanBase.partial().safeParse(req.body);
    if (!b.success) return err(rep, 400, "invalid");
    const uid = uidOf(req);
    return db.tx(async (q) => {
      const m = await staffOnly(q, uid);
      if (!m) return err(rep, 403, "Yetkin yok");
      const d = b.data, sets: string[] = [], vals: unknown[] = [m.clan_id];
      for (const [k, v] of Object.entries(d)) { vals.push(v); sets.push(`${k}=$${vals.length}`); }
      if (!sets.length) return { ok: true };
      await q.query(`update clans set ${sets.join(",")} where id=$1`, vals);
      await clog(q, m.clan_id, m.name, null, uid, "edit", d);
      return { ok: true };
    });
  });

  app.get("/v1/clans/mine/applications", pre, async (req, rep) => {
    const m = await staffOnly(db, uidOf(req));
    if (!m) return err(rep, 403, "Yetkin yok");
    return (await db.query(
      `select a.id, a.created_at, coalesce(u.display_name, u.username, 'Oyuncu-' || substr(u.id::text,1,5)) as name, e.validated_net_worth as net_worth, u.created_at as account_created, u.last_seen
       from clan_applications a join users u on u.id=a.user_id left join player_economy e on e.user_id=u.id
       where a.clan_id=$1 and a.status='pending' and a.expires_at > now() order by a.id`, [m.clan_id])).rows;
  });
  app.post("/v1/clans/applications/:id/:decision", pre, async (req, rep) => {
    const { id, decision } = req.params as any; const aid = Number(id), uid = uidOf(req);
    if (!Number.isInteger(aid) || !["accept", "reject"].includes(decision)) return err(rep, 400, "invalid");
    return db.tx(async (q) => {
      const m = await staffOnly(q, uid);
      if (!m) return err(rep, 403, "Yetkin yok");
      const a = (await q.query<{ user_id: string }>("select user_id from clan_applications where id=$1 and clan_id=$2 and status='pending' for update", [aid, m.clan_id])).rows[0];
      if (!a) return err(rep, 404, "Başvuru yok");
      if (decision === "reject") { await q.query("update clan_applications set status='rejected' where id=$1", [aid]); await clog(q, m.clan_id, m.name, a.user_id, uid, "reject"); return { ok: true }; }
      if (await myMembership(q, a.user_id)) { await q.query("update clan_applications set status='cancelled' where id=$1", [aid]); return err(rep, 409, "Oyuncu başka klanda"); }
      const n = Number((await q.query("select count(*) as n from clan_members where clan_id=$1", [m.clan_id])).rows[0].n);
      const max = Number((await q.query("select max_members from clans where id=$1", [m.clan_id])).rows[0].max_members);
      if (n >= max) return err(rep, 403, "Klan dolu");
      await q.query("update clan_applications set status='accepted' where id=$1", [aid]);
      await q.query("insert into clan_members(clan_id, user_id, role) values ($1,$2,'member')", [m.clan_id, a.user_id]);
      await clog(q, m.clan_id, m.name, a.user_id, uid, "join", { via: "application" });
      return { ok: true };
    });
  });
  app.post("/v1/clans/kick", pre, async (req, rep) => {
    const b = z.object({ user_id: z.string().uuid() }).safeParse(req.body);
    if (!b.success) return err(rep, 400, "invalid");
    const uid = uidOf(req);
    return db.tx(async (q) => {
      const m = await staffOnly(q, uid);
      if (!m) return err(rep, 403, "Yetkin yok");
      const t = (await q.query<{ role: string }>("select role from clan_members where clan_id=$1 and user_id=$2", [m.clan_id, b.data.user_id])).rows[0];
      if (!t) return err(rep, 404, "Üye yok");
      if (ROLE_RANK[t.role] <= ROLE_RANK[m.role]) return err(rep, 403, "Eşit veya üst rütbedekini atamazsın");
      await q.query("delete from clan_members where clan_id=$1 and user_id=$2", [m.clan_id, b.data.user_id]);
      await clog(q, m.clan_id, m.name, b.data.user_id, uid, "kick");
      return { ok: true };
    });
  });
  app.post("/v1/clans/promote", pre, async (req, rep) => {
    const b = z.object({ user_id: z.string().uuid(), role: z.enum(["deputy", "officer", "member", "leader"]) }).safeParse(req.body);
    if (!b.success) return err(rep, 400, "invalid");
    const uid = uidOf(req);
    return db.tx(async (q) => {
      const m = await myMembership(q, uid);
      if (!m || m.role !== "leader") return err(rep, 403, "Yalnızca lider rütbe verebilir");
      if (b.data.user_id === uid) return err(rep, 400, "Kendine rütbe veremezsin");
      const t = await myMembership(q, b.data.user_id);
      if (!t || t.clan_id !== m.clan_id) return err(rep, 404, "Üye yok");
      if (b.data.role === "deputy" && Number((await q.query("select count(*) as n from clan_members where clan_id=$1 and role='deputy'", [m.clan_id])).rows[0].n) >= 2) return err(rep, 409, "En fazla 2 lider yardımcısı");
      if (b.data.role === "officer" && Number((await q.query("select count(*) as n from clan_members where clan_id=$1 and role='officer'", [m.clan_id])).rows[0].n) >= 3) return err(rep, 409, "En fazla 3 yetkili");
      if (b.data.role === "leader") { await q.query("update clan_members set role='deputy' where user_id=$1", [uid]); }
      await q.query("update clan_members set role=$2 where user_id=$1", [b.data.user_id, b.data.role]);
      await clog(q, m.clan_id, m.name, b.data.user_id, uid, b.data.role === "leader" ? "leader_transfer" : "role", { role: b.data.role });
      return { ok: true };
    });
  });

  // ---------- yönetici: para yükleme, oyuncu ayrıntısı, klan günlüğü ----------
  const adm = { preHandler: app.authAdmin };
  app.post("/admin/players/:id/grant", adm, async (req, rep) => {
    const b = z.object({ amount: z.number().int().min(1).max(1e12), note: z.string().max(120).default("") }).safeParse(req.body);
    const id = (req.params as any).id;
    if (!b.success || !/^[0-9a-f-]{36}$/i.test(id)) return err(rep, 400, "Tutar 1–1.000.000.000.000 arasında olmalı");
    const u = (await db.query("select id from users where id=$1", [id])).rows[0];
    if (!u) return err(rep, 404, "Oyuncu yok");
    const g = (await db.query<{ id: string }>("insert into admin_grants(user_id, amount, note, admin) values ($1,$2,$3,'admin') returning id", [id, b.data.amount, b.data.note])).rows[0];
    await db.query("insert into admin_audit(actor, action, target, detail) values ('admin','grant',$1,$2)", [id, JSON.stringify(b.data)]);
    return { ok: true, grant_id: Number(g.id) };
  });
  app.get("/admin/players/:id/detail", adm, async (req, rep) => {
    const id = (req.params as any).id;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return err(rep, 400, "invalid");
    const user = (await db.query("select id, username, display_name, device_id, created_at, last_seen, banned_until, flagged, flag_reason from users where id=$1", [id])).rows[0];
    if (!user) return err(rep, 404, "Oyuncu yok");
    const [eco, ledger, events, clan, grants, clanNow] = await Promise.all([
      db.query("select money, validated_net_worth, reported_net_worth, last_sync, stats from player_economy where user_id=$1", [id]),
      db.query("select client_tx_id, delta, reason, balance_after, created_at from money_ledger where user_id=$1 order by id desc limit 100", [id]),
      db.query("select kind, detail, created_at from account_events where user_id=$1 order by id desc limit 100", [id]),
      db.query("select clan_name, kind, detail, created_at from clan_log where user_id=$1 order by id desc limit 100", [id]),
      db.query("select id, amount, note, created_at, claimed_at from admin_grants where user_id=$1 order by id desc limit 50", [id]),
      db.query("select c.name, cm.role from clan_members cm join clans c on c.id=cm.clan_id where cm.user_id=$1", [id]),
    ]);
    return { user, economy: eco.rows[0] ?? null, ledger: ledger.rows, events: events.rows, clan_log: clan.rows, grants: grants.rows, clan: clanNow.rows[0] ?? null };
  });
  app.get("/admin/clans", adm, async () => (await db.query(
    `select c.id, c.name, c.tag, c.join_mode, c.created_at, count(cm.user_id) as members, coalesce(sum(e.validated_net_worth),0) as total_worth
     from clans c left join clan_members cm on cm.clan_id=c.id left join player_economy e on e.user_id=cm.user_id group by c.id order by total_worth desc limit 200`)).rows);
  app.get("/admin/clan-log", adm, async () => (await db.query(
    `select l.id, l.clan_name, l.kind, l.detail, l.created_at, coalesce(u.display_name, u.username, substr(l.user_id::text,1,8)) as player, l.user_id,
            coalesce(a.display_name, a.username, substr(l.actor_id::text,1,8)) as actor
     from clan_log l left join users u on u.id=l.user_id left join users a on a.id=l.actor_id order by l.id desc limit 300`)).rows);
  app.get("/admin/account-events", adm, async () => (await db.query(
    `select e.id, e.kind, e.detail, e.created_at, e.user_id, coalesce(u.display_name, u.username, substr(e.user_id::text,1,8)) as player
     from account_events e left join users u on u.id=e.user_id order by e.id desc limit 300`)).rows);
}
