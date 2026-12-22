/**
 * Aşama 13: haftalık klan şehir savaşı (tamamen ekonomik). Takvim (UTC): Pazartesi = kayıt, Salı 00:00 → sonraki Pazartesi 00:00 = savaş (6 gün).
 * Puan yalnız sunucunun yazdığı baz net kâr (hedef şehir) ve doğrulanmış olaylardan (teslimat, ekipman, istihdam, görev). Para harcamak puan değildir.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import * as E from "../../mobile-app/src/engine/economy";
import type { GameState } from "../../mobile-app/src/engine/types";
import type { Db } from "./db.js";
import { creditGameState } from "./game.js";
import { notify } from "./notify.js";
import { DAY, WEEK, weekId, weekRange, weekDays, targetFor } from "./weekly.js";

export const CW = { minMembers: 5, minAgeH: 48, rosterMax: 10, A: 60, B: 40, C: 30, D: 20, dayCap: 150, projectEach: 250, thresholdPts: 150, rewards: [{ treasury: 2000, money: 200, gold: 2 }, { treasury: 1000, money: 100, gold: 1 }, { treasury: 500, money: 50, gold: 0 }], ctlPct: 0.03, donateDaily: 50_000 };
export const dayIdx = (ms: number) => Math.floor((ms - weekRange(weekId(ms)).start) / DAY);       // 0 = pazartesi (kayıt), 1..6 = savaş
const warDays = (week: string) => weekDays(week).slice(1);

export async function cwEvents(t: Db, uid: string, a: GameState, b: GameState, nowMs: number, args?: any) {
  const week = weekId(nowMs), di = dayIdx(nowMs); if (di < 1) return;
  const r = (await t.query<{ city: number }>("select r.city from cw_roster r join cw_clans c on c.week=r.week and c.clan_id=r.clan_id where r.week=$1 and r.user_id=$2 and r.left_day is null and c.status='active'", [week, uid])).rows[0]; if (!r) return;
  const day = new Date(nowMs).toISOString().slice(0, 10), ins = (ref: string, kind: string) => t.query("insert into cw_events(user_id, ref, kind, day, city) values ($1,$2,$3,$4,$5) on conflict do nothing", [uid, ref, kind, day, r.city]);
  if (args?.uid && args?.id) { const biz = b.businesses.find((x) => x.uid === args.uid); const prev = a.contracts?.find((c) => c.id === args.id)?.done ?? 0, cur = b.contracts?.find((c) => c.id === args.id)?.done ?? 0; if (biz && (biz.city ?? 0) === r.city && cur > prev) await ins(`deliv:${args.id}:${day}`, "deliv"); }
  for (const nb of b.businesses) { if ((nb.city ?? 0) !== r.city) continue; const ob = a.businesses.find((x) => x.uid === nb.uid); if (!ob) continue;
    if (E.equipOf(nb) > E.equipOf(ob)) await ins(`equip:${nb.uid}:${E.equipOf(nb)}`, "equip");
    if (nb.staff > ob.staff) await ins(`hire:${nb.uid}:${nb.staff}`, "hire"); }
}

export async function eligibleMembers(db: Db, clanId: number, city: number, nowMs: number): Promise<{ user_id: string; joined_at: string }[]> {
  const rows = (await db.query<{ user_id: string; joined_at: string; state: GameState }>("select m.user_id, m.joined_at, g.state from clan_members m join game_state g on g.user_id=m.user_id join users u on u.id=m.user_id where m.clan_id=$1 and not u.flagged and (u.banned_until is null or u.banned_until < now()) order by m.joined_at, m.user_id", [clanId])).rows;
  return rows.filter((r) => nowMs - new Date(r.joined_at).getTime() >= CW.minAgeH * 3600_000 && r.state.businesses.some((b) => (b.city ?? 0) === city && !b.paused)).map((r) => ({ user_id: r.user_id, joined_at: r.joined_at }));
}

/** Savaş başlangıcı: kadro ve hedefler SABİTLENİR; en az 2 geçerli rakip klan yoksa savaş yok (nötr), sahte rakip yok. Tek sefer. */
export async function lockWeek(db: Db, week: string, nowMs: number): Promise<boolean> {
  if (nowMs < weekRange(week).start + DAY) return false;
  const regs = (await db.query<{ clan_id: string; city: number }>("select clan_id, city from cw_reg where week=$1", [week])).rows;
  const pre: { clanId: number; city: number; el: { user_id: string }[] }[] = [];
  for (const r of regs) pre.push({ clanId: Number(r.clan_id), city: r.city, el: (await eligibleMembers(db, Number(r.clan_id), r.city, weekRange(week).start + DAY)).slice(0, CW.rosterMax) });
  const nws = new Map<string, number>(); for (const p of pre) for (const m of p.el) { const s = (await db.query<{ state: GameState }>("select state from game_state where user_id=$1", [m.user_id])).rows[0]?.state; nws.set(m.user_id, s ? E.netWorth(s) : 0); }
  return db.tx(async (t) => {
    if (!(await t.query("insert into cw_locks(week) values ($1) on conflict do nothing returning week", [week])).rows.length) return false;
    const groups = new Map<string, number[]>();
    for (const p of pre) {
      if (p.el.length < CW.minMembers) { await t.query("insert into cw_clans(week, clan_id, city, bucket, roster_size, status) values ($1,$2,$3,'-',$4,'void') on conflict do nothing", [week, p.clanId, p.city, p.el.length]); continue; }
      const bucket = p.el.length <= 7 ? "S" : "L"; await t.query("insert into cw_clans(week, clan_id, city, bucket, roster_size) values ($1,$2,$3,$4,$5)", [week, p.clanId, p.city, bucket, p.el.length]);
      for (const m of p.el) await t.query("insert into cw_roster(week, clan_id, user_id, city, target) values ($1,$2,$3,$4,$5) on conflict do nothing", [week, p.clanId, m.user_id, p.city, Math.round(targetFor(nws.get(m.user_id) ?? 0) * 0.5)]);
      const k = `${p.city}|${bucket}`; groups.set(k, [...(groups.get(k) ?? []), p.clanId]);
    }
    for (const [k, ids] of groups) { const [city, bucket] = k.split("|"); const ok = ids.length >= 2;
      await t.query("insert into cw_battles(week, city, bucket, status, reason) values ($1,$2,$3,$4,$5)", [week, Number(city), bucket, ok ? "active" : "neutral", ok ? null : "Yeterli rakip klan yok (antrenman); nötr hâkimiyet"]);
      if (!ok) await t.query("update cw_clans set status='neutral' where week=$1 and clan_id=$2", [week, ids[0]]); }
    await t.query("insert into cw_audit(actor, action, week, detail) values ('system','lock',$1,$2)", [week, JSON.stringify({ regs: regs.length })]); return true;
  });
}

/** Puan: üye/gün A(0–60) + B(0–40) + C(0–30) + D(0–20) ≤150; klan = üye toplamı ÷ kadro × 10 (kadro büyüklüğü normalize) + ortak proje (4×250). */
export interface MemberPts { user_id: string; total: number; days: { day: string; A: number; B: number; C: number; D: number }[] }
export function scoreMember(week: string, target: number, city: number, coreDC: Record<string, Record<string, number>>, ev: { kind: string; day: string }[], tasks: Record<string, number>, leftDay: string | null): MemberPts & { profit: number } {
  const days = [] as MemberPts["days"]; let total = 0, profit = 0;
  for (const day of warDays(week)) {
    if (leftDay && day >= leftDay) break;
    const p = Math.max(0, coreDC[day]?.[String(city)] ?? 0); profit += p;
    const A = Math.floor(CW.A * Math.min(1, p / Math.max(target, 1))), e = ev.filter((x) => x.day === day);
    const B = Math.min(CW.B, 20 * e.filter((x) => x.kind === "deliv").length), C = Math.min(CW.C, 15 * e.filter((x) => x.kind === "equip" || x.kind === "hire").length), D = Math.min(CW.D, 10 * (tasks[day] ?? 0));
    days.push({ day, A, B, C, D }); total += Math.min(CW.dayCap, A + B + C + D);
  }
  return { user_id: "", total, days, profit };
}
export async function refreshWar(db: Db, week: string, nowMs: number) {
  const roster = (await db.query<any>("select r.clan_id, r.user_id, r.city, r.target, r.left_day, g.state, m.clan_id as cur from cw_roster r join cw_clans c on c.week=r.week and c.clan_id=r.clan_id and c.status='active' join cw_battles b on b.week=r.week and b.city=c.city and b.bucket=c.bucket and b.status='active' join game_state g on g.user_id=r.user_id left join clan_members m on m.user_id=r.user_id where r.week=$1", [week])).rows;
  if (!roster.length) return; const today = new Date(Math.min(nowMs, weekRange(week).end)).toISOString().slice(0, 10);
  for (const r of roster) if (!r.left_day && Number(r.cur) !== Number(r.clan_id)) { r.left_day = today; await db.query("update cw_roster set left_day=$3 where week=$1 and user_id=$2", [week, r.user_id, today]); }   // ayrılanın önceki katkısı kalır, yenisi yok
  const evs = (await db.query<any>("select user_id, kind, day from cw_events where day = any($1) and ref is not null", [warDays(week)])).rows;
  const tk = (await db.query<any>("select user_id, day, count(*) c from weekly_events where kind='task' and day = any($1) group by user_id, day", [warDays(week)])).rows;
  const byClan = new Map<number, { pts: number; contrib: number; n: number; deliv: number; equip: number; hire: number; profit: number; tgt: number }>();
  for (const r of roster) {
    const my = evs.filter((e: any) => e.user_id === r.user_id), tasks: Record<string, number> = {}; for (const x of tk) if (x.user_id === r.user_id) tasks[x.day] = Number(x.c);
    const sc = scoreMember(week, Number(r.target), r.city, r.state.coreDC ?? {}, my, tasks, r.left_day), c = byClan.get(Number(r.clan_id)) ?? { pts: 0, contrib: 0, n: 0, deliv: 0, equip: 0, hire: 0, profit: 0, tgt: 0 };
    c.pts += sc.total; c.n++; if (sc.total > 0) c.contrib++; c.deliv += my.filter((e: any) => e.kind === "deliv").length; c.equip += my.filter((e: any) => e.kind === "equip").length; c.hire += my.filter((e: any) => e.kind === "hire").length; c.profit += sc.profit; c.tgt += Number(r.target) * 6; byClan.set(Number(r.clan_id), c);
  }
  const old = new Map((await db.query<any>("select clan_id, points from cw_scores where week=$1", [week])).rows.map((x) => [Number(x.clan_id), x.points]));
  for (const [clan, c] of byClan) {
    const projects = (c.deliv >= 4 * c.n ? 1 : 0) + (c.equip >= c.n ? 1 : 0) + (c.hire >= 2 * c.n ? 1 : 0) + (c.profit >= 2 * c.tgt / 6 * 1 ? 1 : 0);
    const points = Math.round(c.pts / Math.max(1, c.n) * 10) + projects * CW.projectEach, changed = old.get(clan) !== points;
    await db.query(`insert into cw_scores(week, clan_id, points, contributors, projects, reached_at) values ($1,$2,$3,$4,$5,to_timestamp($6/1000.0)) on conflict (week, clan_id) do update set points=$3, contributors=$4, projects=$5, reached_at = case when $7 then to_timestamp($6/1000.0) else cw_scores.reached_at end`, [week, clan, points, c.contrib, projects, nowMs, changed]);
  }
}
const RANK = `select s.clan_id, s.points, s.contributors, s.projects, s.reached_at, c.name, c.tag, cc.city, cc.bucket, row_number() over (partition by cc.city, cc.bucket order by s.points desc, s.contributors desc, s.projects desc, s.reached_at asc, s.clan_id asc) rank
  from cw_scores s join cw_clans cc on cc.week=s.week and cc.clan_id=s.clan_id join clans c on c.id=s.clan_id join cw_battles b on b.week=s.week and b.city=cc.city and b.bucket=cc.bucket and b.status='active' where s.week=$1`;

/** Savaş sonu: sıralama + ödül + hâkimiyet. Her (hafta, şehir, kademe) TEK sefer (cw_settled birincil anahtarı); ödemeler kimlik anahtarlı. */
export async function settleWeek(db: Db, week: string, nowMs: number): Promise<number> {
  const rg = weekRange(week); if (nowMs < rg.end) return 0;
  if (!(await db.query("select 1 from cw_locks where week=$1", [week])).rows.length) return 0;
  await refreshWar(db, week, nowMs); let done = 0;
  const battles = (await db.query<any>("select city, bucket from cw_battles where week=$1 and status='active'", [week])).rows;
  for (const bt of battles) {
    const rows = (await db.query<any>(`select * from (${RANK}) r where city=$2 and bucket=$3 order by rank`, [week, bt.city, bt.bucket])).rows;
    const ok = await db.tx(async (t) => {
      if (!(await t.query("insert into cw_settled(week, city, bucket) values ($1,$2,$3) on conflict do nothing returning week", [week, bt.city, bt.bucket])).rows.length) return false;
      for (const r of rows) {
        const rw = CW.rewards[Number(r.rank) - 1], valid = r.contributors >= 3 && r.points > 0;   // boş/AFK klana ödül yok
        await t.query("insert into cw_results(week, city, bucket, rank, clan_id, name, tag, points, contributors, projects, treasury) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)", [week, bt.city, bt.bucket, Number(r.rank), r.clan_id, r.name, r.tag, r.points, r.contributors, r.projects, rw && valid ? rw.treasury : 0]);
        if (!rw || !valid) continue;
        await t.query("update clans set treasury = treasury + $2 where id=$1", [r.clan_id, rw.treasury]);
        await t.query("insert into clan_ledger(clan_id, actor_id, currency, delta, kind, detail, client_tx_id) values ($1,null,'money',$2,'war_reward',$3,$4)", [r.clan_id, rw.treasury, JSON.stringify({ week, city: bt.city, rank: Number(r.rank) }), `cw:${week}:${bt.city}:${bt.bucket}:${r.clan_id}`]);
        const members = (await t.query<any>("select r.user_id from cw_roster r where r.week=$1 and r.clan_id=$2", [week, r.clan_id])).rows;
        for (const m of members) {
          const mine = (await t.query<any>("select state from game_state where user_id=$1", [m.user_id])).rows[0]; if (!mine) continue;
          const lf = (await t.query<any>("select target, left_day from cw_roster where week=$1 and user_id=$2", [week, m.user_id])).rows[0];
          const ev = (await t.query<any>("select kind, day from cw_events where user_id=$1 and day = any($2)", [m.user_id, warDays(week)])).rows, tk = (await t.query<any>("select day, count(*) c from weekly_events where user_id=$1 and kind='task' and day = any($2) group by day", [m.user_id, warDays(week)])).rows, tasks: Record<string, number> = {}; for (const x of tk) tasks[x.day] = Number(x.c);
          const sc = scoreMember(week, Number(lf.target), bt.city, mine.state.coreDC ?? {}, ev, tasks, lf.left_day);
          const isCurrent = !lf.left_day, eligible = sc.total >= CW.thresholdPts && isCurrent;                 // katkı eşiği; ayrılana/son dakika girene ödül yok
          if (!eligible) continue;
          await creditGameState(t, m.user_id, nowMs, "clanwar", "cw_reward", `cw:${week}:${m.user_id}`, (s) => { const n = structuredClone(s); n.money = Math.round((n.money + rw.money) * 100) / 100; n.diamonds += rw.gold; if (Number(r.rank) === 1) n.ctl = { city: bt.city, pct: CW.ctlPct, until: rg.end + WEEK }; return n; });
          await notify(t, m.user_id, { cat: "clan", kind: "war_reward", title: "Klan savaşı ödülü", body: `Klanın ${Number(r.rank)}. oldu; klan kasasına +${rw.money} TL eklendi.`, screen: "clan", dedup: `cw:${week}` }, Date.now());
        }
        if (Number(r.rank) === 1) await t.query("insert into cw_control(city, week, clan_id, name, tag, from_ms, until_ms) values ($1,$2,$3,$4,$5,$6,$7) on conflict do nothing", [bt.city, week, r.clan_id, r.name, r.tag, rg.end, rg.end + WEEK]);
      }
      await t.query("insert into cw_audit(actor, action, week, detail) values ('system','settle',$1,$2)", [week, JSON.stringify(bt)]); return true;
    });
    if (ok) done++;
  }
  return done;
}
export async function cwTick(db: Db, nowMs: number) {
  const cur = weekId(nowMs); if (dayIdx(nowMs) >= 1) await lockWeek(db, cur, nowMs);
  for (const w of (await db.query<{ week: string }>("select week from cw_locks where week < $1 order by week", [cur])).rows.map((r) => r.week)) await settleWeek(db, w, nowMs);
}

export async function clanwarRoutes(app: FastifyInstance, now: () => number, rateScale = 1) {
  const db: Db = app.db, pre = { preHandler: app.authUser }, adm = { preHandler: app.authAdmin };
  const uidOf = (req: any) => (req.user as { sub: string }).sub; const lim = (max: number) => ({ config: { rateLimit: { max: max * rateScale, timeWindow: "1 minute" } } });
  const myClan = async (uid: string) => (await db.query<{ clan_id: string; role: string }>("select clan_id, role from clan_members where user_id=$1", [uid])).rows[0];
  app.post("/v1/cw/register", { ...pre, ...lim(10) }, async (req, rep) => {
    const b = z.object({ city: z.number().int().min(1).max(81) }).safeParse(req.body); if (!b.success) return rep.code(400).send({ error: "Şehir 1–81" });
    const uid = uidOf(req), m = await myClan(uid); if (!m) return rep.code(403).send({ error: "Klan üyesi değilsin" }); if (!["leader", "deputy"].includes(m.role)) return rep.code(403).send({ error: "Yalnız lider/yardımcı kayıt yapabilir" });
    if (dayIdx(now()) !== 0) return rep.code(422).send({ error: "Kayıt yalnız Pazartesi (UTC) yapılır" });
    const el = await eligibleMembers(db, Number(m.clan_id), b.data.city, now()); if (el.length < CW.minMembers) return rep.code(422).send({ error: `Bu şehirde en az ${CW.minMembers} uygun üye gerekir (üyelik ≥48 sa, aktif şube). Şu an ${el.length}`, eligible: el.length });
    await db.query("insert into cw_reg(week, clan_id, city, registered_by) values ($1,$2,$3,$4) on conflict (week, clan_id) do update set city=$3, registered_by=$4", [weekId(now()), m.clan_id, b.data.city, uid]); return { ok: true, eligible: el.length };
  });
  app.delete("/v1/cw/register", pre, async (req, rep) => { const m = await myClan(uidOf(req)); if (!m || !["leader", "deputy"].includes(m.role)) return rep.code(403).send({ error: "Yetki yok" }); if (dayIdx(now()) !== 0) return rep.code(422).send({ error: "Kayıt kapandı" }); await db.query("delete from cw_reg where week=$1 and clan_id=$2", [weekId(now()), m.clan_id]); return { ok: true }; });
  const prep = async () => { await cwTick(db, now()); await refreshWar(db, weekId(now()), now()); };
  app.get("/v1/cw/status", { ...pre, ...lim(60) }, async (req) => {
    await prep(); const uid = uidOf(req), week = weekId(now()), rg = weekRange(week), di = dayIdx(now()), m = await myClan(uid);
    const phase = di === 0 ? "kayıt" : "savaş", nextAt = di === 0 ? rg.start + DAY : rg.end; const out: any = { week, phase, day: di, countdown_ms: nextAt - now(), rules: { minMembers: CW.minMembers, rosterMax: CW.rosterMax, dayCap: CW.dayCap, parts: { A: CW.A, B: CW.B, C: CW.C, D: CW.D }, projects: "4 × 250", rewards: CW.rewards }, clan: null, battle: null };
    if (!m) return out; const reg = (await db.query<any>("select city from cw_reg where week=$1 and clan_id=$2", [week, m.clan_id])).rows[0], cc = (await db.query<any>("select city, bucket, status, roster_size from cw_clans where week=$1 and clan_id=$2", [week, m.clan_id])).rows[0];
    out.clan = { id: Number(m.clan_id), role: m.role, registered_city: reg?.city ?? null, status: cc?.status ?? null, roster_size: cc?.roster_size ?? null };
    if (cc && cc.status === "active") {
      out.battle = { city: cc.city, bucket: cc.bucket, clans: (await db.query<any>(`select rank, name, tag, points, contributors, projects, clan_id from (${RANK}) r where city=$2 and bucket=$3 order by rank`, [week, cc.city, cc.bucket])).rows.map((r) => ({ rank: Number(r.rank), name: r.name, tag: r.tag, points: r.points, contributors: r.contributors, projects: r.projects, mine: Number(r.clan_id) === Number(m.clan_id) })) };
      const me = (await db.query<any>("select r.target, r.left_day, g.state from cw_roster r join game_state g on g.user_id=r.user_id where r.week=$1 and r.user_id=$2", [week, uid])).rows[0];
      if (me) { const ev = (await db.query<any>("select kind, day, ref from cw_events where user_id=$1 and day = any($2)", [uid, warDays(week)])).rows, tk = (await db.query<any>("select day, count(*) c from weekly_events where user_id=$1 and kind='task' and day = any($2) group by day", [uid, warDays(week)])).rows, tasks: Record<string, number> = {}; for (const x of tk) tasks[x.day] = Number(x.c);
        const sc = scoreMember(week, Number(me.target), cc.city, me.state.coreDC ?? {}, ev, tasks, me.left_day); out.me = { total: sc.total, days: sc.days, target: Number(me.target), events: ev.map((e: any) => ({ day: e.day, ref: e.ref })) }; }
    } else if (cc) out.battle = { status: cc.status };
    return out;
  });
  /** Klanın bu haftaki üye katkı dökümü (olay sayısı; puan klan toplamındadır). Yalnız kendi klanı. */
  app.get("/v1/cw/contrib", { ...pre, ...lim(30) }, async (req, rep) => {
    const m = await myClan(uidOf(req)); if (!m) return rep.code(403).send({ error: "Klan üyesi değilsin" }); const week = weekId(now()), days = Array.from({ length: 7 }, (_, i) => new Date(weekRange(week).start + i * DAY).toISOString().slice(0, 10));
    const rows = (await db.query<any>(`select coalesce(u.display_name, u.username, 'Oyuncu-' || substr(u.id::text,1,5)) as name, e.kind, count(*) n from cw_events e join users u on u.id=e.user_id join clan_members cm on cm.user_id=e.user_id and cm.clan_id=$1 where e.day = any($2) group by 1,2 order by 1`, [m.clan_id, days])).rows;
    const by = new Map<string, Record<string, number>>(); for (const r of rows) { const o = by.get(r.name) ?? {}; o[r.kind] = Number(r.n); by.set(r.name, o); }
    return { week, members: [...by.entries()].map(([name, kinds]) => ({ name, kinds, total: Object.values(kinds).reduce((a, b) => a + b, 0) })).sort((a, b) => b.total - a.total) };
  });
  app.get("/v1/cw/map", { ...pre, ...lim(60) }, async () => { await cwTick(db, now());
    const week = weekId(now()); return { week, control: (await db.query<any>("select city, name, tag, until_ms from cw_control where until_ms > $1 order by city", [now()])).rows.map((r) => ({ city: r.city, name: r.name, tag: r.tag, until: Number(r.until_ms) })),
      battles: (await db.query<any>("select b.city, b.bucket, b.status, (select count(*) from cw_clans c where c.week=b.week and c.city=b.city and c.bucket=b.bucket and c.status in ('active')) clans from cw_battles b where b.week=$1", [week])).rows, registered: (await db.query<any>("select r.city, c.tag from cw_reg r join clans c on c.id=r.clan_id where r.week=$1", [week])).rows }; });
  app.get("/v1/cw/history", { ...pre, ...lim(30) }, async () => ({ rows: (await db.query<any>("select week, city, bucket, rank, name, tag, points, contributors, projects, treasury from cw_results order by week desc, city, bucket, rank limit 200")).rows }));
  app.post("/v1/clans/mine/donate", { ...pre, ...lim(10) }, async (req, rep) => {
    const b = z.object({ amount: z.number().int().min(100).max(CW.donateDaily), key: z.string().min(8).max(64).regex(/^[\w-]+$/) }).safeParse(req.body); if (!b.success) return rep.code(400).send({ error: `Bağış 100–${CW.donateDaily} TL` });
    const uid = uidOf(req), m = await myClan(uid); if (!m) return rep.code(403).send({ error: "Klan üyesi değilsin" });
    const day = new Date(now()).toISOString().slice(0, 10), sum = Number((await db.query<any>("select coalesce(sum(delta),0) s from clan_ledger where actor_id=$1 and kind='donation' and created_at >= $2", [uid, day + "T00:00:00Z"])).rows[0].s);
    if (sum + b.data.amount > CW.donateDaily) return rep.code(422).send({ error: `Günlük bağış sınırı ${CW.donateDaily} TL` });
    const wk = Number((await db.query<any>("select coalesce(sum(delta),0) s from clan_ledger where actor_id=$1 and kind='donation' and created_at >= $2", [uid, new Date(now() - 7 * 86400_000).toISOString()])).rows[0].s), wcap = Number((await db.query<any>("select donate_weekly from clan_cfg where id=1")).rows[0].donate_weekly);
    if (wk + b.data.amount > wcap) return rep.code(422).send({ error: `Haftalık bağış sınırı ${wcap} TL` });
    try { await db.tx(async (t) => {
      if ((await t.query("select 1 from clan_ledger where client_tx_id=$1", [`don:${uid}:${b.data.key}`])).rows.length) return;
      const ok = await creditGameState(t, uid, now(), "clan", "donate", `don:${uid}:${b.data.key}`, (s) => { const locked = Math.min(s.money, (s.pf ?? 0) + (s.gesc ?? 0)), debtLate = (s.bank?.loans ?? []).some((l: any) => (l.overdue ?? 0) > 0); if (debtLate) throw new Error("Gecikmiş borcun varken bağış yapılamaz"); if (s.money - locked < b.data.amount + 1000) throw new Error("Kilitli fonlar/teminat sonrası yeterli serbest nakit yok"); const n = structuredClone(s); n.money -= b.data.amount; return n; }); if (!ok) throw new Error("Oyun durumu yok");
      await t.query("update clans set treasury = treasury + $2 where id=$1", [m.clan_id, b.data.amount]); await t.query("insert into clan_ledger(clan_id, actor_id, currency, delta, kind, client_tx_id, created_at) values ($1,$2,'money',$3,'donation',$4,$5)", [m.clan_id, uid, b.data.amount, `don:${uid}:${b.data.key}`, new Date(now()).toISOString()]); await t.query("update clan_ledger set detail=$2 where client_tx_id=$1", [`don:${uid}:${b.data.key}`, JSON.stringify({ src: "personal" })]); }); } catch (e: any) { return rep.code(422).send({ error: e.message }); }
    return { ok: true };
  });
  app.get("/admin/cw/battles", adm, async (req) => { const w = String((req.query as any).week ?? weekId(now())); return { week: w, battles: (await db.query("select * from cw_battles where week=$1", [w])).rows, clans: (await db.query(`select cc.clan_id, c.name, cc.city, cc.bucket, cc.status, cc.roster_size, s.points from cw_clans cc join clans c on c.id=cc.clan_id left join cw_scores s on s.week=cc.week and s.clan_id=cc.clan_id where cc.week=$1`, [w])).rows, results: (await db.query("select * from cw_results where week=$1 order by city, bucket, rank", [w])).rows }; });
  app.post("/admin/cw/cancel", adm, async (req, rep) => { const b = z.object({ week: z.string(), city: z.number().int(), bucket: z.string(), reason: z.string().min(3).max(200) }).safeParse(req.body); if (!b.success) return rep.code(400).send({ error: "invalid" });
    if ((await db.query("select 1 from cw_settled where week=$1 and city=$2 and bucket=$3", [b.data.week, b.data.city, b.data.bucket])).rows.length) return rep.code(409).send({ error: "Sonuçlanmış savaş değiştirilemez (salt okunur)" });
    await db.query("update cw_battles set status='cancelled', reason=$4 where week=$1 and city=$2 and bucket=$3", [b.data.week, b.data.city, b.data.bucket, b.data.reason]); await db.query("insert into cw_audit(actor, action, week, detail) values ('admin','cancel',$1,$2)", [b.data.week, JSON.stringify(b.data)]); return { ok: true }; });
  app.get("/admin/cw/audit", adm, async () => ({ rows: (await db.query("select * from cw_audit order by id desc limit 200")).rows }));
}
