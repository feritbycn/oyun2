/**
 * Aşama 17/20: Google Play Billing sunucu doğrulaması. Gerçek ödeme YALNIZ resmi Google Play Billing ile; sunucu purchase_token'ı Play Developer API ile doğrular.
 * Yapılandırma yoksa (PLAY_PACKAGE + GOOGLE_PLAY_SA_JSON) satın alma KAPALIDIR: sahte tahsilat/ödül yoktur. Test için doğrulayıcı enjekte edilir (yalnız testlerde).
 * Altın: çekilemez, nakde çevrilemez, ekonomik sıralamayı etkilemez; iade/iptalde adil geri alma (eldeki kadar düşer, kalan "gold_debt" olarak kayıtlı).
 * Fiyat/para birimi sunucuda tutulmaz; mağazadan yerelleştirilmiş gelir.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import crypto from "node:crypto";
import type { Db } from "./db.js";
import { creditGameState } from "./game.js";

export interface PlayResult { ok: boolean; orderId?: string; purchased: boolean; pending?: boolean; acknowledged?: boolean; sandbox?: boolean; error?: string }
export interface PlayVerifier { verify(sku: string, token: string): Promise<PlayResult>; acknowledge?(sku: string, token: string): Promise<void> }
export interface BillingOptions { verifier?: PlayVerifier | null; rtdnToken?: string | null }
class HttpErr extends Error { constructor(public code: number, msg: string) { super(msg); } }

/** Gerçek doğrulayıcı (Play Developer API). Cihazda/Play'de sınanmadı: anahtar ve paket gerekir. */
export function playVerifierFromEnv(env = process.env): PlayVerifier | null {
  const pkg = env.PLAY_PACKAGE, raw = env.GOOGLE_PLAY_SA_JSON; if (!pkg || !raw) return null;
  const sa = JSON.parse(raw) as { client_email: string; private_key: string }; let tok: { v: string; exp: number } | null = null;
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const bearer = async () => { if (tok && tok.exp > Date.now() + 60_000) return tok.v; const iat = Math.floor(Date.now() / 1000), head = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/androidpublisher", aud: "https://oauth2.googleapis.com/token", iat, exp: iat + 3600 })}`;
    const jwt = `${head}.${crypto.createSign("RSA-SHA256").update(head).sign(sa.private_key, "base64url")}`; const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }) });
    if (!r.ok) throw new Error("oauth " + r.status); const j: any = await r.json(); tok = { v: j.access_token, exp: Date.now() + (j.expires_in ?? 3000) * 1000 }; return tok.v; };
  const base = (sku: string, token: string) => `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(pkg)}/purchases/products/${encodeURIComponent(sku)}/tokens/${encodeURIComponent(token)}`;
  return {
    async verify(sku, token) { const r = await fetch(base(sku, token), { headers: { authorization: `Bearer ${await bearer()}` } }); if (!r.ok) return { ok: false, purchased: false, error: "play " + r.status };
      const j: any = await r.json(); return { ok: true, orderId: j.orderId, purchased: j.purchaseState === 0, pending: j.purchaseState === 2, acknowledged: j.acknowledgementState === 1, sandbox: j.purchaseType === 0 }; },
    async acknowledge(sku, token) { await fetch(`${base(sku, token)}:acknowledge`, { method: "POST", headers: { authorization: `Bearer ${await bearer()}`, "content-type": "application/json" }, body: "{}" }); },
  };
}

export async function billingRoutes(app: FastifyInstance, now: () => number, rateScale = 1, opts: BillingOptions = {}) {
  const db: Db = app.db, pre = { preHandler: app.authUser }, adm = { preHandler: app.authAdmin }, verifier = opts.verifier === undefined ? playVerifierFromEnv() : opts.verifier, rtdn = opts.rtdnToken === undefined ? process.env.PLAY_RTDN_TOKEN ?? null : opts.rtdnToken;
  const uidOf = (req: any) => (req.user as { sub: string }).sub; const lim = (max: number) => ({ config: { rateLimit: { max: max * rateScale, timeWindow: "1 minute" } } });
  const guard = (fn: (req: any, rep: any) => Promise<any>) => async (req: any, rep: any) => { try { return await fn(req, rep); } catch (e) { if (e instanceof HttpErr) return rep.code(e.code).send({ error: e.message }); throw e; } };

  app.get("/v1/store/status", pre, async () => ({ billing: verifier ? "on" : "off", note: verifier ? "Satın almalar yalnız Google Play Billing ile; fiyat mağazadan gelir. Altın çekilemez, nakde çevrilemez, ekonomik sıralamayı etkilemez." : "Google Play Billing bağlı değil; satın alma kapalı, hiçbir tahsilat/ödül yok." }));
  app.get("/v1/store/catalog", pre, async () => ({ items: (await db.query("select sku, gold, title from store_catalog where active order by sort")).rows, price_source: "play", note: "Fiyat ve para birimi Google Play'den gelir." }));
  /** İstemci Play'de satın aldıktan sonra token'ı gönderir. Sunucu doğrular, tek sefer altın verir, onaylar (acknowledge). */
  app.post("/v1/store/verify", { ...pre, ...lim(10) }, guard(async (req) => {
    if (!verifier) throw new HttpErr(503, "Satın alma doğrulaması etkin değil (Google Play yapılandırılmamış)");
    const b = z.object({ sku: z.string().max(60), token: z.string().min(10).max(2000) }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz"); const uid = uidOf(req);
    const item = (await db.query<any>("select sku, gold from store_catalog where sku=$1 and active", [b.data.sku])).rows[0]; if (!item) throw new HttpErr(404, "Ürün yok");
    const pr = await verifier.verify(b.data.sku, b.data.token); if (!pr.ok) throw new HttpErr(422, "Satın alma doğrulanamadı"); if (pr.pending) throw new HttpErr(409, "Ödeme beklemede; tamamlanınca tekrar denenecek"); if (!pr.purchased) throw new HttpErr(422, "Satın alma geçerli değil");
    const out = await db.tx(async (t) => {
      const ex = (await t.query<any>("select user_id, status from store_purchases where purchase_token=$1 for update", [b.data.token])).rows[0];
      if (ex) { if (ex.user_id !== uid) throw new HttpErr(409, "Bu satın alma başka hesaba ait"); return { already: true, status: ex.status }; }
      if (pr.orderId && (await t.query("select 1 from store_purchases where order_id=$1", [pr.orderId])).rows.length) throw new HttpErr(409, "Sipariş zaten işlendi");
      await t.query("insert into store_purchases(user_id, sku, purchase_token, order_id, gold, env) values ($1,$2,$3,$4,$5,$6)", [uid, item.sku, b.data.token, pr.orderId ?? null, item.gold, pr.sandbox ? "sandbox" : "prod"]);
      const done = await creditGameState(t, uid, now(), "store", "store_gold", `play:${b.data.token.slice(0, 80)}`, (s) => ({ ...s, diamonds: s.diamonds + item.gold })); if (!done) throw new HttpErr(404, "Oyun durumu yok");
      return { already: false, gold: item.gold };
    });
    if (!out.already && !pr.acknowledged) { try { await verifier.acknowledge?.(b.data.sku, b.data.token); } catch { /* onay yeniden denenir; 3 gün içinde Play iade eder */ } }
    return { ok: true, ...out };
  }));
  /** İade/iptal (Play RTDN Pub/Sub push; ortak gizli belirteçle). Altın eldeki kadar düşer; eksik kalan gold_debt'e yazılır (sonraki alımdan mahsup). */
  app.post("/v1/store/rtdn", { ...lim(60) }, guard(async (req) => {
    if (!rtdn || (req.headers["x-rtdn-token"] as string) !== rtdn) throw new HttpErr(403, "Yetkisiz");
    const b = z.object({ purchase_token: z.string().max(2000), reason: z.string().max(60).optional() }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz");
    return db.tx(async (t) => {
      const p = (await t.query<any>("select * from store_purchases where purchase_token=$1 for update", [b.data.purchase_token])).rows[0]; if (!p) throw new HttpErr(404, "Satın alma yok"); if (p.status === "revoked") return { ok: true, already: true };
      let taken = 0; await creditGameState(t, p.user_id, now(), "store", "store_revoke", `play-revoke:${b.data.purchase_token.slice(0, 80)}`, (s) => { taken = Math.min(s.diamonds, p.gold); return { ...s, diamonds: s.diamonds - taken }; });
      await t.query("update store_purchases set status='revoked', revoked_gold=$2, gold_debt=$3, revoked_at=$4, note=$5 where id=$1", [p.id, taken, p.gold - taken, new Date(now()).toISOString(), b.data.reason ?? "iade"]); return { ok: true, taken, debt: p.gold - taken };
    });
  }));
  app.get("/admin/store", adm, async () => ({ catalog: (await db.query("select * from store_catalog order by sort")).rows, purchases: (await db.query("select id, user_id, sku, order_id, gold, status, env, revoked_gold, gold_debt, created_at from store_purchases order by id desc limit 100")).rows }));
  app.put("/admin/store/:sku", adm, guard(async (req) => { const b = z.object({ gold: z.number().int().min(1).max(100000), title: z.string().min(2).max(40), active: z.boolean(), sort: z.number().int().min(0).max(99) }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz");
    await db.query("insert into store_catalog(sku, gold, title, active, sort) values ($1,$2,$3,$4,$5) on conflict (sku) do update set gold=$2, title=$3, active=$4, sort=$5, updated_at=now()", [(req.params as any).sku, b.data.gold, b.data.title, b.data.active, b.data.sort]); return { ok: true }; }));
}
