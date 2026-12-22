/**
 * Aşama 14 (reklam): ödüllü video ÖDÜLÜ yalnızca sunucu doğrulamasıyla verilir.
 * AdMob SSV (server-side verification) imzası doğrulanır; sağlayıcı yapılandırılmamışsa ödül VERİLMEZ ("off"). "debug" modu yalnız geliştirme (ADS_DEBUG=1) ve yanıtta açıkça etiketlidir.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import crypto from "node:crypto";
import * as E from "../../mobile-app/src/engine/economy";
import type { GameState } from "../../mobile-app/src/engine/types";
import type { Db } from "./db.js";
import { advanceTo, ledger } from "./game.js";

export interface SsvKey { keyId: string | number; pem: string }
export interface AdsOptions { mode?: "off" | "debug" | "admob"; keys?: () => Promise<SsvKey[]> }
export const adsModeFromEnv = (env = process.env): "off" | "debug" | "admob" => (env.ADMOB_SSV === "1" ? "admob" : env.ADS_DEBUG === "1" ? "debug" : "off");
let keyCache: { at: number; keys: SsvKey[] } | null = null;
export async function fetchAdmobKeys(): Promise<SsvKey[]> {
  if (keyCache && Date.now() - keyCache.at < 86400_000) return keyCache.keys;
  const r = await fetch("https://www.gstatic.com/admob/reward/verifier-keys.json"); if (!r.ok) throw new Error("keys " + r.status);
  const j: any = await r.json(); keyCache = { at: Date.now(), keys: (j.keys ?? []).map((k: any) => ({ keyId: k.keyId, pem: k.pem })) }; return keyCache.keys;
}
/** AdMob SSV: imzalanan metin = ham sorgu dizesi, `&signature=` öncesi; imza base64url DER ECDSA/SHA-256. */
export function verifySsv(rawQuery: string, keys: SsvKey[]): { ok: boolean; params: Record<string, string> } {
  const i = rawQuery.indexOf("&signature="); if (i < 0) return { ok: false, params: {} };
  const msg = rawQuery.slice(0, i), p = new URLSearchParams(rawQuery), sig = p.get("signature") ?? "", keyId = p.get("key_id") ?? "";
  const params = Object.fromEntries(p.entries()); const key = keys.find((k) => String(k.keyId) === keyId); if (!key) return { ok: false, params };
  try { const buf = Buffer.from(sig.replace(/-/g, "+").replace(/_/g, "/"), "base64"); return { ok: crypto.createVerify("SHA256").update(msg).verify(key.pem, buf), params }; } catch { return { ok: false, params }; }
}

class HttpErr extends Error { constructor(public code: number, msg: string, public extra?: object) { super(msg); } }
export const RENT_AD_PCT = 5;      // kira faturasına tek reklamla %5 (şartname 5–10); tek fatura, tek indirim, yığılmaz
const LABEL: Record<string, string> = { rent: `Kira faturasında %${RENT_AD_PCT} indirim`, cash: `+${E.AD_CASH} TL`, gold: `+${E.AD_GOLD} altın`, boost: `Gelir ×2 · ${E.AD.boostRealMin} dk` };

async function eligibleInvoice(d: Db, uid: string, id: number, lock = false) {
  const r = (await d.query<any>(`select i.* from lease_invoices i join leases l on l.id=i.lease_id where i.id=$1 and l.user_id=$2 and l.status <> 'closed' ${lock ? "for update of i" : ""}`, [id, uid])).rows[0];
  if (!r) throw new HttpErr(404, "Fatura yok"); if (r.status !== "open") throw new HttpErr(409, "Fatura zaten ödenmiş/kapalı"); if (Number(r.discount_minor) > 0) throw new HttpErr(409, "Bu faturada indirim zaten var"); return r;
}
export async function adsRoutes(app: FastifyInstance, now: () => number, rateScale = 1, opts: AdsOptions = {}) {
  const db: Db = app.db, pre = { preHandler: app.authUser }, mode = opts.mode ?? adsModeFromEnv(), keys = opts.keys ?? fetchAdmobKeys;
  const uidOf = (req: any) => (req.user as { sub: string }).sub; const lim = (max: number) => ({ config: { rateLimit: { max: max * rateScale, timeWindow: "1 minute" } } });
  const guard = (fn: (req: any, rep: any) => Promise<any>) => async (req: any, rep: any) => { try { return await fn(req, rep); } catch (e) { if (e instanceof HttpErr) return rep.code(e.code).send({ error: e.message, ...(e.extra ?? {}) }); throw e; } };
  const iso = (ms: number) => new Date(ms).toISOString();
  const stateOf = async (uid: string) => { const r = (await db.query<{ state: GameState }>("select state from game_state where user_id=$1", [uid])).rows[0]; if (!r) throw new HttpErr(404, "Oyun durumu yok"); return advanceTo(r.state, now()); };

  /** Reklamla indirim alınabilecek açık kira faturaları (indirimsiz, vadesi gelmemiş/gelmiş açık). */
  app.get("/v1/ads/rent-offers", pre, guard(async (req) => ({ pct: RENT_AD_PCT, rows: (await db.query<any>("select i.id, i.month, i.amount_minor::text a, l.biz_uid from lease_invoices i join leases l on l.id=i.lease_id where l.user_id=$1 and i.status='open' and i.discount_minor=0 and l.status <> 'closed' and not exists (select 1 from ad_sessions a where a.target=i.id::text and a.kind='rent' and a.status in ('started','verified','claimed')) order by i.due_ms limit 10", [uidOf(req)])).rows.map((r) => ({ id: Number(r.id), month: r.month, amount: Number(r.a) / 100, discount: Math.floor(Number(r.a) * RENT_AD_PCT / 100) / 100, biz_uid: r.biz_uid })) })));
  app.get("/v1/ads/status", pre, guard(async (req) => {
    const st = E.adStatus(await stateOf(uidOf(req)), now());
    return { provider: mode, available: mode !== "off", label: mode === "off" ? "Ödüllü reklam sağlayıcısı bağlı değil — ödül verilmiyor" : mode === "debug" ? "TEST modu (gerçek reklam değil)" : "Ödüllü reklam", left: st.left, wait_sec: st.wait, daily_limit: E.AD.dailyLimit, cooldown_sec: E.AD.cooldownSec, options: LABEL, note: "Reklam isteğe bağlıdır; zorunlu reklam yoktur." };
  }));
  app.post("/v1/ads/start", { ...pre, ...lim(10) }, guard(async (req) => {
    if (mode === "off") throw new HttpErr(503, "Ödüllü reklam sağlayıcısı bağlı değil; ödül verilmiyor");
    const b = z.object({ kind: z.enum(["cash", "gold", "boost", "rent"]), invoice: z.number().int().positive().optional() }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz");
    const uid = uidOf(req), s = await stateOf(uid), gate = E.adGateOpen(s, now()); if (gate) throw new HttpErr(429, gate);
    if (b.data.kind === "boost" && s.businesses.length === 0) throw new HttpErr(422, "Önce bir işletme kur");
    let target: string | null = null;
    if (b.data.kind === "rent") { if (!b.data.invoice) throw new HttpErr(400, "Fatura seç"); await eligibleInvoice(db, uid, b.data.invoice); target = String(b.data.invoice); }
    const open = Number((await db.query<{ n: string }>("select count(*) n from ad_sessions where user_id=$1 and status in ('started','verified') and created_at > $2", [uid, iso(now() - 3600_000)])).rows[0].n); if (open >= 3) throw new HttpErr(429, "Bekleyen reklam oturumların var");
    const nonce = crypto.randomBytes(18).toString("base64url");
    await db.query("insert into ad_sessions(nonce, user_id, kind, mode, created_at, target) values ($1,$2,$3,$4,$5,$6)", [nonce, uid, b.data.kind, mode, iso(now()), target]).catch(() => { throw new HttpErr(409, "Bu fatura için reklam zaten kullanıldı"); });
    return { nonce, mode, label: LABEL[b.data.kind], custom_data: nonce, user_id: uid };      // istemci: AdMob ServerSideVerificationOptions(userId, customData)
  }));
  /** AdMob sunucudan sunucuya çağrı (kimlik doğrulamasız; imza zorunlu). Tekrar (aynı transaction_id) reddedilir. */
  app.get("/v1/ads/ssv", { config: { rateLimit: { max: 300 * rateScale, timeWindow: "1 minute" } } }, async (req, rep) => {
    if (mode !== "admob") return rep.code(404).send({ error: "ssv_off" });
    const raw = (req.raw.url ?? "").split("?")[1] ?? ""; let v; try { v = verifySsv(raw, await keys()); } catch { return rep.code(503).send({ error: "keys" }); }
    if (!v.ok) return rep.code(403).send({ error: "bad_signature" });
    const nonce = v.params.custom_data, tx = v.params.transaction_id, uid = v.params.user_id; if (!nonce || !tx) return rep.code(400).send({ error: "missing" });
    const r = await db.tx(async (t) => {
      const ses = (await t.query<any>("select * from ad_sessions where nonce=$1 for update", [nonce])).rows[0]; if (!ses || ses.user_id !== uid) return 404;
      if (ses.transaction_id === tx) return 200;                                    // aynı bildirim tekrar → sorun yok, ikinci ödül yok
      if (ses.status !== "started" || Math.abs(now() - new Date(ses.created_at).getTime()) > 3600_000) return 409;
      if ((await t.query("select 1 from ad_sessions where transaction_id=$1", [tx])).rows.length) return 409;                // başka oturumda kullanılmış işlem
      await t.query("update ad_sessions set status='verified', transaction_id=$2, verified_at=$3 where nonce=$1", [nonce, tx, iso(now())]); return 200;
    });
    return rep.code(r).send({ ok: r === 200 });
  });
  /** Yalnız ADS_DEBUG=1: geliştirme/test (gerçek reklam DEĞİL). Üretimde 404. */
  app.post("/v1/ads/debug-complete", { ...pre, ...lim(10) }, guard(async (req) => {
    if (mode !== "debug") throw new HttpErr(404, "Yok"); const b = z.object({ nonce: z.string().max(40) }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz");
    const r = await db.query("update ad_sessions set status='verified', verified_at=$3, transaction_id='debug-'||nonce where nonce=$1 and user_id=$2 and status='started' returning nonce", [b.data.nonce, uidOf(req), iso(now())]); if (!r.rows.length) throw new HttpErr(404, "Oturum yok"); return { ok: true, debug: true };
  }));
  app.post("/v1/ads/cancel", pre, guard(async (req) => { const b = z.object({ nonce: z.string().max(40), reason: z.string().max(60).optional() }).safeParse(req.body); if (b.success) await db.query("update ad_sessions set status='cancelled', reason=$3 where nonce=$1 and user_id=$2 and status='started'", [b.data.nonce, uidOf(req), b.data.reason ?? "iptal"]); return { ok: true }; }));
  /** Ödülü ver: yalnız doğrulanmış oturum, tek sefer, atomik; günlük ortak limit/bekleme sunucu gününe göre. */
  app.post("/v1/ads/claim", { ...pre, ...lim(20) }, guard(async (req, rep) => {
    const b = z.object({ nonce: z.string().max(40) }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz"); const uid = uidOf(req);
    return db.tx(async (t) => {
      const ses = (await t.query<any>("select * from ad_sessions where nonce=$1 and user_id=$2 for update", [b.data.nonce, uid])).rows[0]; if (!ses) throw new HttpErr(404, "Oturum yok");
      if (ses.status === "claimed") return { ok: true, already: true, label: LABEL[ses.kind] };
      if (ses.status !== "verified") throw new HttpErr(409, ses.status === "started" ? "Reklam henüz doğrulanmadı (izlemeyi tamamla / bekle)" : "Bu oturumdan ödül alınamaz", { status: ses.status });
      const row = (await t.query<{ state: GameState; version: string }>("select state, version from game_state where user_id=$1 for update", [uid])).rows[0]; if (!row) throw new HttpErr(404, "Oyun durumu yok");
      if (ses.kind === "rent") {                    // kira indirimi: fatura hâlâ açık ve indirimsiz olmalı; nakit değişmez, gider azalır
        const base0 = advanceTo(row.state, now()), gate = E.adGateOpen(base0, now()); if (gate) { await t.query("update ad_sessions set status='failed', reason=$2 where nonce=$1", [ses.nonce, gate]); throw new HttpErr(422, gate); }
        const inv = await eligibleInvoice(t, uid, Number(ses.target), true).catch(async (e) => { await t.query("update ad_sessions set status='failed', reason=$2 where nonce=$1", [ses.nonce, e.message]); throw e; });
        const disc = Math.floor((Number(inv.amount_minor) * RENT_AD_PCT) / 100); await t.query("update lease_invoices set discount_minor=$2, discount_src=$3 where id=$1", [inv.id, disc, `ad:${ses.nonce}`]);
        const s = structuredClone(base0); E.adMarkOpen(s, now()); const v = Number(row.version) + 1; await t.query("update game_state set state=$2, version=$3, updated_at=now() where user_id=$1", [uid, JSON.stringify(s), v]); await ledger(t, uid, "ad", "ad_rent", `ad:${ses.nonce}`, base0, s, v, { invoice: inv.id, discount_minor: disc });
        await t.query("update ad_sessions set status='claimed', claimed_at=$2 where nonce=$1", [ses.nonce, iso(now())]);
        return { ok: true, label: LABEL.rent, discount: disc / 100, note: "İndirim nakit kira gideri azaltır; %25 net kâr sınırı ve işletme gider hesabı değişmez, ek kâr vaadi yoktur.", mode: ses.mode, state: s };
      }
      const base = advanceTo(row.state, now()), fn = ses.kind === "cash" ? E.adReward : ses.kind === "gold" ? E.adGold : E.adBoost, r = fn(base, now());
      if (!r.ok) { await t.query("update ad_sessions set status='failed', reason=$2 where nonce=$1", [ses.nonce, r.error]); throw new HttpErr(422, r.error); }
      const s = r.s; s.money = Math.round(s.money * 100) / 100; s.coreD = base.coreD; s.core = base.core; const v = Number(row.version) + 1;
      await t.query("update game_state set state=$2, version=$3, updated_at=now() where user_id=$1", [uid, JSON.stringify(s), v]); await ledger(t, uid, "ad", "ad_" + ses.kind, `ad:${ses.nonce}`, base, s, v, { mode: ses.mode, tx: ses.transaction_id });
      await t.query("update ad_sessions set status='claimed', claimed_at=$2 where nonce=$1", [ses.nonce, iso(now())]);
      return { ok: true, label: LABEL[ses.kind], money: s.money, gold: s.diamonds, mode: ses.mode, state: s };
    });
  }));

}
