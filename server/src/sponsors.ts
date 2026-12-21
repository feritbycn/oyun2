/**
 * Aşama 14 (sponsor): yönetim panelinden kampanya, bölge/dil/tarih (UTC) hedefli, her zaman "Reklam / Sponsorlu" etiketli.
 * Sponsor ödemesi gerçek ticari anlaşmayla harici; oyunun sanal parasına/puanına dönüşmez. Özel alanlar (iletişim, izin notu, bütçe) yalnız admin.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Db } from "./db.js";

const httpsUrl = (allowed?: RegExp) => z.string().url().max(500).refine((u) => { try { const x = new URL(u); return x.protocol === "https:" && !x.username && !x.password && !/^(localhost|\d+\.\d+\.\d+\.\d+|\[)/i.test(x.hostname) && (!allowed || allowed.test(x.pathname)); } catch { return false; } }, "Yalnız güvenli HTTPS adresi (IP/localhost/kimlik bilgisi yok)");
const campaignSchema = z.object({
  sponsor_id: z.number().int(), title: z.string().min(2).max(80), label: z.string().min(3).max(40).default("Reklam / Sponsorlu"), description: z.string().max(200).default(""),
  image_url: httpsUrl(/\.(webp|png|jpe?g)$/i).optional(), click_url: httpsUrl().optional(), countries: z.array(z.string().length(2)).min(1).max(20), cities: z.array(z.number().int().min(1).max(81)).max(81).default([]),
  langs: z.array(z.string().min(2).max(3)).max(9).default([]), starts_at: z.string().datetime(), ends_at: z.string().datetime(), priority: z.number().int().min(0).max(100).default(0), freq_cap: z.number().int().min(1).max(50).default(5), is_demo: z.boolean().default(false), budget_note: z.string().max(300).optional(),
});
const TRANS: Record<string, string[]> = { draft: ["approved", "archived"], approved: ["paused", "archived"], paused: ["approved", "archived"], archived: [] };

export async function sponsorRoutes(app: FastifyInstance, now: () => number, rateScale = 1) {
  const db: Db = app.db, pre = { preHandler: app.authUser }, adm = { preHandler: app.authAdmin };
  const uidOf = (req: any) => (req.user as { sub: string }).sub; const lim = (max: number) => ({ config: { rateLimit: { max: max * rateScale, timeWindow: "1 minute" } } });
  const audit = (action: string, target: string, detail: unknown = {}) => db.query("insert into admin_audit(actor, action, target, detail) values ('admin',$1,$2,$3)", [action, target, JSON.stringify(detail)]);
  const iso = (ms: number) => new Date(ms).toISOString(), dayOf = (ms: number) => iso(ms).slice(0, 10);

  // ---- oyuncu tarafı: yalnız uygun, yayında, tarih/bölge/dil eşleşen kampanyalar; özel alan yok ----
  app.get("/v1/sponsors", { ...pre, ...lim(60) }, async (req, rep) => {
    const q = z.object({ country: z.string().length(2), city: z.coerce.number().int().min(0).max(99999).default(0), lang: z.string().min(2).max(3).default("tr") }).safeParse(req.query); if (!q.success) return rep.code(400).send({ error: "invalid" });
    const uid = uidOf(req), test = (await db.query<{ is_test: boolean }>("select is_test from users where id=$1", [uid])).rows[0]?.is_test ?? false, t = iso(now()), day = dayOf(now());
    const rows = (await db.query<any>(`select c.id, c.title, c.label, c.description, c.image_url, c.click_url, c.priority, c.freq_cap, c.is_demo, s.company,
        (select count(*) from sponsor_events e where e.campaign_id=c.id and e.user_id=$6 and e.kind='view' and e.day=$7) as seen
      from sponsor_campaigns c join sponsors s on s.id=c.sponsor_id
      where c.status='approved' and c.starts_at <= $1 and c.ends_at > $1 and $2 = any(c.countries) and (cardinality(c.cities)=0 or $3 = any(c.cities)) and (cardinality(c.langs)=0 or $4 = any(c.langs)) and ($5 or not c.is_demo)
      order by c.priority desc, c.id`, [t, q.data.country.toUpperCase(), q.data.city, q.data.lang, test, uid, day])).rows.filter((r) => Number(r.seen) < r.freq_cap);
    const top = rows.length ? rows.filter((r) => r.priority === rows[0].priority) : [], pick = top.length ? top[(parseInt(uid.slice(0, 6), 16) + Math.floor(now() / 86400_000)) % top.length] : null;    // eşit öncelikte günlük sıralı gösterim
    const items = (pick ? [pick, ...rows.filter((r) => r.id !== pick.id)] : []).slice(0, 3);
    return { items: items.map((r) => ({ id: Number(r.id), sponsor: r.company, title: r.title, label: r.is_demo ? "Örnek / demo" : r.label, description: r.description, image_url: r.image_url, click_url: r.click_url, demo: r.is_demo })), disclosure: "Reklam / Sponsorlu içerik; şehir ve ülke adları değişmez." };
  });
  const evt = (kind: "view" | "click") => async (req: any, rep: any) => {
    const id = Number(req.params.id), uid = uidOf(req), b = z.object({ city: z.number().int().min(0).max(99999).default(0), placement: z.enum(["home", "map", "biz", "rank"]).default("home") }).safeParse(req.body ?? {}); if (!b.success || !id) return rep.code(400).send({ error: "invalid" });
    const c = (await db.query<any>("select id, freq_cap from sponsor_campaigns where id=$1 and status='approved' and starts_at <= $2 and ends_at > $2", [id, iso(now())])).rows[0]; if (!c) return rep.code(404).send({ error: "Kampanya yok/yayında değil" });
    const day = dayOf(now()), n = Number((await db.query<any>("select count(*) n from sponsor_events where campaign_id=$1 and user_id=$2 and kind=$3 and day=$4", [id, uid, kind, day])).rows[0].n);
    if (kind === "view" && n >= c.freq_cap) return { ok: true, counted: false };                       // sıklık sınırı: tekrar/bot gösterimi sayılmaz
    if (kind === "click") { const v = Number((await db.query<any>("select count(*) n from sponsor_events where campaign_id=$1 and user_id=$2 and kind='view' and day=$3", [id, uid, day])).rows[0].n); if (!v) return rep.code(422).send({ error: "Önce gösterim gerekir" }); if (n >= 3) return { ok: true, counted: false }; }
    await db.query("insert into sponsor_events(campaign_id, user_id, kind, city, day, created_at, placement) values ($1,$2,$3,$4,$5,$6,$7)", [id, uid, kind, b.data.city, day, iso(now()), b.data.placement]); return { ok: true, counted: true };
  };
  app.post("/v1/sponsors/:id/view", { ...pre, ...lim(60) }, evt("view")); app.post("/v1/sponsors/:id/click", { ...pre, ...lim(30) }, evt("click"));

  // ---- yönetim ----
  app.post("/admin/sponsors", adm, async (req, rep) => { const b = z.object({ company: z.string().min(2).max(80), contact: z.string().max(200).optional(), permit_note: z.string().max(300).optional(), notes: z.string().max(500).optional() }).safeParse(req.body); if (!b.success) return rep.code(400).send({ error: "invalid" });
    const r = await db.query<{ id: string }>("insert into sponsors(company, contact, permit_note, notes) values ($1,$2,$3,$4) returning id", [b.data.company, b.data.contact ?? null, b.data.permit_note ?? null, b.data.notes ?? null]); await audit("sponsor_create", r.rows[0].id, { company: b.data.company }); return { id: Number(r.rows[0].id) }; });
  app.get("/admin/sponsors", adm, async () => ({ sponsors: (await db.query("select * from sponsors order by id desc")).rows, campaigns: (await db.query("select * from sponsor_campaigns order by id desc")).rows }));
  app.post("/admin/campaigns", adm, async (req, rep) => {
    const b = campaignSchema.safeParse(req.body); if (!b.success) return rep.code(400).send({ error: b.error.issues[0]?.message ?? "invalid", path: b.error.issues[0]?.path });
    const d = b.data; if (Date.parse(d.ends_at) <= Date.parse(d.starts_at)) return rep.code(400).send({ error: "Bitiş başlangıçtan sonra olmalı" });
    if ((await db.query("select 1 from sponsors where id=$1", [d.sponsor_id])).rows.length === 0) return rep.code(404).send({ error: "Sponsor yok" });
    const r = await db.query<{ id: string }>(`insert into sponsor_campaigns(sponsor_id, title, label, description, image_url, click_url, countries, cities, langs, starts_at, ends_at, priority, freq_cap, is_demo, budget_note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id`,
      [d.sponsor_id, d.title, d.label, d.description, d.image_url ?? null, d.click_url ?? null, d.countries.map((c) => c.toUpperCase()), d.cities, d.langs, d.starts_at, d.ends_at, d.priority, d.freq_cap, d.is_demo, d.budget_note ?? null]); await audit("campaign_create", r.rows[0].id, { title: d.title }); return { id: Number(r.rows[0].id), status: "draft" };
  });
  app.post("/admin/campaigns/:id/status", adm, async (req, rep) => {
    const id = Number((req.params as any).id), b = z.object({ status: z.enum(["approved", "paused", "archived"]) }).safeParse(req.body); if (!b.success) return rep.code(400).send({ error: "invalid" });
    const c = (await db.query<any>("select status, image_url from sponsor_campaigns where id=$1", [id])).rows[0]; if (!c) return rep.code(404).send({ error: "Yok" });
    if (!TRANS[c.status].includes(b.data.status)) return rep.code(422).send({ error: `${c.status} → ${b.data.status} geçişi yok (silme yok; arşivle)` });
    await db.query("update sponsor_campaigns set status=$2 where id=$1", [id, b.data.status]); await audit("campaign_" + b.data.status, String(id)); return { ok: true };
  });
  /** Önizleme: kampanya şu an belirli bölge/dil için neden gösterilir/gösterilmez. */
  app.get("/admin/campaigns/:id/preview", adm, async (req, rep) => {
    const id = Number((req.params as any).id), q = z.object({ country: z.string().length(2), city: z.coerce.number().int().default(0), lang: z.string().default("tr"), at: z.string().datetime().optional() }).safeParse(req.query); if (!q.success) return rep.code(400).send({ error: "invalid" });
    const c = (await db.query<any>("select c.*, s.company from sponsor_campaigns c join sponsors s on s.id=c.sponsor_id where c.id=$1", [id])).rows[0]; if (!c) return rep.code(404).send({ error: "Yok" });
    const at = q.data.at ? Date.parse(q.data.at) : now(), why: string[] = [];
    if (c.status !== "approved") why.push(`durum: ${c.status}`); if (at < new Date(c.starts_at).getTime()) why.push("henüz başlamadı"); if (at >= new Date(c.ends_at).getTime()) why.push("süresi bitti");
    if (!c.countries.includes(q.data.country.toUpperCase())) why.push("ülke eşleşmiyor"); if (c.cities.length && !c.cities.includes(q.data.city)) why.push("şehir eşleşmiyor"); if (c.langs.length && !c.langs.includes(q.data.lang)) why.push("dil eşleşmiyor");
    return { visible: why.length === 0, reasons: why, card: { sponsor: c.company, title: c.title, label: c.is_demo ? "Örnek / demo" : c.label, description: c.description, image_url: c.image_url } };
  });
  app.get("/admin/campaigns/:id/placements", adm, async (req) => ({ rows: (await db.query<any>("select placement, count(*) filter (where kind='view') views, count(*) filter (where kind='click') clicks from sponsor_events where campaign_id=$1 group by 1 order by 1", [Number((req.params as any).id)])).rows.map((r) => ({ placement: r.placement, views: Number(r.views), clicks: Number(r.clicks) })) }));
  const report = async (id: number) => (await db.query<any>(`select coalesce(city,0) city, count(*) filter (where kind='view') views, count(distinct user_id) filter (where kind='view') unique_viewers, count(*) filter (where kind='click') clicks from sponsor_events where campaign_id=$1 group by 1 order by 1`, [id])).rows.map((r) => ({ city: r.city, views: Number(r.views), unique_viewers: Number(r.unique_viewers), clicks: Number(r.clicks), ctr: Number(r.views) ? Math.round(Number(r.clicks) / Number(r.views) * 10000) / 100 : 0 }));
  app.get("/admin/campaigns/:id/report", adm, async (req) => ({ rows: await report(Number((req.params as any).id)) }));
  app.get("/admin/campaigns/:id/report.csv", adm, async (req, rep) => { const rows = await report(Number((req.params as any).id)); rep.header("content-type", "text/csv; charset=utf-8"); return "city,views,unique_viewers,clicks,ctr_pct\n" + rows.map((r) => `${r.city},${r.views},${r.unique_viewers},${r.clicks},${r.ctr}`).join("\n") + "\n"; });
}
