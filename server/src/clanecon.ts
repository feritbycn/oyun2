/**
 * Aşama 15/20: klan ortak ekonomisi (sunucu otoriter).
 * Klan, kendi oyun durumuna sahip bir SİSTEM hesabıyla işler (aynı motor: kiralık işletme, personel, üretim, ev/araç). Kasa = o durumun nakdi; üyenin kişisel bakiyesinden tamamen ayrıdır.
 * Klan hesabından kişisel hesaba para çıkaran hiçbir yol yoktur (başkan dahil). Bağış → klan "gelen kutusu" (clans.treasury) → ilk erişimde işletme kasasına süpürülür.
 * Yetkili rolleri: lider/yardımcı/yetkili. Eşik üstü harcama ve mülk alım/satımı, iki yetkili onayı ister; teklif süreli; yürütme tek transaction, tek kez.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import * as E from "../../mobile-app/src/engine/economy";
import * as L from "../../mobile-app/src/engine/lease";
import * as CF from "../../mobile-app/src/engine/clanfin";
import * as ES from "../../mobile-app/src/engine/estate";
import { xpForLevel, playerLevel } from "../../mobile-app/src/engine/xp";
import type { GameState } from "../../mobile-app/src/engine/types";
import type { Db } from "./db.js";
import { COMMANDS, advanceTo, ledger } from "./game.js";
import { HttpErr } from "./market.js";
import { signLease } from "./leasing.js";
import { notify } from "./notify.js";

let viewSeq = 0;
export const AUTH = new Set(["leader", "deputy", "officer"]);
export const CLAN_LEVEL = 25;
const KEY = z.string().min(8).max(64).regex(/^[\w-]+$/);
const iso = (ms: number) => new Date(ms).toISOString();
type Cfg = { approval_threshold: number; approvals_needed: number; expiry_hours: number; donate_weekly: number; gold_weekly: number };
export const cfgOf = async (d: Db): Promise<Cfg> => { const r = (await d.query<any>("select * from clan_cfg where id=1")).rows[0]; return { approval_threshold: Number(r.approval_threshold), approvals_needed: Number(r.approvals_needed), expiry_hours: Number(r.expiry_hours), donate_weekly: Number(r.donate_weekly), gold_weekly: Number(r.gold_weekly) }; };

/** Klan sistem hesabını (yoksa) oluşturur. Sıralamalardan hariç (is_test). */
export async function ensureSys(t: Db, clanId: string, nowMs: number): Promise<string> {
  const c = (await t.query<any>("select id, name, sys_user from clans where id=$1 for update", [clanId])).rows[0]; if (!c) throw new HttpErr(404, "Klan yok"); if (c.sys_user) return c.sys_user as string;
  const u = (await t.query<any>("insert into users(device_id, is_test) values ($1, true) returning id", [`clan-sys-${clanId}`])).rows[0].id as string;
  const s = E.newGame(`Klan ${c.name}`, nowMs); s.money = 0; s.xp = xpForLevel(CLAN_LEVEL); s.lastReal = nowMs;
  await t.query("insert into game_state(user_id, state, version, imported) values ($1,$2,1,true)", [u, JSON.stringify(s)]); await t.query("update clans set sys_user=$2 where id=$1", [clanId, u]); return u;
}
/** Klan durumunu kilitler, gelen kutusunu (bağış/savaş ödülü) işletme kasasına süpürür, motoru ilerletir; fn yeni durumu döndürür ya da null (yalnız kaydet). */
export async function withClan<T>(t: Db, clanId: string, nowMs: number, tag: { cmd: string; idem: string }, fn: (s: GameState, sys: string) => { s: GameState; out: T }): Promise<T> {
  const sys = await ensureSys(t, clanId, nowMs); const row = (await t.query<{ state: GameState; version: string }>("select state, version from game_state where user_id=$1 for update", [sys])).rows[0]; const inbox = Number((await t.query<any>("select treasury from clans where id=$1 for update", [clanId])).rows[0].treasury);
  const base = advanceTo(structuredClone(row.state), nowMs); if (inbox > 0) { base.money = Math.round((base.money + inbox) * 100) / 100; await t.query("update clans set treasury=0 where id=$1", [clanId]); }
  const before = structuredClone(base), r = fn(base, sys), n = r.s; n.money = Math.round(n.money * 100) / 100; if (!(n.money > -1e-6) || !Number.isFinite(n.money) || n.money > 9e15) throw new HttpErr(422, "Klan kasası yetersiz");
  const v = Number(row.version) + 1; await t.query("update game_state set state=$2, version=$3, updated_at=now() where user_id=$1", [sys, JSON.stringify(n), v]); await ledger(t, sys, "clan", tag.cmd, tag.idem, before, n, v, { clan: clanId }); return r.out;
}
const roleOf = async (t: Db, uid: string) => (await t.query<{ clan_id: string; role: string }>("select clan_id, role from clan_members where user_id=$1", [uid])).rows[0];

/** Tek bir işlemi klan durumunda yürütür (komut veya kira imzası). Harcama tutarını döndürür. */
async function runOp(t: Db, clanId: string, op: string, args: any, nowMs: number, idem: string): Promise<{ msg?: string; spent: number }> {
  if (op === "__lease") {
    await withClan(t, clanId, nowMs, { cmd: "clan_pre_lease", idem: `${idem}:pre` }, (s) => ({ s, out: 0 })); const sys = await ensureSys(t, clanId, nowMs); const m0 = Number((await t.query<any>("select state->>'money' m from game_state where user_id=$1", [sys])).rows[0].m);
    const r = await signLease(t, sys, { ...args, key: idem.replace(/[^\w-]/g, "-").slice(0, 60).padEnd(8, "x") }, nowMs); const m1 = Number((await t.query<any>("select state->>'money' m from game_state where user_id=$1", [sys])).rows[0].m); return { msg: "Klan kira sözleşmesi imzalandı", spent: m0 - m1 + 0 * r.total };
  }
  const def = COMMANDS[op]; if (!def || !CF.CLAN_CMDS.has(op)) throw new HttpErr(400, "Bu komut klan için kapalı"); const a = def[0].safeParse(args ?? {}); if (!a.success) throw new HttpErr(400, "Geçersiz argüman");
  return withClan(t, clanId, nowMs, { cmd: `clan_${op}`, idem }, (s) => { const r = (def[1] as any)(s, a.data, nowMs); if (!r.ok) throw new HttpErr(422, r.error); return { s: r.s, out: { msg: r.msg as string | undefined, spent: Math.max(0, s.money - r.s.money) } }; });
}
/** Harcama tahmini (kuru çalıştırma): komut klon üzerinde yürütülür, nakit farkı döner. */
async function estimate(t: Db, clanId: string, op: string, args: any, nowMs: number, accept?: number): Promise<number> {
  if (op === "__lease") return (accept ?? 0) / 100;
  const def = COMMANDS[op]; if (!def || !CF.CLAN_CMDS.has(op)) throw new HttpErr(400, "Bu komut klan için kapalı"); const a = def[0].safeParse(args ?? {}); if (!a.success) throw new HttpErr(400, "Geçersiz argüman");
  const sys = await ensureSys(t, clanId, nowMs); const row = (await t.query<{ state: GameState }>("select state from game_state where user_id=$1", [sys])).rows[0]; const inbox = Number((await t.query<any>("select treasury from clans where id=$1", [clanId])).rows[0].treasury);
  const base = advanceTo(structuredClone(row.state), nowMs); base.money += inbox; const r = (def[1] as any)(structuredClone(base), a.data, nowMs); if (!r.ok) throw new HttpErr(422, r.error); return Math.max(0, base.money - r.s.money);
}

export async function clanEconRoutes(app: FastifyInstance, now: () => number, rateScale = 1) {
  const db: Db = app.db, pre = { preHandler: app.authUser }, uidOf = (r: any) => (r.user as { sub: string }).sub; const lim = (max: number) => ({ config: { rateLimit: { max: max * rateScale, timeWindow: "1 minute" } } });
  const guard = (fn: (req: any, rep: any) => Promise<any>) => async (req: any, rep: any) => { try { return await fn(req, rep); } catch (e) { if (e instanceof HttpErr) return rep.code(e.code).send({ error: e.message }); throw e; } };

  async function settle(t: Db, clanId: string) { await t.query("update clan_proposals set status='expired' where clan_id=$1 and status='pending' and ends_at <= $2", [clanId, iso(now())]); }
  /** İkinci (ve sonraki) yetkili onayında teklif yürütülür; revalidasyon: durum değiştiyse 'failed' (para harcanmaz). */
  async function tryExecute(t: Db, p: any, cfg: Cfg) {
    const yes = Number((await t.query<any>("select count(*) n from clan_proposal_votes v join clan_members m on m.user_id=v.user_id and m.clan_id=$2 where v.proposal_id=$1 and v.approve and m.role in ('leader','deputy','officer')", [p.id, p.clan_id])).rows[0].n);
    const no = Number((await t.query<any>("select count(*) n from clan_proposal_votes v join clan_members m on m.user_id=v.user_id and m.clan_id=$2 where v.proposal_id=$1 and not v.approve and m.role in ('leader','deputy','officer')", [p.id, p.clan_id])).rows[0].n);
    if (no >= 2 || (no >= 1 && (await t.query<any>("select 1 from clan_members where user_id in (select user_id from clan_proposal_votes where proposal_id=$1 and not approve) and role='leader'", [p.id])).rows.length)) { await t.query("update clan_proposals set status='rejected' where id=$1", [p.id]); return "rejected"; }
    if (yes < cfg.approvals_needed) return "pending";
    try { const r = await runOp(t, String(p.clan_id), p.cmd, p.args, now(), `clan-prop-${p.id}`); await t.query("update clan_proposals set status='executed', executed_at=$2, result=$3 where id=$1", [p.id, iso(now()), r.msg ?? "ok"]); return "executed"; }
    catch (e: any) { if (!(e instanceof HttpErr)) throw e; await t.query("update clan_proposals set status='failed', result=$2 where id=$1", [p.id, e.message]); return "failed"; }
  }
  const view = async (t: Db, clanId: string, full: boolean) => {
    const c = (await t.query<any>("select id, name, tag from clans where id=$1", [clanId])).rows[0]; if (!c) throw new HttpErr(404, "Klan yok");
    const terr = Number((await t.query<any>("select count(*) n from cw_control where until_ms > $1 and tag=$2", [now(), c.tag])).rows[0].n);
    const champ = Number((await t.query<any>("select count(distinct week) n from cw_results where rank=1 and clan_id=$1 and week >= $2", [clanId, "0000"])).rows[0].n);
    const out = await withClan(t, clanId, now(), { cmd: "clan_view", idem: `clan-view-${clanId}-${now()}-${++viewSeq}` }, (s) => ({ s, out: { rep: CF.report(s), st: s } }));
    const pr = CF.prestige(out.st, terr, champ), e = ES.est(out.st);
    if (!full) { const grp = (xs: { name: string; img: string }[]) => { const m = new Map<string, { name: string; img: string; n: number }>(); for (const x of xs) { const k = m.get(x.name) ?? { ...x, n: 0 }; k.n++; m.set(x.name, k); } return [...m.values()]; };
      const fc = e.cars.find((x) => x.id === e.favCar), fh = e.homes.find((x) => x.id === e.favHome);
      return { name: c.name, tag: c.tag, prestige: pr.total, counts: { businesses: out.st.businesses.length, homes: e.homes.length, cars: e.cars.length }, territories: terr, assets: { cars: grp(e.cars.map((x) => ({ name: ES.FAM_MAP[x.fam].models[x.tier - 1], img: ES.carImg(x.fam, x.tier) }))), homes: grp(e.homes.map((h) => ({ name: ES.HOME_MAP[h.model].name, img: ES.HOME_MAP[h.model].img }))) },
        showcase: { car: fc ? { name: ES.FAM_MAP[fc.fam].models[fc.tier - 1], img: ES.carImg(fc.fam, fc.tier) } : null, home: fh ? { name: ES.HOME_MAP[fh.model].name, img: ES.HOME_MAP[fh.model].img } : null } }; }
    const gb = ES.garageBreakdown(e), gn = ES.nextGarage(e), gu = ES.garageUpkeep(e), g = ES.garOf(e), day = out.st.day;
    const carRow = (x: ES.Car) => { const k = ES.carCosts(x, day); return { id: x.id, fam: x.fam, tier: x.tier, name: ES.FAM_MAP[x.fam].models[x.tier - 1], img: ES.carImg(x.fam, x.tier), cond: Math.round(x.cond), value: ES.carValue(x, day), monthly: k.m, yearly: k.y, fav: e.favCar === x.id }; };
    const homeRow = (h: ES.Home) => { const k = ES.homeCosts(h, day); return { id: h.id, model: h.model, name: ES.HOME_MAP[h.model].name, lvl: h.lvl, city: h.city, img: ES.HOME_MAP[h.model].img, upkeep: ES.homeUpkeep(h), monthly: k.m, yearly: k.y, fav: e.favHome === h.id }; };
    return { name: c.name, tag: c.tag, balance: out.rep.balance, report: out.rep, prestige: pr, territories: terr, homes: e.homes.map(homeRow), cars: e.cars.map(carRow),
      garage: { lvl: g.lvl, name: ES.GARAGES[g.lvl - 1].name, packs: g.packs, used: e.cars.length, cap: gb.total, breakdown: gb, upkeep: gu, building: g.up ? Math.max(0, g.up.until - day) : 0, next: { name: gn.name, kind: gn.kind, add: gn.add, price: gn.price, days: gn.days, building: gn.building } },
      costs: { monthly: Math.round(ES.monthlyCost(out.st)), yearly: Math.round(ES.yearlyCost(out.st)) }, fin: [...(e.log ?? [])].reverse().slice(0, 40), owed: e.owed ?? [], investments: Object.entries(out.st.port ?? {}).filter(([, p]: any) => p.n > 0).length,
      arrears: e.arrears, monthlyAssetCost: Math.round(ES.monthlyCost(out.st)), level: playerLevel(out.st.xp) };
  };

  app.get("/v1/clans/mine/econ", { ...pre, ...lim(40) }, guard(async (req) => db.tx(async (t) => {
    const m = await roleOf(t, uidOf(req)); if (!m) throw new HttpErr(403, "Klan üyesi değilsin"); await settle(t, m.clan_id); const cfg = await cfgOf(t);
    const props = (await t.query<any>("select p.id, p.cmd, p.est_cost::text, p.note, p.status, p.ends_at, p.executed_at, p.proposer, coalesce(pu.display_name, pu.username, 'Oyuncu') proposer_name, p.result, (select count(*) from clan_proposal_votes v where v.proposal_id=p.id and v.approve) yes, (select approve from clan_proposal_votes v where v.proposal_id=p.id and v.user_id=$2) mine, (select coalesce(json_agg(coalesce(u.display_name, u.username, 'Oyuncu') order by v.at), '[]'::json) from clan_proposal_votes v join users u on u.id=v.user_id where v.proposal_id=p.id and v.approve) approvers, (select coalesce(json_agg(coalesce(u.display_name, u.username, 'Oyuncu')), '[]'::json) from clan_proposal_votes v join users u on u.id=v.user_id where v.proposal_id=p.id and not v.approve) rejecters from clan_proposals p left join users pu on pu.id=p.proposer where p.clan_id=$1 order by p.id desc limit 40", [m.clan_id, uidOf(req)])).rows.map((r) => ({ ...r, est_cost: Number(r.est_cost), yes: Number(r.yes) }));
    return { role: m.role, canAct: AUTH.has(m.role), cfg, ...(await view(t, m.clan_id, true)), proposals: props };
  })));
  app.get("/v1/clans/:id/econ", { ...pre, ...lim(40) }, guard(async (req) => db.tx(async (t) => { const id = String((req.params as any).id); if (!/^\d+$/.test(id)) throw new HttpErr(400, "invalid"); const m = await roleOf(t, uidOf(req)); const full = !!m && String(m.clan_id) === id; if (!(await t.query("select 1 from clans where id=$1", [id])).rows.length) throw new HttpErr(404, "Klan yok"); return view(t, id, full); })));

  app.get("/v1/clans/mine/econ/quote", { ...pre, ...lim(60) }, guard(async (req) => db.tx(async (t) => {
    const m = await roleOf(t, uidOf(req)); if (!m) throw new HttpErr(403, "Klan üyesi değilsin"); const q = z.object({ sector: z.string().max(30), city: z.coerce.number().int(), tier: z.coerce.number().int().min(1).max(8), zone: z.string().max(12) }).safeParse(req.query); if (!q.success) throw new HttpErr(400, "Geçersiz sorgu");
    return L.quoteLease(q.data.sector, q.data.city, q.data.tier, q.data.zone, CLAN_LEVEL);
  })));

  /** Komut/kira önerisi: yetkili gönderir; eşik altı ve onay gerektirmeyen komutlar hemen yürür, diğerleri iki yetkili onayına gider. */
  const submit = async (req: any, op: string, args: any, key: string, note: string, accept?: number) => db.tx(async (t) => {
    const m = await roleOf(t, uidOf(req)); if (!m) throw new HttpErr(403, "Klan üyesi değilsin"); if (!AUTH.has(m.role)) throw new HttpErr(403, "Yalnız lider/yardımcı/yetkili klan adına işlem yapabilir");
    if ((op === "setFavCar" || op === "setFavHome") && m.role !== "leader") throw new HttpErr(403, "Vitrin seçimini yalnız klan lideri yapar");
    const cid = m.clan_id, cfg = await cfgOf(t); await settle(t, cid);
    const dup = (await t.query<any>("select id, status from clan_proposals where clan_id=$1 and key=$2", [cid, key])).rows[0]; if (dup) return { duplicate: true, id: Number(dup.id), status: dup.status };
    const est = await estimate(t, cid, op, args, now(), accept), need = est > cfg.approval_threshold || CF.ALWAYS_APPROVE.has(op) || op === "__lease";
    if (!need) { const r = await runOp(t, cid, op, args, now(), `clan-${cid}-${key}`); await t.query("insert into clan_proposals(clan_id, proposer, cmd, args, est_cost, note, status, key, ends_at, executed_at, result) values ($1,$2,$3,$4,$5,$6,'executed',$7,$8,$8,$9)", [cid, uidOf(req), op, JSON.stringify(args ?? {}), est, note, key, iso(now()), r.msg ?? "ok"]); return { executed: true, msg: r.msg ?? null, spent: r.spent }; }
    const ins = (await t.query<any>("insert into clan_proposals(clan_id, proposer, cmd, args, est_cost, note, key, ends_at) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id", [cid, uidOf(req), op, JSON.stringify(args ?? {}), est, note, key, iso(now() + cfg.expiry_hours * 3600_000)])).rows[0];
    for (const a of (await t.query<any>("select user_id from clan_members where clan_id=$1 and role in ('leader','deputy','officer') and user_id <> $2", [cid, uidOf(req)])).rows) await notify(t, a.user_id, { cat: "clan", kind: "approval", title: "Klan onayı bekliyor", body: `${note} · ≈${Math.round(est)} TL harcama için onayın gerekiyor.`, screen: "clanecon", id: ins.id, dedup: `prop:${ins.id}` }, now());
    await t.query("insert into clan_proposal_votes(proposal_id, user_id, approve) values ($1,$2,true)", [ins.id, uidOf(req)]);            // öneren, öneriyle birlikte ilk onayı verir
    const p = (await t.query<any>("select * from clan_proposals where id=$1 for update", [ins.id])).rows[0]; const st = await tryExecute(t, p, cfg);
    return { pending: st === "pending", id: Number(ins.id), status: st, need: cfg.approvals_needed, est_cost: est, expires_h: cfg.expiry_hours };
  });
  app.post("/v1/clans/mine/econ/cmd", { ...pre, ...lim(30) }, guard(async (req) => { const b = z.object({ key: KEY, type: z.string().max(30), args: z.unknown().optional(), note: z.string().max(120).optional() }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "invalid"); return submit(req, b.data.type, b.data.args ?? {}, b.data.key, b.data.note ?? b.data.type); }));
  app.post("/v1/clans/mine/econ/lease", { ...pre, ...lim(10) }, guard(async (req) => { const b = z.object({ key: KEY, sector: z.string().max(30), city: z.number().int(), tier: z.number().int().min(1).max(8), zone: z.string().max(12), name: z.string().trim().max(40).optional(), accept_total: z.number().int().positive() }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "invalid");
    const { key, ...args } = b.data; return submit(req, "__lease", args, key, `Kira: ${args.sector}`, args.accept_total); }));
  app.post("/v1/clans/mine/econ/proposals/:id/vote", { ...pre, ...lim(30) }, guard(async (req) => { const b = z.object({ approve: z.boolean() }).safeParse(req.body); const id = Number((req.params as any).id); if (!b.success || !Number.isInteger(id)) throw new HttpErr(400, "invalid");
    return db.tx(async (t) => {
      const m = await roleOf(t, uidOf(req)); if (!m) throw new HttpErr(403, "Klan üyesi değilsin"); if (!AUTH.has(m.role)) throw new HttpErr(403, "Yalnız yetkililer oy verebilir"); const cfg = await cfgOf(t); await settle(t, m.clan_id);
      const p = (await t.query<any>("select * from clan_proposals where id=$1 and clan_id=$2 for update", [id, m.clan_id])).rows[0]; if (!p) throw new HttpErr(404, "Öneri yok"); if (p.status !== "pending") throw new HttpErr(409, "Öneri artık açık değil");
      if ((await t.query("select 1 from clan_proposal_votes where proposal_id=$1 and user_id=$2", [id, uidOf(req)])).rows.length) throw new HttpErr(409, "Zaten oy verdin");
      await t.query("insert into clan_proposal_votes(proposal_id, user_id, approve) values ($1,$2,$3)", [id, uidOf(req), b.data.approve]); return { status: await tryExecute(t, p, cfg) };
    }); }));
}
