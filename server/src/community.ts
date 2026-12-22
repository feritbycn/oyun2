/**
 * Aşama 11: kimlik doğrulamalı, kalıcı (PostgreSQL) sohbet kanalları, moderasyon, çeviri sağlayıcı katmanı, arkadaşlık, push kuyruğu.
 * Taşıma: HTTP + kısa aralıklı sorgulama (WebSocket değil). Eski anonim /chat WebSocket odaları değişmeden duruyor (belge: eksikler).
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import crypto from "node:crypto";
import type { Db } from "./db.js";
import { COUNTRY_CODES, LANGS, detectLang, moderate } from "./moderation.js";
import { prevWeek, weekId } from "./weekly.js";

/** Çeviri sağlayıcı sözleşmesi. Yapılandırma yoksa SAĞLAYICI YOKTUR: sahte çeviri üretilmez. `mock` yalnız testte elle enjekte edilir. */
export interface TranslateProvider { name: string; real: boolean; translate(text: string, from: string, to: string, timeoutMs: number): Promise<string> }
/** Genel HTTP sağlayıcı (LibreTranslate uyumlu). Ortam: TRANSLATE_URL (+ TRANSLATE_KEY). Maliyet: istek başına kaynak metin; önbellek+hız sınırı sunucuda. */
export function httpProviderFromEnv(env = process.env): TranslateProvider | null {
  const url = env.TRANSLATE_URL; if (!url) return null; const key = env.TRANSLATE_KEY;
  return { name: "http", real: true, async translate(text, from, to, timeoutMs) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), timeoutMs);
    try { const r = await fetch(url, { method: "POST", signal: ac.signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ q: text, source: from === "und" ? "auto" : from, target: to, format: "text", api_key: key }) });
      if (!r.ok) throw new Error("provider " + r.status); const j: any = await r.json(); if (typeof j.translatedText !== "string") throw new Error("bad response"); return j.translatedText; } finally { clearTimeout(t); }
  } };
}

class HttpErr extends Error { constructor(public code: number, msg: string, public extra?: object) { super(msg); } }
const MUTE_AUTO_MIN = 10, STRIKE_LIMIT = 5, REPORT_HIDE = 3, RETAIN_DAYS = 30, DM_RETAIN_DAYS = 90, ONLINE_MS = 120_000;
export const PUSH_KINDS = ["friend", "clan_invite", "war", "tender", "sale", "loan", "task", "event", "rent", "salary", "debt", "guarantee", "stock", "labor", "production", "review", "clan", "rank", "sponsor", "upgrade"] as const;

export async function communityRoutes(app: FastifyInstance, now: () => number, rateScale = 1, provider: TranslateProvider | null = httpProviderFromEnv()) {
  const db: Db = app.db, pre = { preHandler: app.authUser }, adm = { preHandler: app.authAdmin };
  const uidOf = (req: any) => (req.user as { sub: string }).sub;
  const lim = (max: number) => ({ config: { rateLimit: { max: max * rateScale, timeWindow: "1 minute" } } });
  const guard = (fn: (req: any, rep: any) => Promise<any>) => async (req: any, rep: any) => { try { return await fn(req, rep); } catch (e) { if (e instanceof HttpErr) return rep.code(e.code).send({ error: e.message, ...(e.extra ?? {}) }); throw e; } };
  const audit = (actor: string, action: string, target: string | null, detail: unknown = {}) => db.query("insert into cm_audit(actor, action, target, detail) values ($1,$2,$3,$4)", [actor, action, target, JSON.stringify(detail)]);
  const iso = (ms: number) => new Date(ms).toISOString();
  const pair = (a: string, b: string) => (a < b ? [a, b] : [b, a]);

  const me = async (uid: string) => { const u = (await db.query<any>("select u.id, coalesce(u.display_name, u.username, 'Patron') as name, u.chat_country, u.ui_lang, u.show_online, u.last_seen, u.is_test, cm.clan_id, c.tag from users u left join clan_members cm on cm.user_id=u.id left join clans c on c.id=cm.clan_id where u.id=$1", [uid])).rows[0]; if (!u) throw new HttpErr(401, "Hesap yok"); return u; };
  const areFriends = async (a: string, b: string) => { const [x, y] = pair(a, b); return (await db.query("select 1 from friendships where user_a=$1 and user_b=$2 and status='accepted'", [x, y])).rows.length > 0; };
  const blockedEither = async (a: string, b: string) => (await db.query("select 1 from cm_blocks where (user_id=$1 and blocked_id=$2) or (user_id=$2 and blocked_id=$1)", [a, b])).rows.length > 0;

  /** Kanal yetkisi: okuma/yazma. global/ticaret herkes; ülke: okuma herkes, yazma yalnız seçili ülke; klan: üyelik; dm: kabul edilmiş arkadaş ve engel yok. */
  async function channelOf(uid: string, raw: string, write: boolean) {
    const u = await me(uid);
    if (raw === "global" || raw === "trade") return { ch: raw, u };
    if (raw.startsWith("country:")) { const cc = raw.slice(8).toUpperCase(); if (!COUNTRY_CODES.includes(cc)) throw new HttpErr(404, "Ülke kanalı yok"); if (write && u.chat_country !== cc) throw new HttpErr(403, "Yalnız seçtiğin ülkenin kanalına yazabilirsin"); return { ch: "country:" + cc, u }; }
    if (raw === "clan") { if (!u.clan_id) throw new HttpErr(403, "Klan kanalı için klan üyesi olmalısın"); return { ch: "clan:" + u.clan_id, u }; }
    if (raw.startsWith("dm:")) { const other = raw.slice(3); if (!/^[0-9a-f-]{36}$/.test(other) || other === uid) throw new HttpErr(404, "Kanal yok"); if (!(await areFriends(uid, other))) throw new HttpErr(403, "Özel mesaj yalnız arkadaşlarla"); if (await blockedEither(uid, other)) throw new HttpErr(403, "Bu oyuncuyla mesajlaşılamaz"); const [x, y] = pair(uid, other); return { ch: `dm:${x}:${y}`, u }; }
    throw new HttpErr(404, "Kanal yok");
  }
  const activeMute = async (uid: string) => (await db.query<{ until: string; reason: string }>("select until, reason from cm_mutes where user_id=$1 and until > $2", [uid, iso(now())])).rows[0];

  app.get("/v1/chat/rules", async () => ({ max: 250, rules: ["Saygılı ol; küfür/hakaret maskelenir ve ihlal sayılır.", "Bağlantı, reklam ve spam yasak.", "Telefon, e-posta, adres, yaş gibi kişisel bilgi paylaşma.", "Aynı mesajı tekrarlama; en az 1,5 sn ara bırak.", "Rahatsız edici mesajı raporla, kişiyi engelle.", `${STRIKE_LIMIT} ihlalde ${MUTE_AUTO_MIN} dk otomatik susturma; admin kararına itiraz edebilirsin.`], channels: ["global", "country:XX", "trade", "clan", "dm:<arkadaş>"], retention: { channelDays: RETAIN_DAYS, dmDays: DM_RETAIN_DAYS } }));

  app.put("/v1/community/prefs", pre, guard(async (req, rep) => {
    const b = z.object({ country: z.string().optional(), ui_lang: z.string().optional(), show_online: z.boolean().optional() }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz");
    if (b.data.country && !COUNTRY_CODES.includes(b.data.country.toUpperCase())) throw new HttpErr(400, "Ülke desteklenmiyor");
    if (b.data.ui_lang && !LANGS.includes(b.data.ui_lang)) throw new HttpErr(400, "Dil desteklenmiyor");
    const uid = uidOf(req); await db.query("update users set chat_country=coalesce($2, chat_country), ui_lang=coalesce($3, ui_lang), show_online=coalesce($4, show_online) where id=$1", [uid, b.data.country?.toUpperCase() ?? null, b.data.ui_lang ?? null, b.data.show_online ?? null]);
    return { ok: true };
  }));
  app.get("/v1/community/prefs", pre, guard(async (req) => { const u = await me(uidOf(req)); return { country: u.chat_country, ui_lang: u.ui_lang, show_online: u.show_online, clan: !!u.clan_id }; }));

  // ---- mesajlar ----
  const purge = async () => { await db.query("delete from cm_msgs where (channel not like 'dm:%' and created_at < $1) or (channel like 'dm:%' and created_at < $2)", [iso(now() - RETAIN_DAYS * 86400_000), iso(now() - DM_RETAIN_DAYS * 86400_000)]); };
  let lastPurge = 0;
  app.get("/v1/chat/:channel", pre, guard(async (req) => {
    const uid = uidOf(req), raw = decodeURIComponent((req.params as any).channel), { ch } = await channelOf(uid, raw, false);
    const q = z.object({ before: z.coerce.number().int().optional(), limit: z.coerce.number().int().min(1).max(50).default(30) }).parse(req.query);
    const rows = (await db.query<any>(`select m.id, m.user_id, m.name, m.clan_tag, m.text, m.lang, m.created_at from cm_msgs m where m.channel=$1 and not m.hidden and ($2::bigint is null or m.id < $2)
       and not exists (select 1 from cm_blocks b where b.user_id=$3 and b.blocked_id=m.user_id) order by m.id desc limit $4`, [ch, q.before ?? null, uid, q.limit])).rows;
    const crown = new Map((await db.query<{ user_id: string; rank: number }>("select user_id, rank from weekly_podium where week=$1 and rank <= 3", [prevWeek(weekId(now()))])).rows.map((r) => [r.user_id, r.rank]));   // geçen haftanın ilk 3'ü
    return { channel: raw, rows: rows.reverse().map((r) => ({ crown: crown.get(r.user_id) ?? null, id: Number(r.id), uid: r.user_id, name: r.name, clan: r.clan_tag, text: r.text, lang: r.lang, ts: new Date(r.created_at).getTime(), mine: r.user_id === uid })) };
  }));
  app.post("/v1/chat/:channel", { ...pre, ...lim(30) }, guard(async (req) => {
    const uid = uidOf(req), raw = decodeURIComponent((req.params as any).channel), b = z.object({ text: z.string().max(2000) }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz");
    const { ch, u } = await channelOf(uid, raw, true), t = now();
    if (u.is_test && false) throw new HttpErr(403, "x");
    const mu = await activeMute(uid); if (mu) throw new HttpErr(403, "Susturuldun", { until: mu.until, reason: mu.reason });
    const v = moderate(b.data.text);
    const strike = async (why: string) => {
      const n = (await db.query<{ chat_strikes: number }>("update users set chat_strikes = chat_strikes + 1 where id=$1 returning chat_strikes", [uid])).rows[0].chat_strikes;
      await audit("system", "strike", uid, { why, n });
      if (n >= STRIKE_LIMIT) { await db.query("insert into cm_mutes(user_id, until, reason, by_actor) values ($1,$2,$3,'system') on conflict (user_id) do update set until=excluded.until, reason=excluded.reason, by_actor='system', appeal=null, appeal_status=null", [uid, iso(t + MUTE_AUTO_MIN * 60_000), "Tekrarlayan kural ihlali"]); await db.query("update users set chat_strikes=0 where id=$1", [uid]); await audit("system", "auto_mute", uid, { minutes: MUTE_AUTO_MIN }); }
    };
    if (!v.ok) { if (v.reason !== "empty" && v.reason !== "long") await strike(v.reason); throw new HttpErr(422, v.error); }
    const recent = (await db.query<{ text: string; created_at: string }>("select text, created_at from cm_msgs where user_id=$1 order by id desc limit 5", [uid])).rows;
    if (recent[0] && t - new Date(recent[0].created_at).getTime() < 1500) throw new HttpErr(429, "Çok hızlı yazıyorsun");
    if (recent.filter((r) => t - new Date(r.created_at).getTime() < 10_000).length >= 5) throw new HttpErr(429, "Kısa sürede çok fazla mesaj");
    if (recent.slice(0, 3).some((r) => r.text === v.text)) { await strike("repeat"); throw new HttpErr(422, "Aynı mesajı tekrar gönderemezsin"); }
    if (v.masked) await strike("profanity");
    const id = Number((await db.query<{ id: string }>("insert into cm_msgs(channel, user_id, name, clan_tag, text, lang, created_at) values ($1,$2,$3,$4,$5,$6,$7) returning id", [ch, uid, u.name, u.tag ?? null, v.text, detectLang(v.text), iso(t)])).rows[0].id);
    if (t - lastPurge > 3600_000) { lastPurge = t; await purge(); }
    return { ok: true, id, masked: v.masked };
  }));

  // ---- rapor / engel / itiraz ----
  app.post("/v1/chat/report", { ...pre, ...lim(10) }, guard(async (req) => {
    const b = z.object({ msg_id: z.number().int(), reason: z.string().trim().min(2).max(100) }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz");
    const uid = uidOf(req), m = (await db.query<any>("select id, user_id, channel from cm_msgs where id=$1", [b.data.msg_id])).rows[0]; if (!m) throw new HttpErr(404, "Mesaj yok"); if (m.user_id === uid) throw new HttpErr(422, "Kendi mesajını raporlayamazsın");
    if (m.channel.startsWith("dm:") && !m.channel.includes(uid)) throw new HttpErr(403, "Yetkisiz");
    await db.query("insert into cm_reports(msg_id, reporter, reason) values ($1,$2,$3) on conflict (msg_id, reporter) do nothing", [m.id, uid, b.data.reason]);
    const n = Number((await db.query<{ n: string }>("select count(*) n from cm_reports where msg_id=$1", [m.id])).rows[0].n);
    if (n >= REPORT_HIDE) { await db.query("update cm_msgs set hidden=true where id=$1", [m.id]); await audit("system", "auto_hide", String(m.id), { reports: n }); }   // gizler; ceza vermez, admin inceler
    return { ok: true, hidden: n >= REPORT_HIDE };
  }));
  app.post("/v1/chat/block", pre, guard(async (req) => {
    const b = z.object({ user_id: z.string().uuid() }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz"); const uid = uidOf(req); if (b.data.user_id === uid) throw new HttpErr(422, "Kendini engelleyemezsin");
    await db.query("insert into cm_blocks(user_id, blocked_id) values ($1,$2) on conflict do nothing", [uid, b.data.user_id]);
    const [x, y] = pair(uid, b.data.user_id); await db.query("delete from friendships where user_a=$1 and user_b=$2", [x, y]); return { ok: true };
  }));
  app.delete("/v1/chat/block/:id", pre, guard(async (req) => { await db.query("delete from cm_blocks where user_id=$1 and blocked_id=$2", [uidOf(req), (req.params as any).id]); return { ok: true }; }));
  app.get("/v1/chat/blocks", pre, guard(async (req) => ({ rows: (await db.query("select b.blocked_id as id, coalesce(u.display_name,u.username,'Patron') as name from cm_blocks b join users u on u.id=b.blocked_id where b.user_id=$1", [uidOf(req)])).rows })));
  app.get("/v1/chat/mute", pre, guard(async (req) => ({ mute: (await db.query("select until, reason, appeal, appeal_status from cm_mutes where user_id=$1 and until > $2", [uidOf(req), iso(now())])).rows[0] ?? null })));
  app.post("/v1/chat/appeal", { ...pre, ...lim(3) }, guard(async (req) => {
    const b = z.object({ text: z.string().trim().min(5).max(300) }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "5–300 karakter yaz"); const uid = uidOf(req);
    const r = await db.query("update cm_mutes set appeal=$2, appeal_status='open' where user_id=$1 and until > $3 returning user_id", [uid, b.data.text, iso(now())]); if (!r.rows.length) throw new HttpErr(404, "Aktif susturma yok");
    await audit(uid, "appeal", uid, { text: b.data.text }); return { ok: true };
  }));

  // ---- çeviri ----
  const lastTr = new Map<string, number[]>();
  app.get("/v1/translate/status", pre, async () => ({ available: !!provider, provider: provider?.name ?? null, real: provider?.real ?? false, languages: LANGS, note: provider ? undefined : "Çeviri geçici olarak kullanılamıyor" }));
  app.post("/v1/chat/translate", { ...pre, ...lim(20) }, guard(async (req) => {
    const b = z.object({ msg_id: z.number().int(), target: z.string().optional(), consent: z.boolean().optional() }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz");
    const uid = uidOf(req), u = await me(uid), target = b.data.target ?? u.ui_lang ?? "tr"; if (!LANGS.includes(target)) throw new HttpErr(400, "Dil desteklenmiyor");
    const m = (await db.query<any>("select id, channel, text, lang from cm_msgs where id=$1 and not hidden", [b.data.msg_id])).rows[0]; if (!m) throw new HttpErr(404, "Mesaj yok");
    await channelOf(uid, m.channel.startsWith("clan:") ? "clan" : m.channel.startsWith("dm:") ? "dm:" + m.channel.split(":").slice(1).find((x: string) => x !== uid) : m.channel, false);
    const orig = { text: m.text, lang: m.lang };
    if (m.lang === target) throw new HttpErr(422, "Mesaj zaten bu dilde", { original: orig });
    if (m.channel.startsWith("dm:") && !b.data.consent) throw new HttpErr(422, "Özel mesajı dış servise göndermek için onay gerekir", { needs_consent: true, original: orig });
    if (!provider) throw new HttpErr(503, "Çeviri geçici olarak kullanılamıyor", { original: orig });
    const hash = crypto.createHash("sha256").update(m.text).digest("hex"), hit = (await db.query<{ out: string; provider: string }>("select out, provider from cm_translations where hash=$1 and lang=$2", [hash, target])).rows[0];
    if (hit) return { original: orig, translated: hit.out, target, provider: hit.provider, cached: true, note: "Çevrilmiş mesaj" };
    const t = now(), w = (lastTr.get(uid) ?? []).filter((x) => t - x < 60_000); if (w.length >= 20) throw new HttpErr(429, "Çeviri limiti"); w.push(t); lastTr.set(uid, w);
    let out: string; try { out = await provider.translate(m.text, m.lang ?? "und", target, 4000); } catch { throw new HttpErr(503, "Çeviri geçici olarak kullanılamıyor", { original: orig }); }
    const v = moderate(out); if (!v.ok) { if (v.reason === "url" || v.reason === "pii" || v.reason === "child") throw new HttpErr(422, "Çeviri güvenlik denetiminden geçmedi", { original: orig }); out = ""; }
    const safe = v.ok ? v.text : out; if (!safe) throw new HttpErr(422, "Çeviri güvenlik denetiminden geçmedi", { original: orig });
    await db.query("insert into cm_translations(hash, lang, out, provider) values ($1,$2,$3,$4) on conflict do nothing", [hash, target, safe, provider.name]);
    return { original: orig, translated: safe, target, provider: provider.name, cached: false, note: "Çevrilmiş mesaj" };
  }));

  // ---- arkadaşlık ----
  const online = (r: any) => r.show_online && Date.now() - new Date(r.last_seen).getTime() < ONLINE_MS;
  const card = (r: any, myFriend: boolean) => ({ id: r.id, name: r.name, clan: r.tag ?? null, country: r.chat_country ?? null, online: myFriend && r.show_online ? online(r) : undefined, last_seen: myFriend && r.show_online ? new Date(r.last_seen).getTime() : undefined });
  app.get("/v1/players/search", { ...pre, ...lim(20) }, guard(async (req) => {
    const q = String((req.query as any).q ?? "").trim().slice(0, 20); if (q.length < 2) throw new HttpErr(400, "En az 2 karakter");
    const rows = (await db.query<any>(`select u.id, coalesce(u.display_name,u.username,'Patron') name, u.chat_country, u.show_online, u.last_seen, c.tag from users u left join clan_members cm on cm.user_id=u.id left join clans c on c.id=cm.clan_id
       where u.id<>$3 and not u.is_test and (upper(u.player_code)=upper($1) or lower(coalesce(u.display_name,u.username,'')) like lower($2)) and not exists (select 1 from cm_blocks b where b.user_id=u.id and b.blocked_id=$3) limit 10`, [q, q.replace(/[%_]/g, "") + "%", uidOf(req)])).rows;
    return { rows: rows.map((r) => card(r, false)) };
  }));
  app.get("/v1/friends", pre, guard(async (req) => {
    const uid = uidOf(req);
    const rows = (await db.query<any>(`select f.status, f.requested_by, case when f.user_a=$1 then f.user_b else f.user_a end as other from friendships f where (f.user_a=$1 or f.user_b=$1) and f.status in ('accepted','pending')`, [uid])).rows;
    const out: any = { friends: [], incoming: [], outgoing: [] };
    for (const r of rows) { const u = (await db.query<any>("select u.id, coalesce(u.display_name,u.username,'Patron') name, u.chat_country, u.show_online, u.last_seen, c.tag from users u left join clan_members cm on cm.user_id=u.id left join clans c on c.id=cm.clan_id where u.id=$1", [r.other])).rows[0]; if (!u) continue;
      if (r.status === "accepted") out.friends.push(card(u, true)); else (r.requested_by === uid ? out.outgoing : out.incoming).push(card(u, false)); }
    return out;
  }));
  app.post("/v1/friends/request", { ...pre, ...lim(15) }, guard(async (req) => {
    const b = z.object({ user_id: z.string().uuid().optional(), code: z.string().max(12).optional() }).safeParse(req.body); if (!b.success || (!b.data.user_id && !b.data.code)) throw new HttpErr(400, "Oyuncu seç veya kod gir");
    const uid = uidOf(req); const target = b.data.user_id ?? (await db.query<{ id: string }>("select id from users where upper(player_code)=upper($1)", [b.data.code!])).rows[0]?.id; if (!target) throw new HttpErr(404, "Oyuncu bulunamadı");
    if (target === uid) throw new HttpErr(422, "Kendine istek gönderemezsin"); if (await blockedEither(uid, target)) throw new HttpErr(403, "Bu oyuncuya istek gönderilemez");
    const open = Number((await db.query<{ n: string }>("select count(*) n from friendships where requested_by=$1 and status='pending'", [uid])).rows[0].n); if (open >= 30) throw new HttpErr(429, "En çok 30 bekleyen istek");
    const [x, y] = pair(uid, target), ex = (await db.query<any>("select status, requested_by from friendships where user_a=$1 and user_b=$2", [x, y])).rows[0];
    if (ex?.status === "accepted") throw new HttpErr(409, "Zaten arkadaşsınız");
    if (ex?.status === "pending") { if (ex.requested_by === uid) throw new HttpErr(409, "İstek zaten gönderildi"); await db.query("update friendships set status='accepted', accepted_at=now() where user_a=$1 and user_b=$2", [x, y]); return { ok: true, accepted: true }; }
    await db.query("insert into friendships(user_a, user_b, status, requested_by) values ($1,$2,'pending',$3)", [x, y, uid]);
    const nm = (await me(uid)).name; await db.query("insert into notifications(user_id, kind, payload) values ($1,'friend_request',$2)", [target, JSON.stringify({ from: uid, name: nm })]);
    await enqueuePush(db, target, "friend", "Arkadaş isteği", `${nm} sana arkadaşlık isteği gönderdi`, "friend:" + uid, now(), "patronlar://friends");
    return { ok: true };
  }));
  app.post("/v1/friends/:id/:decision", pre, guard(async (req) => {
    const { id, decision } = req.params as any, uid = uidOf(req); if (!["accept", "reject"].includes(decision)) throw new HttpErr(404, "Yok"); const [x, y] = pair(uid, id);
    const r = await db.query("select requested_by from friendships where user_a=$1 and user_b=$2 and status='pending'", [x, y]); if (!r.rows.length || (r.rows[0] as any).requested_by === uid) throw new HttpErr(404, "Bekleyen istek yok");
    if (decision === "accept") await db.query("update friendships set status='accepted', accepted_at=now() where user_a=$1 and user_b=$2", [x, y]); else await db.query("delete from friendships where user_a=$1 and user_b=$2", [x, y]); return { ok: true };
  }));
  app.delete("/v1/friends/:id", pre, guard(async (req) => { const [x, y] = pair(uidOf(req), (req.params as any).id); await db.query("delete from friendships where user_a=$1 and user_b=$2", [x, y]); return { ok: true }; }));

  // ---- push kuyruğu (sağlayıcı yoksa GERÇEK bildirim gönderilmez; durum 'no_provider') ----
  app.get("/v1/push/status", pre, guard(async () => ({ provider: "fcm", configured: process.env.FCM_ENABLED === "1" && !!process.env.FCM_SA_JSON, client_wired: false, note: "Yapılandırma yoksa bildirimler yalnız uygulama içinde görünür; anlık (push) gönderilmez." })));
  app.post("/v1/push/token", pre, guard(async (req) => { const b = z.object({ token: z.string().min(20).max(400), platform: z.enum(["android", "ios", "web"]) }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz"); await db.query("insert into push_tokens(token, user_id, platform) values ($1,$2,$3) on conflict (token) do update set user_id=excluded.user_id, platform=excluded.platform", [b.data.token, uidOf(req), b.data.platform]); return { ok: true }; }));
  app.delete("/v1/push/token", pre, guard(async (req) => { const b = z.object({ token: z.string() }).safeParse(req.body); if (b.success) await db.query("delete from push_tokens where token=$1 and user_id=$2", [b.data.token, uidOf(req)]); return { ok: true }; }));
  app.get("/v1/push/prefs", pre, guard(async (req) => { const p = (await db.query<any>("select kinds, marketing, quiet_start, quiet_end, tz_min from push_prefs where user_id=$1", [uidOf(req)])).rows[0]; return { prefs: p ?? { kinds: {}, marketing: false, quiet_start: null, quiet_end: null, tz_min: 180 }, kinds: PUSH_KINDS, provider: process.env.FCM_ENABLED === "1" ? "fcm" : null }; }));
  app.put("/v1/push/prefs", pre, guard(async (req) => {
    const b = z.object({ kinds: z.record(z.string(), z.boolean()).optional(), marketing: z.boolean().optional(), quiet_start: z.number().int().min(0).max(23).nullable().optional(), quiet_end: z.number().int().min(0).max(23).nullable().optional(), tz_min: z.number().int().min(-720).max(840).optional() }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz");
    const uid = uidOf(req); await db.query("insert into push_prefs(user_id) values ($1) on conflict do nothing", [uid]);
    await db.query("update push_prefs set kinds=coalesce($2::jsonb, kinds), marketing=coalesce($3, marketing), quiet_start=case when $4 then $5 else quiet_start end, quiet_end=case when $4 then $6 else quiet_end end, tz_min=coalesce($7, tz_min) where user_id=$1", [uid, b.data.kinds ? JSON.stringify(b.data.kinds) : null, b.data.marketing ?? null, b.data.quiet_start !== undefined || b.data.quiet_end !== undefined, b.data.quiet_start ?? null, b.data.quiet_end ?? null, b.data.tz_min ?? null]); return { ok: true };
  }));

  // ---- yönetim ----
  app.get("/admin/chat/reports", adm, async () => ({ rows: (await db.query(`select r.id, r.msg_id, r.reason, r.status, r.created_at, m.text, m.user_id, m.name, m.hidden, (select count(*) from cm_reports x where x.msg_id=r.msg_id) as total from cm_reports r join cm_msgs m on m.id=r.msg_id order by r.id desc limit 100`)).rows }));
  app.post("/admin/chat/mute", adm, guard(async (req) => { const b = z.object({ user_id: z.string().uuid(), minutes: z.number().int().min(1).max(60 * 24 * 30), reason: z.string().min(2).max(200) }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz");
    await db.query("insert into cm_mutes(user_id, until, reason, by_actor) values ($1,$2,$3,'admin') on conflict (user_id) do update set until=excluded.until, reason=excluded.reason, by_actor='admin', appeal=null, appeal_status=null", [b.data.user_id, iso(now() + b.data.minutes * 60_000), b.data.reason]); await audit("admin", "mute", b.data.user_id, b.data); return { ok: true }; }));
  app.post("/admin/chat/unmute", adm, guard(async (req) => { const b = z.object({ user_id: z.string().uuid() }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz"); await db.query("delete from cm_mutes where user_id=$1", [b.data.user_id]); await audit("admin", "unmute", b.data.user_id); return { ok: true }; }));
  app.delete("/admin/chat/msg/:id", adm, guard(async (req) => { await db.query("update cm_msgs set hidden=true where id=$1", [(req.params as any).id]); await db.query("update cm_reports set status='actioned' where msg_id=$1", [(req.params as any).id]); await audit("admin", "hide_msg", (req.params as any).id); return { ok: true }; }));
  app.get("/admin/chat/appeals", adm, async () => ({ rows: (await db.query("select user_id, until, reason, appeal, appeal_status from cm_mutes where appeal is not null order by created_at desc limit 100")).rows }));
  app.post("/admin/chat/appeals/:uid/:decision", adm, guard(async (req) => { const { uid, decision } = req.params as any; if (decision === "accept") await db.query("delete from cm_mutes where user_id=$1", [uid]); else await db.query("update cm_mutes set appeal_status='rejected' where user_id=$1", [uid]); await audit("admin", "appeal_" + decision, uid); return { ok: true }; }));
  app.get("/admin/chat/audit", adm, async () => ({ rows: (await db.query("select * from cm_audit order by id desc limit 200")).rows }));
  app.get("/admin/push/outbox", adm, async () => ({ rows: (await db.query("select id, user_id, kind, status, dedup, created_at from push_outbox order by id desc limit 100")).rows }));
}

/** Push kuyruğa alır: tercihler, sessiz saat (kullanıcı saat dilimi), pazarlama opt-in, tekrar (dedup). FCM yapılandırması yoksa durum 'no_provider' (gönderilmedi). */
export async function enqueuePush(db: Db, uid: string, kind: string, title: string, body: string, dedup: string, nowMs: number, link?: string): Promise<string> {
  const p = (await db.query<any>("select kinds, marketing, quiet_start, quiet_end, tz_min from push_prefs where user_id=$1", [uid])).rows[0];
  const pref = p?.kinds?.[kind]; if (pref === false) return "off"; if (kind === "marketing" && !p?.marketing) return "off";
  const hasTok = (await db.query("select 1 from push_tokens where user_id=$1 limit 1", [uid])).rows.length > 0; if (!hasTok) return "no_token";
  let status = process.env.FCM_ENABLED === "1" ? "queued" : "no_provider";
  if (p?.quiet_start != null && p?.quiet_end != null) { const h = new Date(nowMs + (p.tz_min ?? 180) * 60_000).getUTCHours(), a = p.quiet_start, b = p.quiet_end; if (a <= b ? h >= a && h < b : h >= a || h < b) status = "quiet"; }
  const r = await db.query("insert into push_outbox(user_id, kind, title, body, link, dedup, status) values ($1,$2,$3,$4,$5,$6,$7) on conflict (user_id, dedup) do nothing returning id", [uid, kind, title.slice(0, 60), body.slice(0, 160), link ?? null, dedup, status]);
  return r.rows.length ? status : "dup";
}
