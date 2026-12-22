/**
 * Aşama 12: bireysel haftalık sıralama. Dönem: pazartesi 00:00 UTC → sonraki pazartesi 00:00 UTC (gerçek takvim; oyun içi 5 dk'lık gün DEĞİL).
 * Puan yalnız sunucunun yazdığı baz net kâr (reklam/boost ek kısmı hariç, işlem zamanının UTC gününe) + talep edilen görevler + tamamlanan üretim/ihale hedefleri.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import * as E from "../../mobile-app/src/engine/economy";
import type { GameState } from "../../mobile-app/src/engine/types";
import type { Db } from "./db.js";
import { creditGameState } from "./game.js";
import { notify } from "./notify.js";
import { boards, type Boards } from "../../mobile-app/src/engine/boards";
import { LEAGUE_MINS } from "./social.js";

export const DAY = 86400_000, WEEK = 7 * DAY;
export const CAP = { dayBase: 100, dayTask: 40, dayGoal: 20, taskEach: 10, goalEach: 10, day: 160, week: 1120, minPoints: 100 };
export const DEFAULT_REWARDS = [{ money: 1500, gold: 15 }, { money: 900, gold: 10 }, { money: 500, gold: 5 }, { money: 200, gold: 2 }, { money: 200, gold: 2 }, { money: 200, gold: 2 }, { money: 100, gold: 1 }, { money: 100, gold: 1 }, { money: 100, gold: 1 }, { money: 100, gold: 1 }];
export const weekStart = (ms: number) => { const d = new Date(Math.floor(ms / DAY) * DAY); const dow = (d.getUTCDay() + 6) % 7; return d.getTime() - dow * DAY; };
export const weekId = (ms: number) => new Date(weekStart(ms)).toISOString().slice(0, 10);
export const weekRange = (id: string) => { const s = Date.parse(id + "T00:00:00Z"); return { start: s, end: s + WEEK }; };
export const prevWeek = (id: string) => weekId(Date.parse(id + "T00:00:00Z") - WEEK);
export const weekDays = (id: string) => Array.from({ length: 7 }, (_, i) => new Date(Date.parse(id + "T00:00:00Z") + i * DAY).toISOString().slice(0, 10));
/** Günlük hedef: haftanın başındaki net servetin %3'ü (en az 5.000 TL); hafta içinde DONDURULUR (weekly_targets). */
export const targetFor = (netWorth: number) => Math.max(5000, Math.round(netWorth * 0.03));

export interface Score { points: number; base: number; task: number; goal: number; variety: number; core: number }
/** Saf puan hesabı (testli). coreD: UTC gün → baz net kâr; ev: bu haftanın olayları. Günlük tavan 160, haftalık 1120. */
export function scoreWeek(week: string, coreD: Record<string, number>, target: number, ev: { kind: string; day: string; ref: string }[]): Score {
  let base = 0, task = 0, goal = 0, core = 0; const variety = new Set<string>();
  for (const day of weekDays(week)) {
    const net = coreD[day] ?? 0; core += Math.max(0, net);
    const b = Math.floor(CAP.dayBase * Math.min(1, Math.max(0, net) / Math.max(target, 1)));
    const evd = ev.filter((e) => e.day === day), tk = evd.filter((e) => e.kind === "task"), gl = evd.filter((e) => e.kind === "goal");
    for (const e of tk) variety.add(e.ref.split(":")[1]);
    const tp = Math.min(CAP.dayTask, tk.length * CAP.taskEach), gp = Math.min(CAP.dayGoal, gl.length * CAP.goalEach);
    base += b; task += tp; goal += gp;
  }
  const points = Math.min(CAP.week, Math.min(700, base) + Math.min(280, task) + Math.min(140, goal));
  return { points, base: Math.min(700, base), task: Math.min(280, task), goal: Math.min(140, goal), variety: variety.size, core: Math.round(core) };
}

export async function rewardsFor(db: Db, week: string) { const r = (await db.query<{ rewards: typeof DEFAULT_REWARDS }>("select rewards from weekly_config where from_week <= $1 order by from_week desc limit 1", [week])).rows[0]; return r?.rewards ?? DEFAULT_REWARDS; }

let lastRefresh = new Map<string, number>();
/** Haftanın puanlarını oyun durumlarından yeniden hesaplar (O(oyuncu); 30 sn önbellek). Test hesapları, işaretli/bloke/bekletmeli hesaplar dışarıda. */
export async function refreshWeek(db: Db, week: string, nowMs: number, force = false) {
  if (!force && nowMs - (lastRefresh.get(week) ?? 0) < 30_000) return; lastRefresh.set(week, nowMs);
  const rows = (await db.query<{ user_id: string; state: GameState }>(`select gs.user_id, gs.state from game_state gs join users u on u.id=gs.user_id
     where not u.is_test and not u.flagged and (u.banned_until is null or u.banned_until < now()) and not exists (select 1 from weekly_holds h where h.user_id=u.id)`)).rows;
  const days = weekDays(week), ev = (await db.query<{ user_id: string; kind: string; day: string; ref: string }>("select user_id, kind, day, ref from weekly_events where day = any($1)", [days])).rows;
  const byUser = new Map<string, typeof ev>(); for (const e of ev) { const a = byUser.get(e.user_id) ?? []; a.push(e); byUser.set(e.user_id, a); }
  const tg = new Map((await db.query<{ user_id: string; target: string }>("select user_id, target from weekly_targets where week=$1", [week])).rows.map((r) => [r.user_id, Number(r.target)]));
  const old = new Map((await db.query<{ user_id: string; points: number; adj: number }>("select user_id, points, adj from weekly_scores where week=$1", [week])).rows.map((r) => [r.user_id, r]));
  for (const r of rows) {
    const cd = r.state.coreD ?? {}; if (!days.some((d) => cd[d]) && !byUser.has(r.user_id) && !old.has(r.user_id)) continue;       // hiç etkinliği yok
    const nw = E.netWorth(r.state); let target = tg.get(r.user_id);
    if (target === undefined) { target = targetFor(nw); await db.query("insert into weekly_targets(week, user_id, target, net_worth) values ($1,$2,$3,$4) on conflict do nothing", [week, r.user_id, target, nw]); }
    const sc = scoreWeek(week, cd, target, byUser.get(r.user_id) ?? []), adj = old.get(r.user_id)?.adj ?? 0, total = Math.max(0, Math.min(CAP.week, sc.points + adj));
    const changed = !old.has(r.user_id) || old.get(r.user_id)!.points !== total;
    await db.query(`insert into weekly_scores(week, user_id, points, base, task_pts, goal_pts, core, variety, adj, net_worth, reached_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,to_timestamp($11/1000.0))
      on conflict (week, user_id) do update set points=$3, base=$4, task_pts=$5, goal_pts=$6, core=$7, variety=$8, net_worth=$10, reached_at = case when $12 then to_timestamp($11/1000.0) else weekly_scores.reached_at end`,
      [week, r.user_id, total, sc.base, sc.task, sc.goal, sc.core, sc.variety, adj, nw, nowMs, changed]);
  }
}

const RANKED = `select s.user_id, s.points, s.variety, s.core, s.net_worth, s.reached_at, coalesce(u.display_name, u.username, 'Oyuncu-' || substr(u.id::text,1,5)) as name, u.chat_country as country, c.tag,
  row_number() over (order by s.points desc, s.variety desc, s.reached_at asc, s.user_id asc) as rank
  from weekly_scores s join users u on u.id=s.user_id left join clan_members cm on cm.user_id=u.id left join clans c on c.id=cm.clan_id
  where s.week=$1 and s.points > 0 and not u.is_test and not u.flagged and (u.banned_until is null or u.banned_until < now()) and not exists (select 1 from weekly_holds h where h.user_id=u.id)`;

/** Haftayı kapat: tek sefer (weekly_results birincil anahtarı + işlem), ilk 10'a atomik ödeme (kimlik anahtarı wk:hafta:kullanıcı), podyum anlık görüntüsü değişmez. */
export const APPEAL_MS = 24 * 3600_000;
export async function closeWeek(db: Db, week: string, nowMs: number): Promise<"closed" | "already" | "not_due"> {
  if (nowMs < weekRange(week).end) return "not_due";
  await refreshWeek(db, week, nowMs, true);
  return db.tx(async (t) => {
    const ins = await t.query("insert into weekly_results(week, status) values ($1,'pending') on conflict do nothing returning week", [week]); if (!ins.rows.length) return "already" as const;
    const rewards = await rewardsFor(t, week); await t.query("update weekly_results set config=$2 where week=$1", [week, JSON.stringify(rewards)]);
    const top = (await t.query<any>(`select * from (${RANKED}) r where rank <= 10 and points >= $2 order by rank`, [week, CAP.minPoints])).rows;
    for (const r of top) {
      const rw = rewards[Number(r.rank) - 1]; if (!rw) continue;
      await t.query("insert into weekly_podium(week, rank, user_id, name, country, points, money, gold, pay_status) values ($1,$2,$3,$4,$5,$6,$7,$8,'pending')", [week, Number(r.rank), r.user_id, r.name, r.country, r.points, rw.money, rw.gold]);
    }
    await t.query("insert into weekly_audit(actor, action, week, detail) values ('system','close',$1,$2)", [week, JSON.stringify({ podium: top.length, payout_after: new Date(weekRange(week).end + APPEAL_MS).toISOString() })]);
    return "closed" as const;
  });
}
/** Tek bir podyum satırını öder (idempotent: ledger anahtarı wk:hafta:kullanıcı). Bekletilen/şüpheli hesap ödenmez, 'withheld' olur. */
async function payRow(t: Db, week: string, r: any, nowMs: number): Promise<"paid" | "withheld"> {
  const bad = (await t.query<any>("select (u.is_test or u.flagged or (u.banned_until is not null and u.banned_until > now()) or exists (select 1 from weekly_holds h where h.user_id=u.id) or exists (select 1 from weekly_appeals a where a.week=$2 and a.user_id=u.id and a.status='open')) as bad from users u where u.id=$1", [r.user_id, week])).rows[0];
  if (!bad || bad.bad) { await t.query("update weekly_podium set pay_status='withheld' where week=$1 and user_id=$2", [week, r.user_id]); return "withheld"; }
  await creditGameState(t, r.user_id, nowMs, "weekly", "weekly_reward", `wk:${week}:${r.user_id}`, (s) => { const n = structuredClone(s); n.money = Math.round((n.money + Number(r.money)) * 100) / 100; n.diamonds += r.gold; return n; });
  await t.query("update weekly_podium set pay_status='paid', paid_at=$3 where week=$1 and user_id=$2", [week, r.user_id, new Date(nowMs).toISOString()]);
  await notify(t, r.user_id, { cat: "rank", kind: "weekly_reward", title: "Haftalık sıralama ödülü", body: `${Number(r.rank)}. oldun: +${Number(r.money)} TL${r.gold ? `, +${r.gold} altın` : ""}.`, screen: "rank", dedup: `weekly:${week}` }, Date.now());
  return "paid";
}
/** İtiraz penceresi (24 sa) dolan haftaların bekleyen ödüllerini öder. */
export async function payDueWeeks(db: Db, nowMs: number): Promise<string[]> {
  const out: string[] = [];
  for (const w of (await db.query<{ week: string }>("select week from weekly_results where status='pending' order by week")).rows.map((r) => r.week)) {
    if (nowMs < weekRange(w).end + APPEAL_MS) continue;
    await db.tx(async (t) => { const lock = (await t.query("select 1 from weekly_results where week=$1 and status='pending' for update", [w])).rows; if (!lock.length) return;
      const rows = (await t.query<any>("select * from weekly_podium where week=$1 and pay_status='pending' order by rank", [w])).rows; let paid = 0, held = 0;
      for (const r of rows) (await payRow(t, w, r, nowMs)) === "paid" ? paid++ : held++;
      await t.query("update weekly_results set status='paid' where week=$1", [w]); await t.query("insert into weekly_audit(actor, action, week, detail) values ('system','payout',$1,$2)", [w, JSON.stringify({ paid, withheld: held })]); out.push(w); });
  }
  return out;
}
/** Kapanmamış geçmiş haftaları sırayla kapatır (çökme sonrası yeniden oynatma güvenli: aynı hafta ikinci kez kapanmaz). */
export async function closeDueWeeks(db: Db, nowMs: number): Promise<string[]> {
  const cur = weekId(nowMs), first = (await db.query<{ w: string | null }>("select min(week) w from weekly_scores")).rows[0]?.w, out: string[] = [];
  if (!first) return out;
  for (let w = first; w < cur; w = weekId(Date.parse(w + "T00:00:00Z") + WEEK)) if ((await closeWeek(db, w, nowMs)) === "closed") out.push(w);
  await payDueWeeks(db, nowMs);
  return out;
}

export async function weeklyRoutes(app: FastifyInstance, now: () => number, rateScale = 1) {
  const db: Db = app.db, pre = { preHandler: app.authUser }, adm = { preHandler: app.authAdmin };
  const uidOf = (req: any) => (req.user as { sub: string }).sub; const lim = (max: number) => ({ config: { rateLimit: { max: max * rateScale, timeWindow: "1 minute" } } });
  const prep = async () => { await closeDueWeeks(db, now()); await refreshWeek(db, weekId(now()), now()); };
  /** Aşama 16.4: marka/sektör/şehir/prestij tabloları (ekonomik sıralamadan ayrı; ≥20 yorum örneklemi; 60 sn önbellek). */
  let bc: { at: number; v: Boards } | null = null;
  app.get("/v1/rankings/boards", { ...pre, ...lim(30) }, async () => {
    if (bc && now() - bc.at < 60_000) return bc.v;
    const rows = (await db.query<{ id: string; name: string; state: GameState }>(`select u.id, coalesce(u.display_name, u.username, 'Oyuncu-' || substr(u.id::text,1,5)) as name, g.state from game_state g join users u on u.id=g.user_id
      where not u.is_test and not u.flagged and (u.banned_until is null or u.banned_until < now()) and not exists (select 1 from weekly_holds h where h.user_id=u.id)`)).rows;
    const v = boards(rows.map((r) => ({ id: r.id, name: r.name, s: r.state }))); bc = { at: now(), v }; return v;
  });
  /** Geçen haftanın ilk 3'ü: efekt YALNIZ içinde bulunulan hafta boyunca geçerli (sonraki haftanın sonunda biter). */
  app.get("/v1/weekly/standings", { ...pre, ...lim(60) }, async (req, rep) => {
    const q = z.object({ scope: z.enum(["current", "last"]).default("current"), country: z.string().length(2).optional(), league: z.coerce.number().int().min(0).max(15).default(0), page: z.coerce.number().int().min(0).max(1000).default(0) }).safeParse(req.query);
    if (!q.success) return rep.code(400).send({ error: "invalid" }); await prep();
    const cur = weekId(now()), week = q.data.scope === "current" ? cur : prevWeek(cur), rg = weekRange(week), uid = uidOf(req);
    const lo = q.data.league ? LEAGUE_MINS[q.data.league - 1] : 0, hi = q.data.league && q.data.league < 15 ? LEAGUE_MINS[q.data.league] : 9e15;
    const filt = `select * from (${RANKED}) r where ($2::text is null or country=$2) and net_worth >= $3 and net_worth < $4`;
    const base = [week, q.data.country?.toUpperCase() ?? null, lo, hi];
    const rows = (await db.query<any>(`select user_id, name, tag, country, points, variety, row_number() over (order by rank) as rk from (${filt}) f order by rank limit 100 offset $5`, [...base, q.data.page * 100])).rows;
    const mine = (await db.query<any>(`select * from (select user_id, points, row_number() over (order by rank) as rk from (${filt}) f) z where user_id=$5`, [...base, uid])).rows[0];
    const crown = new Map((await db.query<{ user_id: string; rank: number }>("select user_id, rank from weekly_podium where week=$1 and rank <= 3", [prevWeek(cur)])).rows.map((r) => [r.user_id, r.rank]));
    return { week, start: rg.start, end: rg.end, countdown_ms: Math.max(0, rg.end - now()), scope: q.data.scope, rows: rows.map((r) => ({ rank: Number(r.rk) + q.data.page * 0, pos: Number(r.rk), name: r.name, clan: r.tag, country: r.country, points: r.points, crown: crown.get(r.user_id) ?? null, me: r.user_id === uid })), me: mine ? { rank: Number(mine.rk), points: mine.points } : null, caps: CAP };
  });
  app.get("/v1/weekly/me", { ...pre, ...lim(60) }, async (req) => {
    await prep(); const cur = weekId(now()), rg = weekRange(cur), uid = uidOf(req);
    const s = (await db.query<any>("select points, base, task_pts, goal_pts, core, variety from weekly_scores where week=$1 and user_id=$2", [cur, uid])).rows[0];
    const t = (await db.query<any>("select target from weekly_targets where week=$1 and user_id=$2", [cur, uid])).rows[0];
    const prevRank = (await db.query<any>("select rank from weekly_podium where week=$1 and user_id=$2 and rank<=3", [prevWeek(cur), uid])).rows[0]?.rank ?? null;
    return { week: cur, start: rg.start, end: rg.end, countdown_ms: rg.end - now(), points: s?.points ?? 0, parts: s ? { base: s.base, task: s.task_pts, goal: s.goal_pts } : { base: 0, task: 0, goal: 0 }, raw_net_profit: s ? Number(s.core) : 0, daily_target: t ? Number(t.target) : null, crown: prevRank, caps: CAP };
  });
  app.get("/v1/weekly/archive", pre, async () => ({ rows: (await db.query<any>("select week, closed_at from weekly_results order by week desc limit 52")).rows.map((r) => ({ week: r.week, ...weekRange(r.week) })) }));
  app.get("/v1/weekly/podium/:week", pre, async (req, rep) => {
    const w = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).safeParse((req.params as any).week); if (!w.success) return rep.code(400).send({ error: "invalid" });
    const res = (await db.query<any>("select week, corrections from weekly_results where week=$1", [w.data])).rows[0]; if (!res) return rep.code(404).send({ error: "Bu hafta henüz kapanmadı" });
    const rows = (await db.query<any>("select rank, name, country, points, money::text, gold from weekly_podium where week=$1 order by rank", [w.data])).rows;
    return { week: w.data, ...weekRange(w.data), podium: rows.slice(0, 3), top10: rows.map((r) => ({ ...r, money: Number(r.money) })), corrections: res.corrections };
  });

  // ---- yönetim ----
  app.get("/admin/weekly/config", adm, async () => ({ default: DEFAULT_REWARDS, versions: (await db.query("select from_week, rewards from weekly_config order by from_week")).rows, current_week: weekId(now()) }));
  app.put("/admin/weekly/config", adm, async (req, rep) => {
    const b = z.object({ from_week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), rewards: z.array(z.object({ money: z.number().min(0).max(5000), gold: z.number().int().min(0).max(50) })).length(10) }).safeParse(req.body); if (!b.success) return rep.code(400).send({ error: "10 ödül, TL ≤ 5000, altın ≤ 50" });
    if (new Date(b.data.from_week + "T00:00:00Z").getUTCDay() !== 1 || b.data.from_week <= weekId(now())) return rep.code(422).send({ error: "Yalnız GELECEK bir pazartesi başlangıcı seçilebilir" });
    await db.query("insert into weekly_config(from_week, rewards) values ($1,$2) on conflict (from_week) do update set rewards=excluded.rewards", [b.data.from_week, JSON.stringify(b.data.rewards)]);
    await db.query("insert into weekly_audit(actor, action, week, detail) values ('admin','config',$1,$2)", [b.data.from_week, JSON.stringify(b.data.rewards)]); return { ok: true };
  });
  app.get("/admin/weekly/report", adm, async (req) => { const w = String((req.query as any).week ?? prevWeek(weekId(now()))); return { week: w, result: (await db.query("select * from weekly_results where week=$1", [w])).rows[0] ?? null, podium: (await db.query("select rank, user_id, name, points, money::text, gold from weekly_podium where week=$1 order by rank", [w])).rows }; });
  app.post("/admin/weekly/close", adm, async (req, rep) => { const b = z.object({ week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).safeParse(req.body); if (!b.success) return rep.code(400).send({ error: "invalid" }); return { result: await closeWeek(db, b.data.week, now()) }; });
  app.post("/admin/weekly/hold", adm, async (req, rep) => {
    const b = z.object({ user_id: z.string().uuid(), on: z.boolean(), reason: z.string().min(2).max(200).optional() }).safeParse(req.body); if (!b.success) return rep.code(400).send({ error: "invalid" });
    if (b.data.on) await db.query("insert into weekly_holds(user_id, reason) values ($1,$2) on conflict do nothing", [b.data.user_id, b.data.reason ?? "inceleme"]); else await db.query("delete from weekly_holds where user_id=$1", [b.data.user_id]);
    await db.query("insert into weekly_audit(actor, action, target, detail) values ('admin',$1,$2,$3)", [b.data.on ? "hold" : "unhold", b.data.user_id, JSON.stringify(b.data)]); return { ok: true };
  });
  app.post("/admin/weekly/adjust", adm, async (req, rep) => {
    const b = z.object({ week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), user_id: z.string().uuid(), delta: z.number().int().min(-1120).max(1120), reason: z.string().min(3).max(200) }).safeParse(req.body); if (!b.success) return rep.code(400).send({ error: "invalid" });
    const closed = (await db.query("select 1 from weekly_results where week=$1", [b.data.week])).rows.length > 0;
    if (closed) await db.query("update weekly_results set corrections = corrections || $2::jsonb where week=$1", [b.data.week, JSON.stringify([{ user_id: b.data.user_id, delta: b.data.delta, reason: b.data.reason, at: new Date(now()).toISOString(), note: "Kapanmış hafta: ödeme/podyum değişmez, düzeltme arşive kaydedildi" }])]);
    else await db.query("update weekly_scores set adj = adj + $3, points = greatest(0, least(1120, points + $3)) where week=$1 and user_id=$2", [b.data.week, b.data.user_id, b.data.delta]);
    await db.query("insert into weekly_audit(actor, action, week, target, detail) values ('admin','adjust',$1,$2,$3)", [b.data.week, b.data.user_id, JSON.stringify(b.data)]); return { ok: true, closed };
  });
  /** Oyuncu itirazı: yalnız podyumdaki (ilk 10) ve ödeme penceresi açıkken değil, kapanıştan sonra pencere içinde — itiraz açıkken o satırın ödemesi bekletilir. */
  app.post("/v1/weekly/appeal", { ...pre, ...lim(5) }, async (req, rep) => {
    const b = z.object({ week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), text: z.string().trim().min(5).max(500) }).safeParse(req.body); if (!b.success) return rep.code(400).send({ error: "5–500 karakter yaz" });
    const r = (await db.query<any>("select closed_at from weekly_results where week=$1 and status='pending'", [b.data.week])).rows[0]; if (!r || now() >= weekRange(b.data.week).end + APPEAL_MS) return rep.code(409).send({ error: "İtiraz penceresi kapalı" });
    try { await db.query("insert into weekly_appeals(week, user_id, text, created_at) values ($1,$2,$3,$4)", [b.data.week, uidOf(req), b.data.text, new Date(now()).toISOString()]); } catch { return rep.code(409).send({ error: "Bu hafta için zaten itirazın var" }); } return { ok: true };
  });
  app.get("/admin/weekly/appeals", adm, async () => ({ rows: (await db.query("select a.id, a.week, a.user_id, coalesce(u.display_name,u.username) as player, a.text, a.status, a.admin_note, a.created_at from weekly_appeals a join users u on u.id=a.user_id order by a.id desc limit 100")).rows }));
  app.post("/admin/weekly/appeals/:id", adm, async (req, rep) => {
    const b = z.object({ status: z.enum(["accepted", "rejected"]), admin_note: z.string().min(3).max(300) }).safeParse(req.body); if (!b.success) return rep.code(400).send({ error: "Karar ve gerekçe zorunlu" });
    await db.query("update weekly_appeals set status=$2, admin_note=$3 where id=$1", [Number((req.params as any).id), b.data.status, b.data.admin_note]); await db.query("insert into weekly_audit(actor, action, detail) values ('admin','appeal',$1)", [JSON.stringify({ id: (req.params as any).id, ...b.data })]); return { ok: true };
  });
  /** Bekletilen (withheld) ödülü, engel kalktıktan sonra elle öder. */
  app.post("/admin/weekly/release", adm, async (req, rep) => {
    const b = z.object({ week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), user_id: z.string().uuid() }).safeParse(req.body); if (!b.success) return rep.code(400).send({ error: "invalid" });
    const res = await db.tx(async (t) => { const r = (await t.query<any>("select * from weekly_podium where week=$1 and user_id=$2 and pay_status='withheld' for update", [b.data.week, b.data.user_id])).rows[0]; if (!r) return "none" as const; return payRow(t, b.data.week, r, now()); });
    if (res === "none") return rep.code(404).send({ error: "Bekletilen ödül yok" }); if (res === "withheld") return rep.code(409).send({ error: "Hâlâ engelli/bekletmede/açık itiraz var" });
    await db.query("insert into weekly_audit(actor, action, week, target) values ('admin','release',$1,$2)", [b.data.week, b.data.user_id]); return { ok: true };
  });
  app.get("/admin/weekly/audit", adm, async () => ({ rows: (await db.query("select * from weekly_audit order by id desc limit 200")).rows }));
}
