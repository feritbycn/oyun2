/**
 * Aşama 6/10: Firebase Cloud Messaging gönderici (FCM HTTP v1).
 * DÜRÜST DURUM: Yapılandırma yoksa (FCM_ENABLED≠1 veya FCM_SA_JSON eksik) hiçbir şey gönderilmez; kuyruk kayıtları 'no_provider' kalır.
 * Kod gerçek FCM ile bu oturumda DENENMEDİ (sağlayıcı hesabı/anahtar yok); testler sahte taşıyıcı ile çalışır.
 * İstemci tarafı (Capacitor push eklentisi + google-services.json) henüz bağlı değildir; token kaydı /v1/push/token ile yapılabilir.
 */
import { createSign } from "node:crypto";
import type { Db } from "./db.js";

export interface PushMsg { token: string; title: string; body: string; link?: string | null }
export type Transport = (m: PushMsg) => Promise<"ok" | "unregistered" | "error">;
export const fcmConfigured = () => process.env.FCM_ENABLED === "1" && !!process.env.FCM_SA_JSON;

let cache: { tok: string; exp: number } | null = null;
const b64u = (x: Buffer | string) => Buffer.from(x).toString("base64url");
async function accessToken(nowMs: number): Promise<{ tok: string; project: string }> {
  const sa = JSON.parse(process.env.FCM_SA_JSON as string); if (cache && cache.exp > nowMs + 60_000) return { tok: cache.tok, project: sa.project_id };
  const iat = Math.floor(nowMs / 1000), head = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" })), claim = b64u(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat, exp: iat + 3600 }));
  const sig = createSign("RSA-SHA256").update(`${head}.${claim}`).sign(sa.private_key).toString("base64url");
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${head}.${claim}.${sig}` });
  if (!r.ok) throw new Error(`fcm_oauth_${r.status}`); const j: any = await r.json(); cache = { tok: j.access_token, exp: nowMs + (j.expires_in ?? 3600) * 1000 }; return { tok: cache.tok, project: sa.project_id };
}
/** Gerçek taşıyıcı: FCM v1 messages:send. */
export const fcmTransport: Transport = async (m) => {
  const { tok, project } = await accessToken(Date.now());
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${project}/messages:send`, { method: "POST", headers: { authorization: `Bearer ${tok}`, "content-type": "application/json" }, body: JSON.stringify({ message: { token: m.token, notification: { title: m.title, body: m.body }, data: m.link ? { link: m.link } : {}, android: { priority: "HIGH" } } }) });
  if (r.ok) return "ok"; const t = await r.text(); return r.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/.test(t) ? "unregistered" : "error";
};
/** Kuyruktaki 'queued' kayıtları gönderir. Yapılandırma yoksa (ve sahte taşıyıcı verilmemişse) hiçbir şey yapmaz. Dönüş: gönderilen sayısı. */
export async function flushPush(db: Db, limit = 50, transport?: Transport): Promise<{ sent: number; failed: number }> {
  const tr = transport ?? (fcmConfigured() ? fcmTransport : null); if (!tr) return { sent: 0, failed: 0 }; let sent = 0, failed = 0;
  const rows = (await db.query<any>("select id, user_id, title, body, link from push_outbox where status='queued' order by id limit $1", [limit])).rows;
  for (const o of rows) {
    const toks = (await db.query<any>("select token from push_tokens where user_id=$1", [o.user_id])).rows; let ok = false;
    for (const t of toks) { try { const r = await tr({ token: t.token, title: o.title, body: o.body, link: o.link }); if (r === "ok") ok = true; else if (r === "unregistered") await db.query("delete from push_tokens where token=$1", [t.token]); } catch { /* sonraki deneme */ } }
    await db.query("update push_outbox set status=$2 where id=$1", [o.id, ok ? "sent" : "failed"]); ok ? sent++ : failed++;
  }
  return { sent, failed };
}
