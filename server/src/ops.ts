/** Aşama 15: yönetim rolleri/yetki, hediye kodları, geri bildirim, analitik, hesap dışa aktarma/silme, bakım ve sürüm denetimi. */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import crypto from "node:crypto";
import * as E from "../../mobile-app/src/engine/economy";
import { SECTORS } from "../../mobile-app/src/engine/data";
import { upcomingEvents, EVENT_KINDS } from "../../mobile-app/src/engine/life";
import type { GameState } from "../../mobile-app/src/engine/types";
import type { Db } from "./db.js";
import { creditGameState } from "./game.js";
import { weekId, weekRange, DAY } from "./weekly.js";

export type Role = "super" | "economy" | "adsponsor" | "moderator" | "support" | "readonly";
export const ROLES: Role[] = ["super", "economy", "adsponsor", "moderator", "support", "readonly"];
/** En az yetki: her rol yalnız kendi alanlarında yazabilir; okuma izinleri ayrı. Hassas alanlar (yöneticiler, hediye kodları) yalnız super/economy okur. */
const WRITE: Record<Role, RegExp[]> = {
  super: [/^\/admin\//],
  economy: [/^\/admin\/(economy|balance|bank|market|weekly|cw|gifts|players\/[^/]+\/(grant|test)|users\/[^/]+\/(economy-reset|test))/],
  adsponsor: [/^\/admin\/(campaigns|sponsors)/],
  moderator: [/^\/admin\/(chat|players\/[^/]+\/(ban|unflag))/],
  support: [/^\/admin\/feedback/],
  readonly: [],
};
const SENSITIVE_READ = /^\/admin\/(admins|gifts|app-config)/;
const READ: Record<Role, RegExp[]> = {
  super: [/^\/admin\//], economy: [/^\/admin\//], readonly: [/^\/admin\//],
  adsponsor: [/^\/admin\/(campaigns|sponsors|stats|analytics|health)/], moderator: [/^\/admin\/(chat|players|suspicious|risk|stats)/], support: [/^\/admin\/(players|ledger|game-ledger|risk|feedback|suspicious)/],
};
export function can(role: Role, method: string, path: string): boolean {
  if (method === "GET") return READ[role].some((r) => r.test(path)) && (!SENSITIVE_READ.test(path) || role === "super" || (role === "economy" && !/admins|app-config/.test(path)));
  return WRITE[role].some((r) => r.test(path));
}
export const hashPw = (pw: string) => { const salt = crypto.randomBytes(16).toString("hex"); return `${salt}:${crypto.scryptSync(pw, salt, 32).toString("hex")}`; };
export const checkPw = (pw: string, h: string) => { const [salt, hex] = h.split(":"); if (!salt || !hex) return false; const a = crypto.scryptSync(pw, salt, 32), b = Buffer.from(hex, "hex"); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const semver = (v: string) => v.split(".").map((x) => parseInt(x, 10) || 0);
export const cmpVer = (a: string, b: string) => { const x = semver(a), y = semver(b); for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0); return 0; };
export const GIFT_LIMITS = { money: 100_000, gold: 100, superOverMoney: 20_000, superOverGold: 30 };

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const b32 = (buf: Buffer) => { let bits = 0, v = 0, o = ""; for (const x of buf) { v = (v << 8) | x; bits += 8; while (bits >= 5) { o += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits > 0) o += B32[(v << (5 - bits)) & 31]; return o; };
const unb32 = (s: string) => { let bits = 0, v = 0; const out: number[] = []; for (const c of s) { const i = B32.indexOf(c); if (i < 0) continue; v = (v << 5) | i; bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(out); };
export const totp = (secret: string, tMs: number) => { const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(Math.floor(tMs / 30000))); const h = crypto.createHmac("sha1", unb32(secret)).update(c).digest(); const o = h[19] & 15; return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1_000_000).padStart(6, "0"); };
export const totpOk = (secret: string, code: string, tMs: number) => /^\d{6}$/.test(code) && [-1, 0, 1].some((d) => totp(secret, tMs + d * 30000) === code);

class HttpErr extends Error { constructor(public code: number, msg: string, public extra?: object) { super(msg); } }
export const FAQ = [
  { q: "Para nasıl kazanılır?", a: "İşletmeler net kâr üretir; kâr kasana otomatik akar. Maaş, kira ve giderleri düşünmeyi unutma." },
  { q: "Çevrimdışıyken ne olur?", a: "En fazla 8 saatlik kazanç işlenir; açılışta rapor görürsün." },
  { q: "Reklam izlemek zorunlu mu?", a: "Hayır. Ödüllü reklam isteğe bağlıdır ve günde en fazla 6 kez." },
  { q: "Haftalık sıralama nasıl çalışır?", a: "Pazartesi 00:00 UTC'de başlar; yalnız doğrulanmış net kâr, görev ve hedeflerden puan alırsın." },
  { q: "Hesabımı silebilir miyim?", a: "Evet: Destek → Hesap ve veri bölümünden verini indirebilir veya hesabını silebilirsin." },
];

export async function opsRoutes(app: FastifyInstance, now: () => number, rateScale = 1) {
  const db: Db = app.db, pre = { preHandler: app.authUser }, adm = { preHandler: app.authAdmin };
  const uidOf = (req: any) => (req.user as { sub: string }).sub; const lim = (max: number) => ({ config: { rateLimit: { max: max * rateScale, timeWindow: "1 minute" } } });
  const guard = (fn: (req: any, rep: any) => Promise<any>) => async (req: any, rep: any) => { try { return await fn(req, rep); } catch (e) { if (e instanceof HttpErr) return rep.code(e.code).send({ error: e.message, ...(e.extra ?? {}) }); throw e; } };
  const roleOf = (req: any): Role => ((req.user as any).arole ?? "super") as Role;
  const iso = (ms: number) => new Date(ms).toISOString();

  // ---- yöneticiler (yalnız super) ----
  app.get("/admin/admins", adm, async () => ({ roles: ROLES, rows: (await db.query("select id, username, role, active, created_at from admin_users order by id")).rows }));
  app.post("/admin/admins", adm, guard(async (req) => { const b = z.object({ username: z.string().min(3).max(30).regex(/^[\w.-]+$/), password: z.string().min(10).max(100), role: z.enum(["super", "economy", "adsponsor", "moderator", "support", "readonly"]) }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Kullanıcı adı 3–30, parola ≥10 karakter");
    try { await db.query("insert into admin_users(username, role, pass_hash) values ($1,$2,$3)", [b.data.username, b.data.role, hashPw(b.data.password)]); } catch { throw new HttpErr(409, "Bu kullanıcı adı var"); } return { ok: true }; }));
  app.put("/admin/admins/:id", adm, guard(async (req) => { const b = z.object({ active: z.boolean().optional(), role: z.enum(["super", "economy", "adsponsor", "moderator", "support", "readonly"]).optional() }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz");
    await db.query("update admin_users set active=coalesce($2, active), role=coalesce($3, role) where id=$1", [Number((req.params as any).id), b.data.active ?? null, b.data.role ?? null]); return { ok: true }; }));
  // 2FA: yalnız rollü yönetici hesapları için (önyükleme parolası 2FA'sızdır; üretimde yalnız ilk kurulumda kullan).
  app.post("/admin/2fa/setup", adm, guard(async (req) => { const n = (req.user as any).name; if (!n) throw new HttpErr(400, "2FA yalnız rollü yönetici hesabı için"); const sec = b32(crypto.randomBytes(20));
    await db.query("update admin_users set totp_secret=$2, totp_enabled=false where username=$1", [n, sec]); return { secret: sec, otpauth: `otpauth://totp/PatronlarSavasi:${encodeURIComponent(n)}?secret=${sec}&issuer=PatronlarSavasi` }; }));
  app.post("/admin/2fa/enable", adm, guard(async (req) => { const n = (req.user as any).name, b = z.object({ otp: z.string() }).safeParse(req.body); if (!n || !b.success) throw new HttpErr(400, "Geçersiz");
    const r = (await db.query<any>("select totp_secret from admin_users where username=$1", [n])).rows[0]; if (!r?.totp_secret || !totpOk(r.totp_secret, b.data.otp, now())) throw new HttpErr(400, "Kod yanlış"); await db.query("update admin_users set totp_enabled=true where username=$1", [n]); return { ok: true }; }));
  app.get("/admin/whoami", adm, async (req) => ({ role: roleOf(req), name: (req.user as any).name ?? "bootstrap" }));

  // ---- hediye kodları ----
  const code = () => crypto.randomBytes(6).toString("base64url").replace(/[-_]/g, "X").toUpperCase().slice(0, 10);
  app.post("/admin/gifts", adm, guard(async (req) => {
    const b = z.object({ money: z.number().min(0).max(GIFT_LIMITS.money).default(0), gold: z.number().int().min(0).max(GIFT_LIMITS.gold).default(0), max_uses: z.number().int().min(1).max(10000), expires_at: z.string().datetime(), note: z.string().max(200).optional(), code: z.string().regex(/^[A-Z0-9]{6,16}$/).optional() }).safeParse(req.body);
    if (!b.success) throw new HttpErr(400, `Para ≤ ${GIFT_LIMITS.money}, altın ≤ ${GIFT_LIMITS.gold}, kullanım 1–10000, geçerli tarih`); const d = b.data; if (d.money + d.gold === 0) throw new HttpErr(400, "Boş kod olmaz"); if (Date.parse(d.expires_at) <= now()) throw new HttpErr(400, "Son kullanma tarihi geçmiş");
    if ((d.money > GIFT_LIMITS.superOverMoney || d.gold > GIFT_LIMITS.superOverGold || d.money * d.max_uses > 1e6) && roleOf(req) !== "super") throw new HttpErr(403, "Hassas işlem: büyük hediye kodunu yalnız super admin oluşturabilir");     // onay kuralı
    const c = d.code ?? code(); try { await db.query("insert into gift_codes(code, money, gold, max_uses, expires_at, note, created_by) values ($1,$2,$3,$4,$5,$6,$7)", [c, d.money, d.gold, d.max_uses, d.expires_at, d.note ?? null, (req.user as any).name ?? "bootstrap"]); } catch { throw new HttpErr(409, "Kod zaten var"); } return { code: c };
  }));
  app.get("/admin/gifts", adm, async () => ({ rows: (await db.query("select code, money::text, gold, max_uses, used, expires_at, active, note, created_by from gift_codes order by created_at desc limit 200")).rows }));
  app.post("/admin/gifts/:code/deactivate", adm, async (req) => { await db.query("update gift_codes set active=false where code=$1", [(req.params as any).code]); return { ok: true }; });
  /** Kullanıcı: kod tek kullanım/hesap, kota ve süre sunucuda, defter + sıralama dışı (core sayacı değişmez). */
  app.post("/v1/gift/redeem", { ...pre, ...lim(5) }, guard(async (req) => {
    const b = z.object({ code: z.string().min(4).max(20) }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz kod"); const uid = uidOf(req), c = b.data.code.trim().toUpperCase();
    return db.tx(async (t) => {
      const g = (await t.query<any>("select * from gift_codes where code=$1 for update", [c])).rows[0]; if (!g || !g.active) throw new HttpErr(404, "Kod geçersiz"); if (new Date(g.expires_at).getTime() <= now()) throw new HttpErr(410, "Kodun süresi dolmuş"); if (g.used >= g.max_uses) throw new HttpErr(410, "Kod kotası dolmuş");
      if ((await t.query("select 1 from gift_redemptions where code=$1 and user_id=$2", [c, uid])).rows.length) throw new HttpErr(409, "Bu kodu zaten kullandın");
      const ok = await creditGameState(t, uid, now(), "gift", "gift_code", `gift:${c}:${uid}`, (s) => { const n = structuredClone(s); n.money = Math.round((n.money + Number(g.money)) * 100) / 100; n.diamonds += g.gold; return n; }); if (!ok) throw new HttpErr(404, "Oyun durumu yok");
      await t.query("insert into gift_redemptions(code, user_id, at) values ($1,$2,$3)", [c, uid, iso(now())]); await t.query("update gift_codes set used=used+1 where code=$1", [c]); return { ok: true, money: Number(g.money), gold: g.gold };
    });
  }));

  // ---- geri bildirim / destek ----
  app.get("/v1/faq", async () => ({ faq: FAQ }));
  app.post("/v1/feedback", { ...pre, ...lim(5) }, guard(async (req) => { const b = z.object({ kind: z.enum(["bug", "idea", "question"]), text: z.string().trim().min(5).max(1000), app_version: z.string().max(20).optional() }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "5–1000 karakter yaz");
    const n = Number((await db.query<any>("select count(*) n from feedback where user_id=$1 and created_at > $2", [uidOf(req), iso(now() - DAY)])).rows[0].n); if (n >= 10) throw new HttpErr(429, "Günlük geri bildirim sınırı");
    await db.query("insert into feedback(user_id, kind, text, app_version, created_at) values ($1,$2,$3,$4,$5)", [uidOf(req), b.data.kind, b.data.text, b.data.app_version ?? null, iso(now())]); return { ok: true }; }));
  app.get("/v1/feedback", pre, guard(async (req) => ({ rows: (await db.query("select id, kind, text, status, admin_note, created_at from feedback where user_id=$1 order by id desc limit 20", [uidOf(req)])).rows })));
  app.get("/admin/feedback", adm, async () => ({ rows: (await db.query("select f.id, f.kind, f.text, f.app_version, f.status, f.admin_note, f.created_at, coalesce(u.display_name,u.username) as player from feedback f left join users u on u.id=f.user_id order by f.id desc limit 200")).rows }));
  app.put("/admin/feedback/:id", adm, guard(async (req) => { const b = z.object({ status: z.enum(["open", "answered", "closed"]), admin_note: z.string().max(500).optional() }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz"); await db.query("update feedback set status=$2, admin_note=coalesce($3, admin_note) where id=$1", [Number((req.params as any).id), b.data.status, b.data.admin_note ?? null]); return { ok: true }; }));
  app.post("/v1/telemetry", { ...pre, ...lim(20) }, guard(async (req) => { const b = z.object({ event: z.enum(["tutorial_done", "first_business"]) }).safeParse(req.body); if (b.success) await db.query("insert into user_events(user_id, kind, at) values ($1,$2,$3) on conflict do nothing", [uidOf(req), b.data.event, iso(now())]); return { ok: true }; }));

  // ---- veri hakları: dışa aktar / sil ----
  app.get("/v1/me/export", { ...pre, ...lim(3) }, guard(async (req) => {
    const uid = uidOf(req), q = async (sql: string) => (await db.query(sql, [uid])).rows;
    return { exported_at: iso(now()), profile: (await q("select id, username, display_name, created_at, last_seen, chat_country, ui_lang, show_online from users where id=$1"))[0], game_state: (await q("select state, version, updated_at from game_state where user_id=$1"))[0] ?? null,
      ledger: await q("select kind, cmd, money_before::text, money_after::text, gold_before, gold_after, created_at from game_ledger where user_id=$1 order by id desc limit 500"), messages: await q("select channel, text, created_at from cm_msgs where user_id=$1 order by id desc limit 500"),
      feedback: await q("select kind, text, status, created_at from feedback where user_id=$1"), notes: "Cihaz kimliği ve başkalarına ait özel veriler dışa aktarmaya dahil değildir." };
  }));
  app.delete("/v1/me", { ...pre, ...lim(2) }, guard(async (req) => {
    const b = z.object({ confirm: z.literal("HESABIMI SİL") }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Onay metni gerekli: HESABIMI SİL"); const uid = uidOf(req);
    try { await db.tx(async (t) => { await t.query("delete from users where id=$1", [uid]); }); return { ok: true, deleted: true }; }
    catch { await db.tx(async (t) => { await t.query("delete from game_state where user_id=$1", [uid]); await t.query("update users set username=null, display_name='Silinmiş hesap', device_id='deleted-'||id::text, banned_until=now() + interval '100 years' where id=$1", [uid]); }); return { ok: true, deleted: false, anonymized: true }; }     // bağlı kayıtlar (ör. pazar geçmişi) varsa kişisel veri silinir, kayıt anonimleşir
  }));

  // ---- bakım / sürüm ----
  let cfgCache: { at: number; row: any } | null = null;
  const appCfg = async () => { if (cfgCache && now() - cfgCache.at < 5000) return cfgCache.row; const r = (await db.query<any>("select * from app_config where id=1")).rows[0]; cfgCache = { at: now(), row: r }; return r; };
  app.addHook("onRequest", async (req, rep) => { const p = req.url.split("?")[0]; if (req.method === "GET" || req.method === "OPTIONS" || !p.startsWith("/v1/") || p === "/v1/app/config") return; const c = await appCfg(); if (c?.maintenance) return rep.code(503).send({ error: "maintenance", message: c.message || "Bakım çalışması sürüyor" }); });
  app.get("/v1/app/config", async (req) => {
    const c = await appCfg(), v = String((req.query as any).v ?? "0.0.0"), required = cmpVer(v, c.min_version) < 0;
    return { maintenance: { on: c.maintenance, message: c.message }, update: { required, available: cmpVer(v, c.latest_version) < 0, min_version: c.min_version, latest_version: c.latest_version, reason: required ? (c.update_reason || "Bu sürüm artık desteklenmiyor") : null } };
  });
  app.get("/admin/app-config", adm, async () => ({ config: (await db.query("select * from app_config where id=1")).rows[0] }));
  app.put("/admin/app-config", adm, guard(async (req) => { const b = z.object({ maintenance: z.boolean(), message: z.string().max(300), min_version: z.string().regex(/^\d+\.\d+\.\d+$/), latest_version: z.string().regex(/^\d+\.\d+\.\d+$/), update_reason: z.string().max(300) }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Geçersiz");
    if (b.data.maintenance && !b.data.message.trim()) throw new HttpErr(400, "Bakım için kullanıcıya gösterilecek açıklama zorunlu"); if (cmpVer(b.data.min_version, b.data.latest_version) > 0) throw new HttpErr(400, "Asgari sürüm en son sürümden büyük olamaz");
    await db.query("update app_config set maintenance=$1, message=$2, min_version=$3, latest_version=$4, update_reason=$5, updated_at=now() where id=1", [b.data.maintenance, b.data.message, b.data.min_version, b.data.latest_version, b.data.update_reason]); cfgCache = null; return { ok: true }; }));

  // ---- Aşama 3 eksiği: sektör marj / gider dağılımı raporu (sunucudaki güncel ayarlarla değil, motor varsayılanlarıyla; 96 gün ortalaması) ----
  app.get("/admin/economy/margins", adm, async () => {
    const rows = SECTORS.map((sec) => {
      let s = E.newGame("R", 1_700_000_000_000); s.xp = 1e6; s.money = 1e9; const r: any = E.buyBusiness(s, sec.id, 1); if (!r.ok) return { sector: sec.id, error: r.error };
      s = r.s; const b = s.businesses[0]; s.money = 1e9; for (let i = 0; i < 80; i++) { const u: any = E.hire(s, b.uid); if (!u.ok) break; s = u.s; }
      const bb = s.businesses[0]; let g = 0, n = 0; const by: Record<string, number> = {};
      for (let d = 0; d < 96; d++) { const x = E.expenseBreakdown(bb, d + 48000, 0, 1); g += x.gross; n += x.net; for (const it of x.items) by[it.key] = (by[it.key] ?? 0) + it.amount; }
      return { sector: sec.id, name: sec.name, level: bb.level, gross_day: Math.round(g / 96), net_day: Math.round(n / 96), margin_pct: g > 0 ? Math.round(n / g * 1000) / 10 : 0, expense_share_pct: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, g > 0 ? Math.round(v / g * 1000) / 10 : 0])) };
    });
    return { note: "Motor varsayılanlarıyla, tam kadro/ekipmansız örnek işletme; güncel admin çarpanlarını (revMult/opexMult) yansıtmaz.", rows };
  });

  // ---- Aşama 10 eksiği: olay takvimi (deterministik; yalnız ölçek/kapatma admin'de) ----
  app.get("/admin/events", adm, async (req) => {
    const cfg = ((await db.query<any>("select config from econ_config where id=1")).rows[0]?.config ?? {}) as any, day = Math.max(0, Number((req.query as any).day) || 0);
    return { note: "Olaylar oyun gününün deterministik fonksiyonudur; admin yalnız ölçeği (eventScale 0–1) ve tek tek türleri kapatabilir (/admin/economy: eventOff). Takvim oyun gününe (?day=) göre hesaplanır; her oyuncunun oyun günü kendi başlangıcından sayılır.", kinds: EVENT_KINDS.map((k) => ({ id: k.id, name: k.name, off: (cfg.eventOff ?? []).includes(k.id) })), scale: cfg.eventScale ?? 1, upcoming: upcomingEvents(Math.max(0, day), 30).slice(0, 40) };
  });

  // ---- Aşama 9 eksiği: pazar itirazı + ikili yoğunlaşma (bağlantılı hesap şüphesi) ----
  app.post("/v1/market/dispute", { ...pre, ...lim(5) }, guard(async (req) => {
    const b = z.object({ trade_id: z.number().int().positive(), text: z.string().trim().min(5).max(500) }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "İşlem no ve 5–500 karakter açıklama gerekir");
    const tr = (await db.query<any>("select buyer_id, seller_id, created_at from market_trades where id=$1", [b.data.trade_id])).rows[0]; const u = uidOf(req);
    if (!tr || (tr.buyer_id !== u && tr.seller_id !== u)) throw new HttpErr(404, "İşlem bulunamadı"); if (now() - new Date(tr.created_at).getTime() > 14 * DAY) throw new HttpErr(409, "İtiraz süresi (14 gün) geçti");
    try { await db.query("insert into market_disputes(trade_id, reporter, text, created_at) values ($1,$2,$3,$4)", [b.data.trade_id, u, b.data.text, iso(now())]); } catch { throw new HttpErr(409, "Bu işlem için zaten itirazın var"); } return { ok: true };
  }));
  app.get("/admin/market/disputes", adm, async () => ({ rows: (await db.query("select d.id, d.trade_id, d.text, d.status, d.admin_note, d.created_at, t.pid, t.qty, t.unit_price::text, t.buyer_id, t.seller_id from market_disputes d join market_trades t on t.id=d.trade_id order by d.id desc limit 100")).rows }));
  app.post("/admin/market/disputes/:id", adm, guard(async (req) => {
    const b = z.object({ status: z.enum(["resolved", "dismissed"]), admin_note: z.string().min(3).max(300), flag_user: z.string().uuid().optional() }).safeParse(req.body); if (!b.success) throw new HttpErr(400, "Karar ve gerekçe zorunlu");
    await db.query("update market_disputes set status=$2, admin_note=$3 where id=$1", [Number((req.params as any).id), b.data.status, b.data.admin_note]);
    if (b.data.flag_user) await db.query("update users set flagged=true where id=$1", [b.data.flag_user]);       // yalnız inceleme kuyruğuna alır: servet silinmez, ban yok
    return { ok: true };
  }));
  /** Aynı iki hesap arasında kısa sürede çok işlem / tek yönlü akış: bağlantılı hesap SÜPHESİ (kanıt değildir; otomatik ceza yok). */
  app.get("/admin/market/suspicious", adm, async () => {
    const rows = (await db.query<any>(`select least(buyer_id, seller_id) as a, greatest(buyer_id, seller_id) as b, count(*) n, sum(unit_price*qty)::float as value, count(*) filter (where buyer_id < seller_id) as ab, count(*) filter (where buyer_id > seller_id) as ba
      from market_trades where created_at > $1 and buyer_id <> seller_id group by 1,2 having count(*) >= 5 order by count(*) desc limit 50`, [iso(now() - 7 * DAY)])).rows;
    return { note: "Şüphe işareti: 7 günde aynı iki hesap arasında ≥5 işlem. Tek yönlü oran yüksekse (hep aynı kişi alıyor) daha şüpheli. Kanıt değildir; inceleme için.", rows: rows.map((r) => ({ a: r.a, b: r.b, trades: Number(r.n), value: r.value, one_way_pct: Math.round(Math.max(Number(r.ab), Number(r.ba)) / Number(r.n) * 100) })) };
  });

  // ---- operasyon sağlığı ----
  app.get("/admin/health", adm, async () => {
    const t0 = Date.now(); await db.query("select 1"); const ms = Date.now() - t0, cur = weekId(now());
    const unclosed = (await db.query<{ week: string }>("select distinct week from weekly_scores where week < $1 and week not in (select week from weekly_results)", [cur])).rows.map((r) => r.week);
    const cwOpen = (await db.query<{ week: string }>("select week from cw_locks where week < $1 and week not in (select distinct week from cw_settled)", [cur])).rows.map((r) => r.week);
    const q = async (sql: string) => Number((await db.query<any>(sql)).rows[0].n);
    return { ok: unclosed.length === 0, db_ms: ms, server_time: iso(now()), jobs: { weekly_unclosed: unclosed, clanwar_unsettled: cwOpen }, push_outbox_no_provider: await q("select count(*) n from push_outbox where status='no_provider'"), open_reports: await q("select count(*) n from cm_reports where status='open'"), open_feedback: await q("select count(*) n from feedback where status='open'"),
      not_measured: ["crash oranı", "istek gecikmesi (p95)", "sunucu maliyeti", "yedekleme/geri yükleme testi"] };
  });

  // ---- analitik (gerçek veri yoksa 'yetersiz örneklem'; test hesapları hariç; otomatik karar yok) ----
  app.get("/admin/analytics", adm, async () => {
    const t = now(), q = async (sql: string, p: unknown[] = []) => (await db.query<any>(sql, p)).rows;
    const total = Number((await q("select count(*) n from users where not is_test"))[0].n), MIN = 30;
    const ret = async (n: number) => { const r = (await q(`select count(*) filter (where u.created_at <= $1) as elig, count(*) filter (where u.created_at <= $1 and exists (select 1 from user_days d where d.user_id=u.id and d.day = to_char((u.created_at at time zone 'UTC')::date + $2::int, 'YYYY-MM-DD'))) as ret from users u where not u.is_test`, [iso(t - n * DAY), n]))[0]; const elig = Number(r.elig), ret_ = Number(r.ret); return { day: n, eligible: elig, retained: ret_, pct: elig >= MIN ? Math.round(ret_ / elig * 1000) / 10 : null, sample: elig >= MIN ? "yeterli" : "yetersiz örneklem" }; };
    const states = (await q("select g.state from game_state g join users u on u.id=g.user_id where not u.is_test")).map((r) => r.state as GameState);
    const worths = states.map((s) => E.netWorth(s)).sort((a, b) => a - b), pct = (p: number) => worths.length ? worths[Math.min(worths.length - 1, Math.floor(p * worths.length))] : null;
    const ev = async (k: string) => Number((await q("select count(*) n from user_events e join users u on u.id=e.user_id where e.kind=$1 and not u.is_test", [k]))[0].n);
    const cur = weekId(t), wk = weekRange(cur);
    return {
      users: { total, sample: total >= MIN ? "yeterli" : "yetersiz örneklem", min_sample: MIN },
      retention: [await ret(1), await ret(7), await ret(30)],
      funnel: { tutorial_done: await ev("tutorial_done"), first_business_event: await ev("first_business"), with_business_now: states.filter((s) => s.businesses.length > 0).length, with_state: states.length },
      geography: (await q("select coalesce(chat_country,'seçilmemiş') c, count(*) n from users where not is_test group by 1 order by 2 desc")).map((r) => ({ country: r.c, n: Number(r.n) })),
      net_worth: { n: worths.length, p10: pct(0.1), p50: pct(0.5), p90: pct(0.9), max: worths.length ? worths[worths.length - 1] : null },
      xp: { avg: states.length ? Math.round(states.reduce((a, s) => a + s.xp, 0) / states.length) : null },
      sinks_sources: { gold_ads_cash: Number((await q("select count(*) n from ad_sessions where status='claimed'"))[0].n), gift_redemptions: Number((await q("select count(*) n from gift_redemptions"))[0].n), weekly_rewards_paid: Number((await q("select count(*) n from weekly_podium"))[0].n) },
      ads: Object.fromEntries((await q("select status, count(*) n from ad_sessions group by 1")).map((r) => [r.status, Number(r.n)])).valueOf(), ad_revenue: "ölçülmüyor (gerçek reklam sağlayıcısı bağlı değil)",
      market: { trades_7d: Number((await q("select count(*) n from market_trades where created_at > $1", [iso(t - 7 * DAY)]))[0].n) }, clan_war: { roster_this_week: Number((await q("select count(*) n from cw_roster where week=$1", [cur]))[0].n) },
      churn_7d_inactive: Number((await q("select count(*) n from users where not is_test and last_seen < $1", [iso(t - 7 * DAY)]))[0].n), week: { id: cur, ends: wk.end },
      economy_health: {
        credit: { players_with_loan: states.filter((s: any) => (s.bank?.loans ?? []).length > 0).length, players_overdue: states.filter((s: any) => (s.bank?.loans ?? []).some((l: any) => (l.overdue ?? 0) > 0)).length, locked_project_funds: Math.round(states.reduce((a: number, s: any) => a + (s.pf ?? 0), 0)), locked_guarantee_escrow: Math.round(states.reduce((a: number, s: any) => a + (s.gesc ?? 0), 0)) },
        clans: { treasury_inbox_total: Number((await q("select coalesce(sum(treasury),0) n from clans"))[0].n), clan_accounts: Number((await q("select count(*) n from clans where sys_user is not null"))[0].n), proposals: Object.fromEntries((await q("select status, count(*) n from clan_proposals group by 1")).map((r) => [r.status, Number(r.n)])) },
        leases: Object.fromEntries((await q("select status, count(*) n from leases group by 1")).map((r) => [r.status, Number(r.n)])),
        store: { granted: Number((await q("select count(*) n from store_purchases where status='granted'"))[0].n), revoked: Number((await q("select count(*) n from store_purchases where status='revoked'"))[0].n), gold_debt: Number((await q("select coalesce(sum(gold_debt),0) n from store_purchases"))[0].n) },
        notifications_7d: Number((await q("select count(*) n from notifications where created_at > $1", [iso(t - 7 * DAY)]))[0].n),
        margin_cap_bp: 2500, margin_violations: "motor sabiti %25; canlı ihlal sayacı yok (testlerle doğrulanır)",
      },
      not_measured: ["crash", "gecikme", "sunucu maliyeti", "reklam geliri"], note: "Otomatik karar verilmez; örneklem yetersizken oranlar gösterilmez.",
    };
  });
}
