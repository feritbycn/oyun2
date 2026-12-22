import { randomUUID } from "node:crypto";
import { gameRoutes, creditGameState } from "./game.js";
import { franchiseRoutes } from "./franchise.js";
import { marketRoutes } from "./market.js";
import { weeklyRoutes } from "./weekly.js";
import { clanwarRoutes } from "./clanwar.js";
import { adsRoutes, type AdsOptions } from "./ads.js";
import { sponsorRoutes } from "./sponsors.js";
import { bizsaleRoutes } from "./bizsale.js";
import { leaseRoutes } from "./leasing.js";
import { guaranteeRoutes } from "./guarantee.js";
import { pcontractRoutes } from "./pcontract.js";
import { companyRoutes } from "./company.js";
import { treasuryRoutes } from "./treasury.js";
import { opsRoutes, can, checkPw, totpOk, type Role } from "./ops.js";
import { notifyRoutes } from "./notify.js";
import { billingRoutes, type BillingOptions } from "./billing.js";
import { clanEconRoutes } from "./clanecon.js";
import { profileRoutes } from "./profile.js";
import { communityRoutes, type TranslateProvider } from "./community.js";
import * as E from "../../mobile-app/src/engine/economy";
import { applyEconCfg } from "../../mobile-app/src/engine/xp";
import Fastify, { type FastifyInstance, type FastifyRequest, type FastifyReply } from "fastify";
import jwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import cors from "@fastify/cors";
import fstatic from "@fastify/static";
import path from "node:path";
import fs from "node:fs";
import { z } from "zod";
import { type Db } from "./db.js";
import { DEFAULT_BALANCE } from "./config.js";
import { chatPlugin } from "./chat.js";
import { socialPlugin, periods } from "./social.js";

declare module "fastify" {
  interface FastifyInstance { db: Db; authUser: (req: FastifyRequest, rep: FastifyReply) => Promise<void>; authAdmin: (req: FastifyRequest, rep: FastifyReply) => Promise<void>; }
}

export interface AppOptions { db: Db; jwtSecret: string; adminPassword: string; adminDir?: string; logger?: boolean; rateScale?: number;
  guestRateMax?: number; now?: () => Date; translate?: TranslateProvider | null; ads?: AdsOptions; billing?: BillingOptions }

export async function buildApp(opts: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger: opts.logger ?? false, genReqId: (req) => String(req.headers["x-request-id"] ?? "").replace(/[^\w-]/g, "").slice(0, 64) || randomUUID() });
  app.addHook("onSend", async (req, rep) => { rep.header("x-request-id", req.id); });
  const db = opts.db;
  app.decorate("db", db);
  // Uygulama (APK / web önizleme) farklı kökenden çağırır. Kimlik doğrulama çerezle değil Bearer jetonuyla yapıldığından açık köken güvenlidir.
  await app.register(cors, { origin: true, methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"], allowedHeaders: ["Authorization", "Content-Type"], maxAge: 86400 });
  await app.register(rateLimit, { max: 120, timeWindow: "1 minute" });
  await app.register(jwt, { secret: opts.jwtSecret });

  const seenDays = new Set<string>();
  app.decorate("authUser", async (req: FastifyRequest, rep: FastifyReply) => {
    try {
      await req.jwtVerify();
      const u = req.user as { sub?: string; role?: string };
      if (u.role !== "player" || !u.sub) throw new Error("rol");
      const r = await db.query<{ banned_until: string | null }>("select banned_until from users where id=$1", [u.sub]);
      if (!r.rows[0]) throw new Error("kullanıcı yok");
      if (r.rows[0].banned_until && new Date(r.rows[0].banned_until) > new Date()) return rep.code(403).send({ error: "banned" });
      const dk = u.sub + "|" + new Date(nowFn().getTime()).toISOString().slice(0, 10); if (!seenDays.has(dk)) { seenDays.add(dk); if (seenDays.size > 50000) seenDays.clear(); await db.query("insert into user_days(user_id, day) values ($1,$2) on conflict do nothing", [u.sub, dk.split("|")[1]]); }
    } catch {
      return rep.code(401).send({ error: "unauthorized" });
    }
  });
  app.decorate("authAdmin", async (req: FastifyRequest, rep: FastifyReply) => {
    try {
      await req.jwtVerify();
      if ((req.user as { role?: string }).role !== "admin") throw new Error("rol");
    } catch {
      return rep.code(401).send({ error: "unauthorized" });
    }
    const u = req.user as { arole?: string; name?: string }, role = (u.arole ?? "super") as Role;
    if (u.name && !(await db.query("select 1 from admin_users where username=$1 and active", [u.name])).rows.length) return rep.code(401).send({ error: "unauthorized" });      // devre dışı bırakılan yönetici anında düşer
    if (!can(role, req.method, req.url.split("?")[0])) return rep.code(403).send({ error: "forbidden", role });
  });

  app.get("/v1/version", async () => ({ api: 1, server: "0.3.0", min_client: 1 }));
  app.get("/health", async () => ({ ok: true }));

  // ---------- oyuncu kimlik ----------
  app.post("/v1/auth/guest", { config: { rateLimit: { max: opts.guestRateMax ?? 20, timeWindow: "1 minute" } } }, async (req, rep) => {
    const body = z.object({ device_id: z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/) }).safeParse(req.body);
    if (!body.success) return rep.code(400).send({ error: "invalid" });
    const r = await db.query<{ id: string }>(
      `insert into users(device_id) values ($1)
       on conflict (device_id) do update set last_seen = now() returning id`, [body.data.device_id]);
    const id = r.rows[0].id;
    await db.query("insert into player_economy(user_id) values ($1) on conflict do nothing", [id]);
    return { token: app.jwt.sign({ sub: id, role: "player" }, { expiresIn: "7d" }) };
  });

  // ---------- denge ----------
  async function loadBalance(): Promise<Record<string, unknown>> {
    const r = await db.query<{ data: Record<string, unknown> }>("select data from balance_config where id=1");
    return r.rows[0]?.data ?? DEFAULT_BALANCE;
  }
  app.get("/v1/balance", { preHandler: app.authUser }, async () => {
    const b = await loadBalance();
    // istemciye yalnızca oyun değerleri gider, doğrulama eşikleri gitmez
    const { max_income_per_second: _a, income_grace: _b, max_daily_growth: _c, max_first_sync: _d, ...pub } = b as any;
    return pub;
  });

  // ---------- ilerleme + işlem defteri ----------
  const ledgerEntry = z.object({
    id: z.string().min(3).max(80),
    t: z.number().int().optional(),
    d: z.number().int().min(-1e12).max(1e12),
    r: z.string().max(60),
    b: z.number().int().optional(),
  });
  const progressBody = z.object({
    net_worth: z.number().int().min(0).max(1e15),
    money: z.number().int().min(0).max(1e15),
    stats: z.record(z.string(), z.any()).default({}),
    ledger: z.array(ledgerEntry).max(200).default([]),
  });

  app.put("/v1/progress", { preHandler: app.authUser, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req, rep) => {
    const p = progressBody.safeParse(req.body);
    if (!p.success) return rep.code(400).send({ error: "invalid" });
    const uid = (req.user as { sub: string }).sub;
    // Sunucu otoriteli hesap: istemcinin bildirdiği servet YOK SAYILIR; sıralama sunucudaki durumdan hesaplanır.
    const gs = (await db.query<{ state: any }>("select state from game_state where user_id=$1", [uid])).rows[0];
    if (gs) {
      const w = Math.max(0, Math.floor(E.netWorth(gs.state))), m = Math.max(0, Math.floor(gs.state.money));
      await db.query("insert into player_economy(user_id, money, reported_net_worth, validated_net_worth, rev) values ($1,$2,$3,$3,1) on conflict (user_id) do update set money=$2, reported_net_worth=$3, validated_net_worth=$3, rev=player_economy.rev+1, last_sync=now()", [uid, m, w]);
      const pr = periods(); for (const per of [pr.d, pr.m]) await db.query("insert into score_snapshots(user_id, period, start_worth) values ($1,$2,$3) on conflict do nothing", [uid, per, w]);
      return { net_worth: w, money: m, flagged: false, server_authoritative: true };
    }
    const bal = (await loadBalance()) as typeof DEFAULT_BALANCE;
    const result = await db.tx(async (q) => {
      const cur = (await q.query<{ validated_net_worth: string; last_sync: string; rev: string }>(
        "select validated_net_worth, last_sync, rev from player_economy where user_id=$1 for update", [uid])).rows[0];
      let inserted = 0, gained = 0;
      for (const e of p.data.ledger) {
        const r = await q.query(
          `insert into money_ledger(user_id, client_tx_id, delta, reason, balance_after, client_time)
           values ($1,$2,$3,$4,$5, case when $6::bigint is null then null else to_timestamp($6) end)
           on conflict (user_id, client_tx_id) do nothing returning id`,
          [uid, e.id, e.d, e.r, e.b ?? null, e.t ?? null]);
        if (r.rows.length) { inserted++; if (e.d > 0) gained += e.d; }
      }
      const elapsed = Math.max(1, (Date.now() - new Date(cur.last_sync).getTime()) / 1000);
      const prev = Number(cur.validated_net_worth);
      // Yeni oyunda gelir servetle orantılıdır: gün başına en fazla %max_daily_growth büyüme (1 gerçek dk = 1 oyun günü) + sabit pay.
      // İlk senkron: cihazda önceden oynanmış ilerleme olabilir; tabana kadar kabul, üstü şüpheli.
      const firstSync = Number(cur.rev) === 0;
      const allowedGain = firstSync ? ((bal as any).max_first_sync ?? 2_000_000) : Math.max(prev, 5000) * ((bal as any).max_daily_growth ?? 0.3) * (elapsed / 60) + ((bal as any).income_grace ?? 20000);
      const claimedGain = Math.max(0, p.data.net_worth - prev);
      let flagged = false;
      let validated = p.data.net_worth;
      // Yeni (tekrar olmayan) defter kayıtlarının toplamı ve net servet artışı izin verilen hızı aşıyor mu?
      if (gained > allowedGain || claimedGain > allowedGain) {
        flagged = true;
        validated = prev + Math.floor(allowedGain);
        await q.query("update users set flagged=true, flag_reason=$2 where id=$1", [uid, `gelir hızı aşıldı: ${Math.max(gained, claimedGain)} > ${Math.floor(allowedGain)}`]);
      }
      // Dönem başı servet (günlük/aylık sıralama için). İlk senkronda başlangıç = o günkü servet (kazanç 0).
      const pr = periods();
      for (const per of [pr.d, pr.m]) await q.query("insert into score_snapshots(user_id, period, start_worth) values ($1,$2,$3) on conflict do nothing", [uid, per, firstSync ? validated : prev]);
      await q.query(
        `update player_economy set money=$2, reported_net_worth=$3, validated_net_worth=$4, stats=$5,
           last_sync=now(), rev=rev+1 where user_id=$1`,
        [uid, p.data.money, p.data.net_worth, validated, JSON.stringify(p.data.stats)]);
      await q.query("update users set last_seen=now() where id=$1", [uid]);
      return { inserted, flagged, validated_net_worth: validated };
    });
    return { ok: true, ...result };
  });

  app.get("/v1/progress", { preHandler: app.authUser }, async (req) => {
    const uid = (req.user as { sub: string }).sub;
    const r = await db.query("select money, validated_net_worth, stats, rev from player_economy where user_id=$1", [uid]);
    return r.rows[0] ?? {};
  });

  // ---------- genel sıralama (yalnızca sunucunun doğruladığı servet) ----------
  app.get("/v1/leaderboard/global", { preHandler: app.authUser }, async (req) => {
    const uid = (req.user as { sub: string }).sub;
    const top = await db.query(
      `select u.id, coalesce(u.username, 'Oyuncu-' || substr(u.id::text,1,6)) as name, e.validated_net_worth as net_worth
       from player_economy e join users u on u.id=e.user_id
       where u.flagged = false and u.is_test = false and (u.banned_until is null or u.banned_until < now())
       order by e.validated_net_worth desc, u.created_at asc limit 100`);
    const me = await db.query<{ rank: string; net_worth: string }>(
      `select (select count(*) from player_economy e2 join users u2 on u2.id=e2.user_id
               where u2.flagged=false and u2.is_test=false and e2.validated_net_worth > e.validated_net_worth) + 1 as rank,
              e.validated_net_worth as net_worth
       from player_economy e where e.user_id=$1`, [uid]);
    return { top: top.rows, me: me.rows[0] ? { rank: Number(me.rows[0].rank), net_worth: Number(me.rows[0].net_worth) } : null };
  });

  // ---------- yönetim ----------
  app.post("/admin/login", { config: { rateLimit: { max: 5 * (opts.rateScale ?? 1), timeWindow: "1 minute" } } }, async (req, rep) => {
    const b = z.object({ username: z.string().max(40).optional(), password: z.string().min(1), otp: z.string().max(10).optional() }).safeParse(req.body);
    if (!b.success) return rep.code(401).send({ error: "unauthorized" });
    if (b.data.username) {           // rol tabanlı yönetici hesabı
      const a = (await db.query<{ username: string; role: string; pass_hash: string; active: boolean; totp_secret: string | null; totp_enabled: boolean }>("select username, role, pass_hash, active, totp_secret, totp_enabled from admin_users where username=$1", [b.data.username])).rows[0];
      if (!a || !a.active || !checkPw(b.data.password, a.pass_hash)) return rep.code(401).send({ error: "unauthorized" });
      if (a.totp_enabled && !(a.totp_secret && b.data.otp && totpOk(a.totp_secret, b.data.otp, nowFn().getTime()))) return rep.code(401).send({ error: "otp_required" });
      await db.query("insert into admin_audit(actor, action) values ($1,'login')", [`${a.username}:${a.role}`]);
      return { token: app.jwt.sign({ role: "admin", arole: a.role, name: a.username }, { expiresIn: "8h" }), role: a.role };
    }
    if (b.data.password !== opts.adminPassword) return rep.code(401).send({ error: "unauthorized" });      // önyükleme (bootstrap) parolası = super admin
    await db.query("insert into admin_audit(actor, action) values ('bootstrap:super','login')");
    return { token: app.jwt.sign({ role: "admin", arole: "super" }, { expiresIn: "8h" }), role: "super" };
  });
  // Tüm yazan yönetim istekleri denetim kaydına düşer (kim, hangi rol, hangi yol, sonuç).
  app.addHook("onResponse", async (req, rep) => {
    const p = req.url.split("?")[0]; if (!p.startsWith("/admin/") || req.method === "GET" || p === "/admin/login") return;
    const u = (req.user ?? {}) as { arole?: string; name?: string };
    await db.query("insert into admin_audit(actor, action, target, detail) values ($1,$2,$3,$4)", [`${u.name ?? "bootstrap"}:${u.arole ?? "super"}`, `${req.method} ${p.replace(/\/\d+(?=\/|$)|\/[0-9a-f-]{36}/g, "/:id")}`.slice(0, 120), p.slice(0, 120), JSON.stringify({ status: rep.statusCode })]).catch(() => {});
  });
  app.get("/admin/players", { preHandler: app.authAdmin }, async () => {
    const r = await db.query(
      `select u.id, u.username, u.created_at, u.last_seen, u.flagged, u.flag_reason, u.banned_until, u.is_test, u.econ_reset_pending,
              e.money, e.validated_net_worth, e.reported_net_worth
       from users u left join player_economy e on e.user_id=u.id order by e.validated_net_worth desc nulls last limit 200`);
    return r.rows;
  });
  app.get("/admin/suspicious", { preHandler: app.authAdmin }, async () => (await db.query(
    "select id, username, flag_reason, last_seen from users where flagged=true order by last_seen desc limit 200")).rows);
  app.get("/admin/ledger/:id", { preHandler: app.authAdmin }, async (req) => {
    const id = z.string().uuid().parse((req.params as any).id);
    return (await db.query("select client_tx_id, delta, reason, balance_after, created_at from money_ledger where user_id=$1 order by id desc limit 200", [id])).rows;
  });
  app.post("/admin/players/:id/ban", { preHandler: app.authAdmin }, async (req, rep) => {
    const id = z.string().uuid().safeParse((req.params as any).id);
    const b = z.object({ hours: z.number().int().min(0).max(24 * 3650) }).safeParse(req.body);
    if (!id.success || !b.success) return rep.code(400).send({ error: "invalid" });
    await db.query("update users set banned_until = case when $2 = 0 then null else now() + ($2 || ' hours')::interval end where id=$1", [id.data, b.data.hours]);
    await db.query("insert into admin_audit(actor, action, target, detail) values ('admin','ban',$1,$2)", [id.data, JSON.stringify(b.data)]);
    return { ok: true };
  });
  app.post("/admin/players/:id/unflag", { preHandler: app.authAdmin }, async (req, rep) => {
    const id = z.string().uuid().safeParse((req.params as any).id);
    if (!id.success) return rep.code(400).send({ error: "invalid" });
    await db.query("update users set flagged=false, flag_reason=null where id=$1", [id.data]);
    await db.query("insert into admin_audit(actor, action, target) values ('admin','unflag',$1)", [id.data]);
    return { ok: true };
  });
  // ---------- günlük giriş ödülü (gün/saat sunucudan) ----------
  const nowFn = opts.now ?? (() => new Date());
  await gameRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1);
  await franchiseRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1);
  await marketRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1);
  await adsRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1, opts.ads);
  await sponsorRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1);
  await bizsaleRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1);
  await leaseRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1);
  await guaranteeRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1);
  await pcontractRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1);
  await companyRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1);
  await treasuryRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1);
  await opsRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1);
  await clanwarRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1);
  await weeklyRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1);
  await notifyRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1);
  await billingRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1, opts.billing);
  await clanEconRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1);
  await profileRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1);
  await communityRoutes(app, () => nowFn().getTime(), opts.rateScale ?? 1, opts.translate);
  const dayKey = (d: Date) => d.toISOString().slice(0, 10);      // Aşama 15: sunucu UTC günü (istemci yerel saatte gösterir)
  const DAILY = [{ gold: 2, cashDays: 2 }, { gold: 3, cashDays: 3 }, { gold: 3, cashDays: 4 }, { gold: 5, cashDays: 5 }, { gold: 5, cashDays: 7 }, { gold: 8, cashDays: 10 }, { gold: 15, cashDays: 20 }];
  const dailyInfo = async (uid: string) => {
    const now = nowFn(), today = dayKey(now), yest = dayKey(new Date(now.getTime() - 86_400_000));
    const r = (await db.query("select last_day, streak from daily_login where user_id=$1", [uid])).rows[0] as { last_day: string; streak: number } | undefined;
    const claimed = r?.last_day === today;
    const cur = !r ? 0 : claimed || r.last_day === yest ? r.streak : 0;       // zincir sürüyor mu
    const nextStreak = claimed ? cur : cur + 1;
    const next = new Date(new Date(today + "T00:00:00Z").getTime() + 86_400_000);
    return { today, claimed, streak: cur, day_index: (nextStreak - 1) % 7, rewards: DAILY, server_time: now.toISOString(), seconds_to_next: Math.max(0, Math.round((next.getTime() - now.getTime()) / 1000)) };
  };
  app.get("/v1/daily", { preHandler: app.authUser }, async (req) => dailyInfo((req.user as { sub: string }).sub));
  app.post("/v1/daily/claim", { preHandler: app.authUser }, async (req, rep) => {
    const uid = (req.user as { sub: string }).sub, now = nowFn(), today = dayKey(now), yest = dayKey(new Date(now.getTime() - 86_400_000));
    const prev = (await db.query("select last_day, streak from daily_login where user_id=$1", [uid])).rows[0] as { last_day: string; streak: number } | undefined;
    // Adil geri dönüş: tek gün kaçırılırsa seri bozulmaz (14 günde bir kez, ücretsiz; para/reklam gerekmez); daha uzun aradan sonra seri 1'e döner.
    const dayBefore = dayKey(new Date(now.getTime() - 2 * 86_400_000)), g = (await db.query<{ grace_at: string | null }>("select grace_at from daily_login where user_id=$1", [uid])).rows[0]?.grace_at;
    const graceOk = !g || (now.getTime() - Date.parse(g + "T00:00:00Z")) >= 14 * 86_400_000, useGrace = !!prev && prev.last_day === dayBefore && graceOk;
    const streak = prev && (prev.last_day === yest || useGrace) ? prev.streak + 1 : 1;
    const r = await db.query(
      "insert into daily_login(user_id, last_day, streak) values ($1,$2,$3) on conflict (user_id) do update set last_day=$2, streak=$3, total=daily_login.total+1, updated_at=now(), grace_at=case when $4 then $2 else daily_login.grace_at end where daily_login.last_day <> $2 returning streak",
      [uid, today, streak, useGrace]);
    if (r.rows.length === 0) return rep.code(409).send({ error: "already_claimed" });
    const reward = DAILY[(streak - 1) % 7];
    await db.tx((t) => creditGameState(t, uid, now.getTime(), "cmd", "daily", `daily-${today}`, (s) => E.applyDaily(s, reward)));
    return { ...reward, streak, day_index: (streak - 1) % 7, server_applied: true, grace_used: useGrace };
  });
  app.get("/v1/config/bank", async () => ((await db.query("select config from bank_config where id=1")).rows[0] as any)?.config ?? {});
  app.get("/admin/bank", { preHandler: app.authAdmin }, async () => ((await db.query("select config from bank_config where id=1")).rows[0] as any)?.config ?? {});
  app.put("/admin/bank", { preHandler: app.authAdmin }, async (req, rep) => {
    const b = z.object({}).passthrough().safeParse(req.body);
    if (!b.success || JSON.stringify(b.data).length > 20000) return rep.code(400).send({ error: "invalid" });
    await db.query("insert into bank_config(id, config) values (1, $1) on conflict (id) do update set config=$1, updated_at=now()", [JSON.stringify(b.data)]);
    await db.query("insert into admin_audit(actor, action, detail) values ('admin','bank_config',$1)", [JSON.stringify(b.data).slice(0, 2000)]);
    return { ok: true };
  });
  // ---------- Ekonomi Denge Merkezi ----------
  // Sınırlar: istemci ayrıca kendi içinde kıstırır. Sürüm artınca eski ayarlar geriye dönük borç/kredi şartlarını DEĞİŞTİRMEZ (krediler imzalandığı andaki şartları istemcide saklar).
  const ECON_LIMITS: Record<string, [number, number]> = { eventScale: [0, 1], revMult: [0.5, 2], bonusCap: [1.5, 5], xpRate: [0.25, 3], opexMult: [0.5, 2], wageMult: [0.5, 2], upgradeMult: [0.5, 2], loanLimitMult: [0.2, 3], offlineCapHours: [1, 12], dailyXpBase: [20, 1000], dailyXpPerLevel: [0, 100] };
  const econSchema = z.object({
    eventScale: z.number().optional(), eventOff: z.array(z.string().max(20)).max(20).optional(),
    revMult: z.number().optional(), bonusCap: z.number().optional(), xpRate: z.number().optional(), opexMult: z.number().optional(), wageMult: z.number().optional(),
    upgradeMult: z.number().optional(), loanLimitMult: z.number().optional(), offlineCapHours: z.number().optional(), dailyXpBase: z.number().optional(), dailyXpPerLevel: z.number().optional(),
    sectorMult: z.record(z.string().max(30), z.number().min(0.3).max(3)).optional(), unlock: z.record(z.string().max(30), z.number().int().min(1).max(200)).optional(),
  }).strict();
  const loadEcon = async () => ((await db.query("select config, version, updated_at from econ_config where id=1")).rows[0] as any) ?? { config: {}, version: 0, updated_at: null };
  /** Admin ekonomi ayarı SUNUCU hesabına da uygulanır (daha önce yalnız istemci uyguluyordu → otoriter hesapla istemci ayrışırdı). Çok örnekli kurulumda 10 sn içinde yayılır. */
  let econAt = -1e12; const syncEcon = async (force = false) => { if (!force && nowFn().getTime() - econAt < 10_000) return; econAt = nowFn().getTime(); const r = await loadEcon(); applyEconCfg(r.config ?? {}); };
  app.addHook("onRequest", async (req) => { if (req.url.startsWith("/v1/game") || req.url.startsWith("/v1/weekly") || req.url.startsWith("/v1/cw")) await syncEcon(); });
  await syncEcon(true);
  app.get("/v1/config/economy", async () => { const r = await loadEcon(); return { ...r.config, _v: r.version }; });
  app.get("/admin/economy", { preHandler: app.authAdmin }, async () => loadEcon());
  /** Yüksek riskli ayar değişikliği: gerekçe zorunlu (x-reason ≥5 karakter), önce/sonra denetim kaydına yazılır. %25 net marj tavanı yapılandırılabilir DEĞİLDİR (motor sabiti). */
  const reasonOf = (req: any) => { const r = String(req.headers["x-reason"] ?? "").trim(); return r.length >= 5 ? r.slice(0, 200) : null; };
  app.put("/admin/economy", { preHandler: app.authAdmin }, async (req, rep) => {
    const why = reasonOf(req); if (!why) return rep.code(400).send({ error: "reason_required", detail: "Gerekçe zorunlu (en az 5 karakter)" });
    const b = econSchema.safeParse(req.body);
    if (!b.success) return rep.code(400).send({ error: "invalid", detail: b.error.issues.slice(0, 3).map((i) => i.path.join(".") + ": " + i.message) });
    for (const [k, [lo, hi]] of Object.entries(ECON_LIMITS)) { const v = (b.data as any)[k]; if (v !== undefined && (v < lo || v > hi)) return rep.code(400).send({ error: "out_of_range", detail: `${k} ${lo}–${hi} arasında olmalı` }); }
    const cur = await loadEcon();
    await db.query("insert into econ_config(id, config, version) values (1, $1, 1) on conflict (id) do update set config=$1, version=econ_config.version+1, updated_at=now()", [JSON.stringify(b.data)]);
    await db.query("insert into admin_audit(actor, action, detail) values ('admin','economy_config',$1)", [JSON.stringify({ old: cur.config, new: b.data, reason: why }).slice(0, 4000)]);
    await syncEcon(true); return { ok: true, version: cur.version + 1 };
  });
  app.post("/admin/economy/defaults", { preHandler: app.authAdmin }, async (req, rep) => {
    const why = reasonOf(req); if (!why) return rep.code(400).send({ error: "reason_required", detail: "Gerekçe zorunlu (en az 5 karakter)" });
    await db.query("insert into econ_config(id, config, version) values (1, '{}', 1) on conflict (id) do update set config='{}', version=econ_config.version+1, updated_at=now()");
    await db.query("insert into admin_audit(actor, action, detail) values ('admin','economy_defaults',$1)", [JSON.stringify({ reason: why })]);
    await syncEcon(true); return { ok: true };
  });
  // Test hesabı: sıralamadan çıkar. Ekonomi sıfırlama: bir sonraki oyun açılışında istemci ekonomiyi yeni oyuna çevirir (isim/avatar korunur).
  app.put("/admin/users/:id/test", { preHandler: app.authAdmin }, async (req, rep) => {
    const id = z.string().uuid().safeParse((req.params as any).id), b = z.object({ value: z.boolean() }).safeParse(req.body);
    if (!id.success || !b.success) return rep.code(400).send({ error: "invalid" });
    await db.query("update users set is_test=$2 where id=$1", [id.data, b.data.value]);
    await db.query("insert into admin_audit(actor, action, detail) values ('admin','user_test',$1)", [JSON.stringify({ id: id.data, value: b.data.value })]);
    return { ok: true };
  });
  app.post("/admin/users/:id/economy-reset", { preHandler: app.authAdmin }, async (req, rep) => {
    const id = z.string().uuid().safeParse((req.params as any).id); if (!id.success) return rep.code(400).send({ error: "invalid" });
    const u = await db.query<{ is_test: boolean }>("select is_test from users where id=$1", [id.data]);
    if (!u.rows[0]) return rep.code(404).send({ error: "not_found" });
    if (!u.rows[0].is_test) return rep.code(409).send({ error: "not_test_account", detail: "Ekonomi sıfırlama yalnızca test hesaplarına uygulanır (önce 'test hesabı' olarak işaretle)." });
    await db.query("update users set econ_reset_pending=true where id=$1", [id.data]);
    await db.query("insert into admin_audit(actor, action, detail) values ('admin','economy_reset',$1)", [JSON.stringify({ id: id.data })]);
    return { ok: true };
  });
  app.get("/v1/me/econ-reset", { preHandler: app.authUser }, async (req) => ({ pending: !!((await db.query<{ econ_reset_pending: boolean }>("select econ_reset_pending from users where id=$1", [(req.user as { sub: string }).sub])).rows[0]?.econ_reset_pending) }));
  app.post("/v1/me/econ-reset/ack", { preHandler: app.authUser }, async (req) => { await db.query("update users set econ_reset_pending=false where id=$1", [(req.user as { sub: string }).sub]); return { ok: true }; });
  app.get("/admin/balance", { preHandler: app.authAdmin }, async () => loadBalance());
  app.put("/admin/balance", { preHandler: app.authAdmin }, async (req, rep) => {
    const b = z.object({
      log_price: z.number().min(1).max(1e6), tree_respawn_seconds: z.number().min(1).max(3600),
      cash_bundle_value: z.number().int().min(1), start_capacity: z.number().int().min(1).max(100),
      player_speed: z.number().min(1).max(20), collect_radius: z.number().min(0.5).max(20),
      customer: z.object({ interval: z.number().min(0.2), max_buy: z.number().int().min(1), stock_limit: z.number().int().min(1) }),
      max_income_per_second: z.number().min(1), income_grace: z.number().min(0),
      max_daily_growth: z.number().min(0.01).max(10).optional(), max_first_sync: z.number().min(0).max(1e13).optional(),
    }).safeParse(req.body);
    if (!b.success) return rep.code(400).send({ error: "invalid", issues: b.error.issues });
    const prev = await loadBalance();
    await db.query(
      `insert into balance_config(id, data, updated_by) values (1,$1,'admin')
       on conflict (id) do update set data=$1, updated_at=now(), updated_by='admin'`, [JSON.stringify(b.data)]);
    await db.query("insert into admin_audit(actor, action, detail) values ('admin','balance',$1)", [JSON.stringify({ before: prev, after: b.data })]);
    return { ok: true };
  });
  app.get("/admin/audit", { preHandler: app.authAdmin }, async () => (await db.query("select * from admin_audit order by id desc limit 200")).rows);
  app.get("/admin/stats", { preHandler: app.authAdmin }, async () => {
    const r = await db.query(
      `select (select count(*) from users) as total_players,
              (select count(*) from users where last_seen > now() - interval '1 day') as dau,
              (select count(*) from users where last_seen > now() - interval '30 days') as mau,
              (select count(*) from users where created_at > now() - interval '1 day') as new_today,
              (select count(*) from users where flagged) as flagged`);
    return r.rows[0];
  });

  await app.register(socialPlugin);
  await app.register(chatPlugin);

  // yönetim paneli statik dosyaları
  const adminDir = opts.adminDir ?? path.resolve(process.cwd(), "../admin");
  if (fs.existsSync(adminDir)) await app.register(fstatic, { root: adminDir, prefix: "/panel/" });

  return app;
}
