// Aşama 2: sunucu otoriteli oyun durumu. Motor (mobile-app/src/engine) istemciyle AYNI koddur; istemci yalnız emir gönderir.
import { CONFIG } from "../../mobile-app/src/engine/data";
import * as ES from "../../mobile-app/src/engine/estate";
import * as FA from "../../mobile-app/src/engine/factory";
import * as BY from "../../mobile-app/src/engine/bayi";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import * as E from "../../mobile-app/src/engine/economy";
import * as K from "../../mobile-app/src/engine/bankops";
import * as PR from "../../mobile-app/src/engine/production";
import * as DL from "../../mobile-app/src/engine/delivery";
import * as WF from "../../mobile-app/src/engine/workforce";
import * as SU from "../../mobile-app/src/engine/supply";
import * as BR from "../../mobile-app/src/engine/brand";
import * as T from "../../mobile-app/src/engine/trade";
import * as L from "../../mobile-app/src/engine/life";
import { claimQuest, ECON } from "../../mobile-app/src/engine/xp";
import type { GameState } from "../../mobile-app/src/engine/types";
import type { Db } from "./db.js";
import { cwEvents } from "./clanwar.js";

type R = { ok: true; s: GameState; msg?: string } | { ok: false; error: string };
const str = z.string().min(1).max(64), num = z.number().finite();
/** İzinli komutlar: tür → [argüman şeması, uygulayıcı]. İstemci bunun dışında hiçbir şey yaptıramaz. */
/** Aşama 9: ticari mekân satın alınmaz, kiralanır. Eski doğrudan satın alma komutları sunucuda kapalıdır; işletme yalnız /v1/lease/sign ile (depozito + kira + kurulum) açılır. */
const LEASE_ONLY: R = { ok: false, error: "İşletmeler satın alınamaz, kiralanır: Harita → işletme seç → Kirala" };
export const COMMANDS: Record<string, [z.ZodTypeAny, (s: GameState, a: any, now: number) => R]> = {
  buy: [z.object({ typeId: str, city: z.number().int(), name: z.string().max(40).optional() }), () => LEASE_ONLY],
  upgrade: [z.object({ uid: str }), (s, a) => E.upgrade(s, a.uid)],
  upgradeEquip: [z.object({ uid: str }), (s, a) => E.upgradeEquip(s, a.uid)],
  upgradeStar: [z.object({ uid: str }), (s, a) => E.upgradeStar(s, a.uid)],
  hire: [z.object({ uid: str }), (s, a) => E.hire(s, a.uid)],
  trainWorker: [z.object({ uid: str, workerId: str }), (s, a) => E.trainWorker(s, a.uid, a.workerId)],
  hireWorker: [z.object({ uid: str, workerId: str }), (s, a) => E.hireWorker(s, a.uid, a.workerId)],
  fire: [z.object({ uid: str, workerId: str.optional() }), (s, a) => E.fire(s, a.uid, a.workerId)],
  sell: [z.object({ uid: str }), (s, a) => E.sell(s, a.uid)],
  pause: [z.object({ uid: str, paused: z.boolean() }), (s, a) => E.setPaused(s, a.uid, a.paused)],
  setHq: [z.object({ city: z.number().int() }), (s, a) => E.setHq(s, a.city)],
  claimTask: [z.object({ id: str }), (s, a) => E.claimTask(s, a.id)],
  claimQuest: [z.object({ id: str }), (s, a) => claimQuest(s, a.id) as R],
  claimAll: [z.object({}), (s) => E.claimAll(s)],
  rescue: [z.object({}), (s) => E.rescue(s)],
  stockBuy: [z.object({ id: str, qty: z.number().int().min(1).max(1000) }), (s, a) => L.stockBuy(s, a.id, a.qty)],
  stockSell: [z.object({ id: str, qty: z.number().int().min(1).max(1000) }), (s, a) => L.stockSell(s, a.id, a.qty)],
  propBuy: [z.object({ type: str, city: z.number().int() }), (s, a) => L.propBuy(s, a.type, a.city)],
  propSell: [z.object({ id: z.number().int() }), (s, a) => L.propSell(s, a.id)],
  propUpgrade: [z.object({ id: z.number().int() }), (s, a) => L.propUpgrade(s, a.id)],
  propLease: [z.object({ id: z.number().int() }), (s, a) => L.propLease(s, a.id)],
  luxBuy: [z.object({ id: str }), (s, a) => L.luxBuy(s, a.id)],
  luxSell: [z.object({ id: str }), (s, a) => L.luxSell(s, a.id)],
  rename: [z.object({ name: z.string().min(2).max(20) }), (s, a) => E.renamePlayer(s, a.name)],
  loan: [z.object({ type: str, amount: num.positive(), months: z.number().int().min(1).max(120) }), (s, a) => K.takeLoan(s, a.type, a.amount, a.months) as R],
  loanBuy: [z.object({ typeId: str, city: z.number().int(), name: z.string().max(40).optional() }), () => LEASE_ONLY],
  payEarly: [z.object({ id: z.number().int(), amount: z.union([num.positive(), z.literal("full")]), mode: z.enum(["installment", "term"]).optional() }), (s, a) => K.payEarly(s, a.id, a.amount, a.mode) as R],
  restructure: [z.object({ id: z.number().int(), months: z.number().int().min(1).max(120) }), (s, a) => K.restructure(s, a.id, a.months) as R],
  deposit: [z.object({ amount: num.positive(), days: z.number().int().min(0).max(365) }), (s, a) => K.openDeposit(s, a.amount, a.days) as R],
  withdraw: [z.object({ id: z.number().int() }), (s, a) => K.withdrawDeposit(s, a.id) as R],
  buyStock: [z.object({ uid: str, id: str, qty: z.number().int().positive().max(100000) }), (s, a) => T.buyStock(s, a.uid, a.id, a.qty) as R],
  buyGoods: [z.object({ uid: str, pid: str, qty: z.number().int().positive().max(1000000) }), (s, a) => PR.buyGoods(s, a.uid, a.pid, a.qty) as R],
  startJob: [z.object({ uid: str, rid: str, batches: z.number().int().positive().max(1000) }), (s, a) => PR.startJob(s, a.uid, a.rid, a.batches) as R],
  cancelJob: [z.object({ uid: str, id: z.number().int() }), (s, a) => PR.cancelJob(s, a.uid, a.id) as R],
  sellGoods: [z.object({ uid: str, pid: str, qty: z.number().int().positive().max(1000000) }), (s, a) => PR.sellGoods(s, a.uid, a.pid, a.qty) as R],
  shipGoods: [z.object({ fromUid: str, toUid: str, pid: str, qty: z.number().int().positive().max(1000000) }), (s, a) => PR.shipGoods(s, a.fromUid, a.toUid, a.pid, a.qty) as R],
  acceptContract: [z.object({ id: str }), (s, a) => PR.acceptContract(s, a.id) as R],
  deliver: [z.object({ id: str, uid: str, qty: z.number().int().positive().max(1000000) }), (s, a) => PR.deliver(s, a.id, a.uid, a.qty) as R],
  buyHome: [z.object({ model: str, city: z.number().int().min(1).max(200), loc: str, pool: z.boolean() }), (s, a) => ES.buyHome(s, a.model, a.city, a.loc, a.pool) as R],
  setResidence: [z.object({ id: z.number().int().positive() }), (s, a) => ES.setResidence(s, a.id) as R],
  upgradeHome: [z.object({ id: z.number().int().positive() }), (s, a) => ES.upgradeHome(s, a.id) as R],
  sellHome: [z.object({ id: z.number().int().positive() }), (s, a) => ES.sellHome(s, a.id) as R],
  upgradeGarage: [z.object({}), (s) => ES.upgradeGarage(s) as R],
  buyCar: [z.object({ fam: str, tier: z.number().int().min(1).max(4) }), (s, a) => ES.buyCar(s, a.fam, a.tier) as R],
  serviceCar: [z.object({ id: z.number().int().positive() }), (s, a) => ES.serviceCar(s, a.id) as R],
  upgradeCar: [z.object({ id: z.number().int().positive() }), (s, a) => ES.upgradeCar(s, a.id) as R],
  buyCars: [z.object({ fam: str, tier: z.number().int().min(1).max(4), qty: z.number().int().min(1).max(ES.BULK_MAX) }), (s, a) => ES.buyCars(s, a.fam, a.tier, a.qty) as R],
  setFavCar: [z.object({ id: z.number().int().min(0) }), (s, a) => ES.setFavCar(s, a.id) as R],
  setFavHome: [z.object({ id: z.number().int().min(0) }), (s, a) => ES.setFavHome(s, a.id) as R],
  sellCar: [z.object({ id: z.number().int().positive() }), (s, a) => ES.sellCar(s, a.id) as R],
  payEstateArrears: [z.object({}), (s) => ES.payArrears(s) as R],
  addLine: [z.object({ uid: str }), (s, a) => FA.addLine(s, a.uid) as R],
  recallLot: [z.object({ uid: str, ref: z.string().max(30) }), (s, a) => FA.recallLot(s, a.uid, a.ref) as R],
  buyTruck: [z.object({ uid: str, model: str }), (s, a) => FA.buyTruck(s, a.uid, a.model) as R],
  serviceTruck: [z.object({ uid: str, id: z.number().int().positive() }), (s, a) => FA.serviceTruck(s, a.uid, a.id) as R],
  sellTruck: [z.object({ uid: str, id: z.number().int().positive() }), (s, a) => FA.sellTruck(s, a.uid, a.id) as R],
  dispatch: [z.object({ from: str, to: str, pid: str, qty: z.number().int().positive().max(1e7), truck: z.number().int().positive() }), (s, a) => FA.dispatch(s, a.from, a.to, a.pid, a.qty, a.truck) as R],
  signBayi: [z.object({ uid: str, brandId: str }), (s, a) => BY.signBayi(s, a.uid, a.brandId) as R],
  exitBayi: [z.object({ uid: str }), (s, a) => BY.exitBayi(s, a.uid) as R],
  renewBayi: [z.object({ uid: str }), (s, a) => BY.renewBayi(s, a.uid) as R],
  convertToOwnBrand: [z.object({ uid: str }), (s, a) => BY.convertToOwnBrand(s, a.uid) as R],
  setBrandProfile: [z.object({ sector: str, pack: str, family: str, quality: z.number().int().min(1).max(5) }), (s, a) => BY.setBrandProfile(s, a) as R],
  orderGoods: [z.object({ uid: str, pid: str, qty: z.number().int().positive().max(1000000), supId: str }), (s, a) => SU.orderGoods(s, a.uid, a.pid, a.qty, a.supId) as R],
  setReorder: [z.object({ uid: str, pid: str, min: z.number().int().min(0).max(1e7), qty: z.number().int().min(0).max(1e7), supId: str }), (s, a) => SU.setReorder(s, a.uid, a.pid, a.min, a.qty, a.supId) as R],
  buyEquip: [z.object({ uid: str, model: str }), (s, a) => SU.buyEquip(s, a.uid, a.model) as R],
  sellEquip: [z.object({ uid: str, id: z.number().int() }), (s, a) => SU.sellEquip(s, a.uid, a.id) as R],
  overhaulEquip: [z.object({ uid: str, id: z.number().int() }), (s, a) => SU.overhaulEquip(s, a.uid, a.id) as R],
  bulkHire: [z.object({ uid: str, role: str, stars: z.number().int().min(1).max(5), n: z.number().int().positive().max(100000) }), (s, a) => WF.bulkHire(s, a.uid, a.role, a.stars, a.n) as R],
  bulkFire: [z.object({ uid: str, role: str, stars: z.number().int().min(1).max(5), n: z.number().int().positive().max(100000) }), (s, a) => WF.bulkFire(s, a.uid, a.role, a.stars, a.n) as R],
  setShifts: [z.object({ uid: str, shifts: z.number().int().min(1).max(3) }), (s, a) => WF.setShifts(s, a.uid, a.shifts) as R],
  trainCohort: [z.object({ uid: str, role: str, stars: z.number().int().min(1).max(5) }), (s, a) => WF.trainCohort(s, a.uid, a.role, a.stars) as R],
  setOnline: [z.object({ uid: str, on: z.boolean() }), (s, a) => DL.setOnline(s, a.uid, a.on) as R],
  setAuto: [z.object({ uid: str, key: z.enum(["accept", "pack", "assign", "ext"]), on: z.boolean() }), (s, a) => DL.setAuto(s, a.uid, a.key, a.on) as R],
  acceptOrder: [z.object({ uid: str, id: z.string().max(80) }), (s, a) => DL.acceptOrder(s, a.uid, a.id) as R],
  rejectOrder: [z.object({ uid: str, id: z.string().max(80) }), (s, a) => DL.rejectOrder(s, a.uid, a.id) as R],
  cancelOrder: [z.object({ uid: str, id: z.string().max(80) }), (s, a) => DL.cancelOrder(s, a.uid, a.id) as R],
  packOrder: [z.object({ uid: str, id: z.string().max(80) }), (s, a) => DL.packOrder(s, a.uid, a.id) as R],
  assignOrder: [z.object({ uid: str, id: z.string().max(80), vid: z.union([z.number().int(), z.literal("ext")]) }), (s, a) => DL.assignOrder(s, a.uid, a.id, a.vid) as R],
  refundOrder: [z.object({ uid: str, id: z.string().max(80) }), (s, a) => DL.refundOrder(s, a.uid, a.id) as R],
  buyVehicle: [z.object({ uid: str, lvl: z.number().int().min(1).max(5) }), (s, a) => DL.buyVehicle(s, a.uid, a.lvl) as R],
  upgradeVehicle: [z.object({ uid: str, vid: z.number().int() }), (s, a) => DL.upgradeVehicle(s, a.uid, a.vid) as R],
  serviceVehicle: [z.object({ uid: str, vid: z.number().int() }), (s, a) => DL.serviceVehicle(s, a.uid, a.vid) as R],
  sellVehicle: [z.object({ uid: str, vid: z.number().int() }), (s, a) => DL.sellVehicle(s, a.uid, a.vid) as R],
  cancelContract: [z.object({ id: str }), (s, a) => PR.cancelContract(s, a.id) as R],
  createBrand: [z.object({ name: z.string().max(40), color: z.string().max(12), logo: z.string().max(8) }), (s, a) => BR.createBrand(s, a.name, a.color, a.logo) as R],
  linkBranch: [z.object({ uid: str, on: z.boolean() }), (s, a) => BR.linkBranch(s, a.uid, a.on) as R],
  brandAd: [z.object({ amount: z.number().int().positive().max(1e12) }), (s, a) => BR.brandAd(s, a.amount) as R],
  createHolding: [z.object({ name: z.string().max(40) }), (s, a) => BR.createHolding(s, a.name) as R],
  holdAssign: [z.object({ uid: str, on: z.boolean() }), (s, a) => BR.holdAssign(s, a.uid, a.on) as R],
  holdTransfer: [z.object({ dir: z.enum(["in", "out"]), amount: z.number().int().positive().max(1e15) }), (s, a) => BR.holdTransfer(s, a.dir, a.amount) as R],
  hireCeo: [z.object({}), (s) => BR.hireCeo(s) as R],
  instantSell: [z.object({ uid: str, id: str, qty: z.number().int().positive().max(100000), premium: z.boolean() }), (s, a) => T.instantSell(s, a.uid, a.id, a.qty, a.premium) as R],
  listOnline: [z.object({ uid: str, id: str, qty: z.number().int().positive().max(100000), ratio: num.min(0.5).max(2) }), (s, a) => T.listOnline(s, a.uid, a.id, a.qty, a.ratio) as R],
  shop: [z.object({ id: str }), (s, a) => E.buyShop(s, a.id)],
  adDefer: [z.object({ id: z.number().int() }), (s, a, now) => K.adDefer(s, now, a.id) as R],
  cancelListing: [z.object({ uid: str, lid: z.number().int() }), (s, a) => T.cancelListing(s, a.uid, a.lid) as R],
};
// Reklam ödülleri artık /v1/ads/* (sunucu doğrulamalı oturum) ile verilir; doğrudan komut olarak YOK (Aşama 14).

const MAX_MONEY = 9e15;                       // JS güvenli tamsayı sınırı; üstü reddedilir (taşma koruması)
export const dec = (n: number) => (Math.round(n * 100) / 100).toFixed(2);
const ok = (s: GameState) => Number.isFinite(s.money) && Math.abs(s.money) < MAX_MONEY && Number.isFinite(s.xp) && Number.isInteger(s.diamonds) && s.diamonds >= 0;

/** Sunucu saatine kadar ilerlet: çevrimdışı sınırı (8 sa) uygulanır, saat geri alınırsa kazanç yok. */
export function advanceTo(s: GameState, nowMs: number): GameState {
  const elapsed = (nowMs - s.lastReal) / 1000;
  if (!(elapsed > 0)) return s;
  const cap = Math.min(s.offlineCapHours, ECON.offlineCapHours) * 3600;
  const n = E.tick(s, Math.min(elapsed, cap)); if (elapsed > cap) ES.costCatchUp(n, elapsed - cap, CONFIG.dayRealSec); n.lastReal = nowMs;
  const d = (n.core ?? 0) - (s.core ?? 0);                       // Aşama 12: baz net kâr, İŞLEM ZAMANININ UTC gününe yazılır (haftalık sıralama kaynağı)
  const day = new Date(nowMs).toISOString().slice(0, 10), cd: Record<string, number> = { ...(s.coreD ?? {}) };
  if (d !== 0) cd[day] = Math.round(((cd[day] ?? 0) + d) * 100) / 100;
  for (const k of Object.keys(cd).sort().slice(0, -21)) delete cd[k];
  n.coreD = cd;
  const dc: Record<string, Record<string, number>> = { ...(s.coreDC ?? {}) }, cur = n.coreC ?? {}, old = s.coreC ?? {};
  for (const k of Object.keys(cur)) { const x = cur[k] - (old[k] ?? 0); if (x !== 0) { dc[day] = { ...(dc[day] ?? {}) }; dc[day][k] = Math.round(((dc[day][k] ?? 0) + x) * 100) / 100; } }
  for (const k of Object.keys(dc).sort().slice(0, -21)) delete dc[k];
  n.coreDC = dc; return n;
}
const view = (s: GameState, version: number) => ({ state: s, version, money: dec(s.money), gold: s.diamonds });

/** Proje kredisi fonundan harcanabilen komutlar: kurulum, geliştirme, ekipman, personel, hammadde/stok, üretim ve kredili alım. */
export const PROJECT_CMDS = new Set(["buy", "upgrade", "upgradeEquip", "upgradeStar", "hire", "hireWorker", "trainWorker", "buyStock", "buyGoods", "startJob", "shipGoods", "loanBuy"]);
export async function ledger(db: Db, uid: string, kind: string, cmd: string, idem: string | null, a: GameState, b: GameState, version: number, detail?: unknown) {
  await db.query(`insert into game_ledger(user_id, kind, cmd, idem_key, money_before, money_after, gold_before, gold_after, xp_before, xp_after, state_version, detail) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [uid, kind, cmd, idem, dec(a.money), dec(b.money), a.diamonds, b.diamonds, dec(a.xp), dec(b.xp), version, detail ? JSON.stringify(detail) : null]);
}

/** Başka sunucu yollarından (günlük ödül, yönetici yüklemesi) oyun durumuna güvenli kredi: aynı işlem içinde kilitler, deftere yazar. Durum yoksa (demo/eski hesap) sessizce atlar. */
export async function creditGameState(t: Db, uid: string, nowMs: number, kind: string, cmd: string, idem: string, fn: (s: GameState) => GameState): Promise<boolean> {
  const row = (await t.query<{ state: GameState; version: string }>("select state, version from game_state where user_id=$1 for update", [uid])).rows[0];
  if (!row) return false;
  if ((await t.query("select 1 from game_ledger where user_id=$1 and idem_key=$2", [uid, idem])).rows[0]) return true;
  const base = advanceTo(row.state, nowMs), after = fn(base), v = Number(row.version) + 1;
  await t.query("update game_state set state=$2, version=$3, updated_at=now() where user_id=$1", [uid, JSON.stringify(after), v]);
  await ledger(t, uid, kind, cmd, idem, base, after, v);
  return true;
}

/** Haftalık puan olayları: yeni talep edilen görevler ve tamamlanan üretim sözleşmeleri (aynı gün+kimlik tek kez). */
async function weeklyEvents(t: Db, uid: string, a: GameState, b: GameState, nowMs: number) {
  const day = new Date(nowMs).toISOString().slice(0, 10), had = new Set(a.tasks.filter((x) => x.claimed).map((x) => x.id));
  for (const x of b.tasks) if (x.claimed && !had.has(x.id)) await t.query("insert into weekly_events(user_id, ref, kind, day) values ($1,$2,'task',$3) on conflict do nothing", [uid, `task:${x.id}:${day}`, day]);
  const done = new Set((a.contracts ?? []).filter((c) => c.status === "tamam").map((c) => c.id));
  for (const c of b.contracts ?? []) if (c.status === "tamam" && !done.has(c.id)) await t.query("insert into weekly_events(user_id, ref, kind, day) values ($1,$2,'goal',$3) on conflict do nothing", [uid, `contract:${c.id}`, day]);
}
export async function gameRoutes(app: FastifyInstance, now: () => number, rateScale = 1) {
  const db = app.db;
  const uidOf = (req: any) => (req.user as { sub: string }).sub;
  const lim = (max: number) => ({ config: { rateLimit: { max: max * rateScale, timeWindow: "1 minute" } } });

  app.get("/v1/game/state", { preHandler: app.authUser, ...lim(60) }, async (req, rep) => {
    const uid = uidOf(req);
    return db.tx(async (t) => {
      const row = (await t.query<{ state: GameState; version: string }>("select state, version from game_state where user_id=$1 for update", [uid])).rows[0];
      if (!row) return rep.code(404).send({ error: "no_state" });
      const before = row.state, after = advanceTo(before, now());
      if (after !== before) {
        const v = Number(row.version) + 1;
        await t.query("update game_state set state=$2, version=$3, updated_at=now() where user_id=$1", [uid, JSON.stringify(after), v]);
        if (after.money !== before.money || after.xp !== before.xp) await ledger(t, uid, "accrual", "accrual", null, before, after, v);
        return view(after, v);
      }
      return view(before, Number(row.version));
    });
  });

  app.post("/v1/game/import", { preHandler: app.authUser, ...lim(5) }, async (req, rep) => {
    const uid = uidOf(req), body = req.body as { save?: GameState };
    const raw = body?.save;
    if (!raw || typeof raw !== "object" || !Array.isArray((raw as any).businesses) || (raw as any).businesses.length > 5000 || JSON.stringify(raw).length > 5_000_000) return rep.code(400).send({ error: "invalid_save" });
    let s: GameState;
    try { s = E.migrate(raw as GameState); } catch { return rep.code(400).send({ error: "invalid_save" }); }
    if (!ok(s)) return rep.code(400).send({ error: "invalid_numbers" });
    delete s.core; delete s.coreD; delete s.coreC; delete s.coreDC; delete s.ctl;                                // sıralama puanı istemciden içe aktarılamaz
    s.lastReal = now();                                           // içe aktarma anından itibaren sunucu saati; geçmiş süre için ek kazanç yok
    return db.tx(async (t) => {
      const ex = (await t.query("select 1 from game_state where user_id=$1 for update", [uid])).rows[0];
      if (ex) return rep.code(409).send({ error: "already_imported" });
      await t.query("insert into game_state(user_id, state, version, imported) values ($1,$2,1,true)", [uid, JSON.stringify(s)]);
      const worth = E.netWorth(s);
      const known = (await t.query<{ w: string }>("select validated_net_worth::text as w from player_economy where user_id=$1", [uid])).rows[0];
      // Şüpheli eski kayıt: engellenmez, denetim kuyruğuna yazılır (meşru varlıklar korunur).
      if (known && worth > Number(known.w) * 3 + 1_000_000) await t.query("insert into risk_events(user_id, kind, detail) values ($1,'import_anomaly',$2)", [uid, JSON.stringify({ worth, validated: Number(known.w) })]);
      await ledger(t, uid, "import", "import", null, { ...s, money: 0, diamonds: 0, xp: 0 } as GameState, s, 1, { worth, businesses: s.businesses.length });
      return view(s, 1);
    });
  });

  app.post("/v1/game/cmd", { preHandler: app.authUser, ...lim(90) }, async (req, rep) => {
    const uid = uidOf(req);
    const b = z.object({ key: z.string().min(8).max(64).regex(/^[\w-]+$/), type: z.string().max(30), args: z.unknown().optional() }).safeParse(req.body);
    if (!b.success) return rep.code(400).send({ error: "invalid" });
    const def = COMMANDS[b.data.type]; if (!def) return rep.code(400).send({ error: "unknown_command" });
    const args = def[0].safeParse(b.data.args ?? {}); if (!args.success) return rep.code(400).send({ error: "invalid_args" });
    return db.tx(async (t) => {
      const row = (await t.query<{ state: GameState; version: string }>("select state, version from game_state where user_id=$1 for update", [uid])).rows[0];   // satır kilidi: eşzamanlı emirler sıraya girer
      if (!row) return rep.code(404).send({ error: "no_state" });
      const dup = (await t.query<{ response: unknown }>("select response from game_idem where user_id=$1 and idem_key=$2", [uid, b.data.key])).rows[0];
      if (dup) return dup.response;                                // aynı işlem tekrarı: tek sonuç
      const base = advanceTo(row.state, now());
      base.pf = Math.min(base.pf ?? 0, Math.max(0, base.money)); if (!base.pf) delete base.pf;       // proje fonu nakitten büyük olamaz (giderler fonu eritmiş olabilir)
      const locked = K.lockedFunds(base);
      const r = def[1](base, args.data, now());
      if (!r.ok) return rep.code(422).send({ error: r.error });
      { const spent = base.money - r.s.money;       // Aşama 5: kilitli fon (kredi proje fonu + kefil escrow) yalnız proje harcamasına gider; lüks/yatırım/bağış/mevduat/borç kapatma serbest nakitle
        if (spent > 1e-6 && locked > 0) {
          if (PROJECT_CMDS.has(b.data.type)) { r.s.pf = Math.max(0, (r.s.pf ?? 0) - Math.min(r.s.pf ?? 0, spent)); if (!r.s.pf) delete r.s.pf; }
          else if (r.s.money < locked - 1e-6) return rep.code(422).send({ error: "Kredi/proje fonu ve bloke tutar bu harcama için kullanılamaz; yalnız kurulum, ekipman, stok, personel ve kira için" });
        } }
      r.s.money = Math.round(r.s.money * 100) / 100;                // kuruş hassasiyeti (kayan nokta artığı temizlenir)
      if (!ok(r.s)) return rep.code(422).send({ error: "overflow_or_invalid" });
      if (b.data.type === "createBrand" && r.s.brand) {                // benzersiz marka kodu/adı: sunucu kaydı (çakışmada işlem reddedilir)
        const ins = await t.query("insert into brands(code, user_id, name, color, logo) values ($1,$2,$3,$4,$5) on conflict do nothing returning code", [r.s.brand.code, uid, r.s.brand.name, r.s.brand.color, r.s.brand.logo]);
        if (!ins.rows.length) return rep.code(409).send({ error: "Bu marka adı/kodu alınmış; başka bir ad seç" });
      }
      r.s.coreD = base.coreD; r.s.core = base.core; r.s.coreC = base.coreC; r.s.coreDC = base.coreDC; r.s.ctl = base.ctl;                  // komut yürütücüsü sıralama sayaçlarını değiştiremez
      const v = Number(row.version) + 1;
      await weeklyEvents(t, uid, base, r.s, now()); await cwEvents(t, uid, base, r.s, now(), args.data);
      await t.query("update game_state set state=$2, version=$3, updated_at=now() where user_id=$1", [uid, JSON.stringify(r.s), v]);
      await ledger(t, uid, "cmd", b.data.type, b.data.key, base, r.s, v, { args: args.data });
      const resp = { ...view(r.s, v), msg: r.msg ?? null };
      await t.query("insert into game_idem(user_id, idem_key, response) values ($1,$2,$3)", [uid, b.data.key, JSON.stringify(resp)]);
      return resp;
    });
  });

  // Yönetici: denetim kuyruğu ve bir oyuncunun oyun defteri (yalnız okuma)
  app.get("/admin/risk", { preHandler: app.authAdmin }, async () => ({ rows: (await db.query("select r.id, r.user_id, u.username, r.kind, r.detail, r.status, r.created_at from risk_events r join users u on u.id=r.user_id order by r.id desc limit 200")).rows }));
  app.get("/admin/game-ledger/:id", { preHandler: app.authAdmin }, async (req, rep) => {
    const id = z.string().uuid().safeParse((req.params as any).id); if (!id.success) return rep.code(400).send({ error: "invalid" });
    return { rows: (await db.query("select id, tx_id, kind, cmd, idem_key, money_before::text, money_after::text, gold_before, gold_after, xp_before::text, xp_after::text, state_version, detail, created_at from game_ledger where user_id=$1 order by id desc limit 500", [id.data])).rows };
  });
  app.get("/v1/game/ledger", { preHandler: app.authUser, ...lim(30) }, async (req) =>
    ({ rows: (await db.query("select id, tx_id, kind, cmd, money_before::text, money_after::text, gold_before, gold_after, state_version, created_at from game_ledger where user_id=$1 order by id desc limit 100", [uidOf(req)])).rows }));
}
