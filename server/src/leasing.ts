/** 20 aşama / Aşama 3: kira sözleşmeleri (sunucu otoriter). İmza atomik; fatura/dönem benzersiz; gecikmede faaliyet askıya alınır, varlık/borç silinmez. */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import * as E from "../../mobile-app/src/engine/economy";
import * as L from "../../mobile-app/src/engine/lease";
import { TIME_V2, dayMs } from "../../mobile-app/src/engine/calendar";
import { toMinor, toTL } from "../../mobile-app/src/engine/money";
import { playerLevel } from "../../mobile-app/src/engine/xp";
import { SECTOR_MAP } from "../../mobile-app/src/engine/data";
import type { GameState, Business } from "../../mobile-app/src/engine/types";
import type { Db } from "./db.js";
import { withStates, HttpErr } from "./market.js";
import { advanceTo } from "./game.js";
import { notify } from "./notify.js";
import { postTxnIn } from "./fin.js";

const DAY = dayMs(TIME_V2);
type Cfg = { infl_bp: number; raise_min_bp: number; raise_max_bp: number; growth_share_bp: number; grace_days: number; notice_days: number; max_open: number };
const cfgOf = async (t: Db): Promise<Cfg> => (await t.query<Cfg>("select * from lease_cfg where id=1")).rows[0];
const lcfg = (c: Cfg): L.LeaseCfg => ({ inflBp: c.infl_bp, raiseMinBp: c.raise_min_bp, raiseMaxBp: c.raise_max_bp, growthShareBp: c.growth_share_bp, graceDays: c.grace_days, noticeDays: c.notice_days, maxOpenInvoices: c.max_open });
const P = (uid: string, kind: any) => ({ owner_type: "player" as const, owner_id: uid, kind });
const dr = (a: any, amount: number) => ({ ...a, side: "debit" as const, amount }), cr = (a: any, amount: number) => ({ ...a, side: "credit" as const, amount });
const rentFor = (rents: number[], month: number) => rents[Math.min(rents.length - 1, Math.floor(month / 12))];

/** Yıllık zam: yıl y için (y≥1) karar yoksa şimdi ver. Reel büyüme: son 12 ay cirosu / önceki 12 ay (y≥2), enflasyondan arındırılmış; ilk yıl yalnız enflasyon. */
async function ensureYear(t: Db, ls: any, year: number, cfg: Cfg, nowMs: number): Promise<number[]> {
  const rents: number[] = ls.rents; const snap = new Map<number, number>((await t.query<any>("select month, earned_minor from lease_rev where lease_id=$1", [ls.id])).rows.map((r) => [r.month, Number(r.earned_minor)]));
  while (rents.length <= year) {
    const y = rents.length, from = rents[y - 1]; let g: number | null = null;
    if (y >= 2 && snap.has(12 * y) && snap.has(12 * (y - 1)) && snap.has(12 * (y - 2))) g = L.realGrowth(snap.get(12 * y)! - snap.get(12 * (y - 1))!, snap.get(12 * (y - 1))! - snap.get(12 * (y - 2))!, cfg.infl_bp);
    const r = L.raisePct(cfg.infl_bp, g, lcfg(cfg)), to = L.applyRaise(from, r.bp); rents.push(to);
    ls.notice = { year: y, bp: r.bp, why: r.why, from, to, at: nowMs }; ls.rents = rents; await notify(t, ls.user_id, { cat: "rent", kind: "raise", title: "Kira zammı bildirimi", body: `Kira ${toTL(from)} TL → ${toTL(to)} TL (%${(r.bp / 100).toFixed(1)}); yıl dönümünde geçerli olur.`, screen: "rent", id: ls.id, dedup: `raise:${ls.id}:${y}` }, nowMs);
  }
  return rents;
}
/** Zamanlanmış tahsilat: fatura üretimi (aylık, benzersiz), otomatik ödeme (yeterli nakit varsa), gecikmede askıya alma, ödenince yeniden başlatma. */
export async function sweepLeases(db: Db, nowMs: number) {
  const ids = (await db.query<any>("select id from leases where status <> 'closed'")).rows.map((r) => r.id);
  for (const id of ids) await db.tx((t) => sweepOne(t, id, nowMs));
}
async function sweepOne(t: Db, id: number, nowMs: number) {
  const ls = (await t.query<any>("select * from leases where id=$1 for update", [id])).rows[0]; if (!ls || ls.status === "closed") return;
  const cfg = await cfgOf(t), days = Math.max(0, (nowMs - Number(ls.start_ms)) / DAY), due = Math.floor(days / TIME_V2.daysPerMonth), uid = ls.user_id as string;
  // 1) fatura üret (en çok max_open açık: daha fazlası birikmez, kontrolsüz borç yok)
  let open = Number((await t.query<any>("select count(*) n from lease_invoices where lease_id=$1 and status='open'", [id])).rows[0].n);
  const have = new Set((await t.query<any>("select month from lease_invoices where lease_id=$1", [id])).rows.map((r) => r.month));
  const earned = Math.round((((await t.query<any>("select state from game_state where user_id=$1", [uid])).rows[0]?.state as GameState)?.businesses.find((b) => b.uid === ls.biz_uid)?.totalEarned ?? 0) * 100);
  let dirty = false;
  for (let m = 1; m <= due; m++) {
    if (have.has(m)) continue; if (open >= cfg.max_open) break;
    const rents = await ensureYear(t, ls, Math.floor(m / 12), cfg, nowMs); dirty = true;
    await t.query("insert into lease_invoices(lease_id, month, amount_minor, due_ms) values ($1,$2,$3,$4)", [id, m, rentFor(rents, m), Number(ls.start_ms) + m * TIME_V2.daysPerMonth * DAY]); open++;
    if (m % 12 === 0 || m <= 12) await t.query("insert into lease_rev(lease_id, month, earned_minor) values ($1,$2,$3) on conflict do nothing", [id, m, earned]);
  }
  // 2) zam bildirimi: bir sonraki yıl dönümüne ≤ notice_days kala önceden görünür
  const nextYear = Math.floor(days / 360) + 1; if (ls.rents.length <= nextYear && days >= nextYear * 360 - cfg.notice_days) { await ensureYear(t, ls, nextYear, cfg, nowMs); dirty = true; }
  if (dirty) await t.query("update leases set rents=$2, notice=$3 where id=$1", [id, JSON.stringify(ls.rents), ls.notice ? JSON.stringify(ls.notice) : null]);
  // 2b) güncel kira, motorun marj hesabına (gider tahakkuku) yansısın
  { const cur = toTL(rentFor(ls.rents, due)); const stt = (await t.query<any>("select state from game_state where user_id=$1", [uid])).rows[0]?.state as GameState | undefined; const bb = stt?.businesses.find((b) => b.uid === ls.biz_uid);
    if (bb?.lease && bb.lease.rent !== cur) await withStates(t, [uid], nowMs, { cmd: "lease_rent_sync", idem: `lease-sync-${id}-${due}-${nowMs}` }, (st) => { const b = st[uid].businesses.find((x) => x.uid === ls.biz_uid); if (b?.lease) b.lease.rent = cur; }); }
  // 3) otomatik tahsilat (en eski önce); nakit yetmezse açık kalır
  const inv = (await t.query<any>("select * from lease_invoices where lease_id=$1 and status='open' order by month", [id])).rows;
  for (const i of inv) {
    const amt = Number(i.amount_minor) - Number(i.discount_minor ?? 0); let paid = false;
    const cur = (await t.query<any>("select state from game_state where user_id=$1", [uid])).rows[0]?.state as GameState; if (!cur) break;
    if (advanceTo(structuredClone(cur), nowMs).money * 100 + 1e-6 < amt) { await notify(t, uid, { cat: "rent", kind: "due", title: "Kira ödenemedi", body: `${toTL(amt)} TL kira faturası açık; nakit yetersiz. Gecikme yeni işlemleri kısıtlayabilir.`, screen: "rent", id: id, dedup: `due:${id}:${i.month}` }, nowMs); break; }       // ödeyemiyor: gürültülü defter satırı yazma, fatura açık kalır
    await withStates(t, [uid], nowMs, { cmd: "lease_rent", idem: `lease-rent-${id}-${i.month}-${nowMs}` }, (st) => {
      const s = st[uid]; if (s.money * 100 + 1e-6 < amt) return; s.money = Math.round(s.money * 100 - amt) / 100; paid = true;
    });
    if (!paid) break;
    await t.query("update lease_invoices set status='paid', paid_ms=$2 where id=$1", [i.id, nowMs]);
    await postTxnIn(t, { idem: `lease-rent-${id}-${i.month}`, category: "kira", source_id: `lease:${id}`, game_period: `v2:month:${i.month}`, occurred_at: new Date(nowMs), lines: [dr(P(uid, "expense"), amt), cr(P(uid, "cash"), amt)] });
  }
  // 4) gecikme: en eski açık fatura vade + grace aşıldıysa faaliyet askıda (varlık ve borç silinmez); ödenince yeniden başlar
  const oldest = (await t.query<any>("select min(due_ms) d from lease_invoices where lease_id=$1 and status='open'", [id])).rows[0].d;
  const late = oldest !== null && nowMs > Number(oldest) + cfg.grace_days * DAY;
  if (late && ls.status === "active") { await toggle(t, ls, nowMs, true); await t.query("update leases set status='suspended' where id=$1", [id]); }
  else if (!late && ls.status === "suspended") { await toggle(t, ls, nowMs, false); await t.query("update leases set status='active' where id=$1", [id]); }
}
async function toggle(t: Db, ls: any, nowMs: number, pause: boolean) {
  await withStates(t, [ls.user_id], nowMs, { cmd: pause ? "lease_suspend" : "lease_resume", idem: `lease-${pause ? "s" : "r"}-${ls.id}-${nowMs}` }, (st) => {
    const b = st[ls.user_id].businesses.find((x) => x.uid === ls.biz_uid); if (!b) return;
    if (pause) { if (!b.paused) { b.paused = true; ls.paused_by_lease = true; } } else if (ls.paused_by_lease) b.paused = false;
  });
  await t.query("update leases set paused_by_lease=$2 where id=$1", [ls.id, pause ? true : false]);
}

/** Kira imzası (kişi veya klan sistem hesabı için ortak): atomik; teklif değişirse 409. */
export async function signLease(t: Db, uid: string, d: { key: string; sector: string; city: number; tier: number; zone: string; name?: string; accept_total: number }, nowMs: number): Promise<any> {
      let out: any;
      await withStates(t, [uid], nowMs, { cmd: "lease_sign", idem: `lease-sign-${d.key}` }, async (st) => {
        const s = st[uid], q = L.quoteLease(d.sector, d.city, d.tier, d.zone, playerLevel(s.xp)); if (!q.ok) throw new HttpErr(422, q.reasons.join("; "));
        const tmp: GameState = structuredClone(s); tmp.money = 1e9; const r = E.buyBusiness(tmp, d.sector, d.city, d.name); if (!r.ok) throw new HttpErr(422, (r as any).msg ?? "Kurulamaz");
        const entry = Math.round(1e9 - r.s.money - E.setupCost(d.sector, d.city)), total = q.total + entry;
        if (total * 100 !== d.accept_total) throw new HttpErr(409, "Teklif değişti, yeniden onayla");
        if (s.money < total) throw new HttpErr(422, "Yetersiz nakit");
        const nb = r.s.businesses[r.s.businesses.length - 1] as Business; nb.invested = q.fit + entry; nb.lease = { id: "", tier: d.tier, zone: d.zone, rent: q.rent };
        const rentM = toMinor(q.rent), depM = toMinor(q.deposit);
        const ins = await t.query<any>("insert into leases(user_id, biz_uid, sector, city, tier, zone, deposit_minor, rents, start_ms) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id", [uid, nb.uid, d.sector, d.city, d.tier, d.zone, depM, JSON.stringify([rentM]), nowMs]);
        nb.lease.id = String(ins.rows[0].id); const m0 = s.money; Object.assign(s, r.s); s.money = Math.round((m0 - total) * 100) / 100;
        await t.query("insert into lease_invoices(lease_id, month, amount_minor, due_ms, status, paid_ms) values ($1,0,$2,$3,'paid',$3)", [ins.rows[0].id, rentM, nowMs]);
        const lid = ins.rows[0].id, fit = toMinor(q.fit + entry), lic = toMinor(q.licence);
        await postTxnIn(t, { idem: `lease-sign-${lid}`, category: "kira_imza", source_id: `lease:${lid}`, game_period: "v2:month:0", occurred_at: new Date(nowMs), lines: [dr(P(uid, "deposit"), depM), dr(P(uid, "expense"), rentM), dr(P(uid, "equipment"), fit), dr(P(uid, "expense"), lic), cr(P(uid, "cash"), depM + rentM + fit + lic)] });
        out = { ok: true, lease: lid, biz_uid: nb.uid, rent: q.rent, deposit: q.deposit, total };
      });
  return out;
}
export async function leaseRoutes(app: FastifyInstance, now: () => number, rateScale = 1) {
  const db: Db = app.db, pre = { preHandler: app.authUser }, uidOf = (r: any) => (r.user as { sub: string }).sub;
  const lim = (max: number) => ({ config: { rateLimit: { max: max * rateScale, timeWindow: "1 minute" } } });
  const guard = (fn: (req: any, rep: any) => Promise<any>) => async (req: any, rep: any) => { try { return await fn(req, rep); } catch (e) { if (e instanceof HttpErr) return rep.code(e.code).send({ error: e.message }); throw e; } };
  const K = z.string().min(8).max(64).regex(/^[\w-]+$/);
  const idem = async (t: Db, uid: string, key: string, fn: () => Promise<any>) => { const k = `ls:${key}`; const d = (await t.query<{ response: unknown }>("select response from market_idem where user_id=$1 and key=$2", [uid, k])).rows[0]; if (d) return d.response; const out = await fn(); await t.query("insert into market_idem(user_id, key, response) values ($1,$2,$3)", [uid, k, JSON.stringify(out ?? {})]); return out; };

  /** Katalog + teklif: yalnız önizleme, hiçbir şey ödenmez. */
  app.get("/v1/lease/quote", { ...pre, ...lim(60) }, guard(async (req) => {
    const q = z.object({ sector: z.string().max(30), city: z.coerce.number().int(), tier: z.coerce.number().int().min(1).max(8), zone: z.string().max(12) }).safeParse(req.query); if (!q.success) throw new HttpErr(400, "Geçersiz sorgu");
    const st = (await db.query<{ state: GameState }>("select state from game_state where user_id=$1", [uidOf(req)])).rows[0]?.state; if (!st) throw new HttpErr(422, "Oyun durumu yok");
    const x = L.quoteLease(q.data.sector, q.data.city, q.data.tier, q.data.zone, playerLevel(st.xp)); return { ...x, time: "Kira her 30 oyun gününde (= 15 gerçek saat) tahsil edilir" };
  }));
  app.post("/v1/lease/sign", { ...pre, ...lim(10) }, guard(async (req) => {
    const p = z.object({ key: K, sector: z.string().max(30), city: z.number().int(), tier: z.number().int().min(1).max(8), zone: z.string().max(12), name: z.string().trim().max(40).optional(), accept_total: z.number().int().positive() }).safeParse(req.body); if (!p.success) throw new HttpErr(400, "Geçersiz sözleşme"); const uid = uidOf(req), d = p.data, nowMs = now();
    return db.tx((t) => idem(t, uid, d.key, async () => {
      return signLease(t, uid, d, nowMs);
    }));
  }));
  app.get("/v1/lease", { ...pre, ...lim(60) }, guard(async (req) => {
    const rows = (await db.query<any>("select * from leases where user_id=$1 and status <> 'closed' order by id", [uidOf(req)])).rows, out = [];
    for (const l of rows) { const inv = (await db.query<any>("select month, amount_minor::text a, due_ms::text d, status from lease_invoices where lease_id=$1 order by month desc limit 6", [l.id])).rows;
      const month = Math.floor(Math.max(0, now() - Number(l.start_ms)) / DAY / 30); out.push({ id: String(l.id), biz_uid: l.biz_uid, sector: l.sector, city: l.city, tier: l.tier, zone: l.zone, status: l.status, rent: toTL(rentFor(l.rents, month)), deposit: toTL(Number(l.deposit_minor)), next_due_ms: Number(l.start_ms) + (month + 1) * 30 * DAY, notice: l.notice ? { ...l.notice, from: toTL(l.notice.from), to: toTL(l.notice.to) } : null, invoices: inv.map((i) => ({ month: i.month, amount: toTL(Number(i.a)), status: i.status, due_ms: Number(i.d) })) }); }
    return { rows: out, cfg: await cfgOf(db) };
  }));
  app.post("/v1/lease/:id/close", { ...pre, ...lim(10) }, guard(async (req) => {
    const p = z.object({ key: K }).safeParse(req.body), id = String((req.params as any).id); if (!p.success || !/^\d+$/.test(id)) throw new HttpErr(400, "invalid"); const uid = uidOf(req), nowMs = now();
    await sweepLeases(db, nowMs);
    return db.tx((t) => idem(t, uid, p.data.key, async () => {
      const l = (await t.query<any>("select * from leases where id=$1 and user_id=$2 for update", [id, uid])).rows[0]; if (!l || l.status === "closed") throw new HttpErr(404, "Sözleşme yok");
      const unpaid = Number((await t.query<any>("select coalesce(sum(amount_minor - discount_minor),0)::text s from lease_invoices where lease_id=$1 and status='open'", [id])).rows[0].s), dep = Number(l.deposit_minor), settle = L.settleClose(dep, unpaid, 0);
      if (settle.shortfall > 0) throw new HttpErr(422, "Depozito ödenmemiş faturaları karşılamıyor; önce borcu öde");
      await withStates(t, [uid], nowMs, { cmd: "lease_close", idem: `lease-close-${id}` }, (st) => {
        const s = st[uid], b = s.businesses.find((x) => x.uid === l.biz_uid); if (!b) throw new HttpErr(422, "İşletme bulunamadı");
        if (b.brand || b.hold || b.fr || b.co) throw new HttpErr(422, "Marka/iştirak/franchise/ortak şirket bağlı işletme kapatılamaz");
        if ((b.lst ?? []).some((x) => x.qty - x.sold > 0) || (b.jobs ?? []).length || Object.values(b.inv ?? {}).some((a) => a.some((x) => x.n > 0)) || Object.values(b.stock ?? {}).some((x) => x.n > 0)) throw new HttpErr(422, "Açık ilan, üretim işi veya stok var; önce sat/boşalt");
        s.businesses = s.businesses.filter((x) => x.uid !== l.biz_uid); s.money = Math.round((s.money + toTL(settle.refund)) * 100) / 100;
      });
      await t.query("update lease_invoices set status='settled' where lease_id=$1 and status='open'", [id]); await t.query("update leases set status='closed', closed_at=now() where id=$1", [id]);
      const lines = [cr(P(uid, "deposit"), dep)]; if (unpaid > 0) lines.push(dr(P(uid, "expense"), unpaid)); if (settle.refund > 0) lines.push(dr(P(uid, "cash"), settle.refund));
      await postTxnIn(t, { idem: `lease-close-${id}`, category: "kira_kapanis", source_id: `lease:${id}`, game_period: "close", occurred_at: new Date(nowMs), lines });
      return { ok: true, refund: toTL(settle.refund), unpaid: toTL(unpaid) };
    }));
  }));
}
