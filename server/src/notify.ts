/**
 * Aşama 18/20: bildirim merkezi. Her işlemsel olay (kira, borç, kefil, klan onayı, sıralama…) sunucuda kaydedilir (uygulama kapalıyken de birikir),
 * tekrar (dedup) engellenir, kategori tercihine saygı gösterilir; push yalnız sağlayıcı + token varsa ve sessiz saatte değilse gönderilir. Pazarlama bildirimi yoktur.
 * Derin bağlantı: patronlar://<ekran>[/<id>] — istemci ilgili ekranı açar.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Db } from "./db.js";
import { enqueuePush } from "./community.js";

export const CATS = ["finance", "rent", "salary", "debt", "guarantee", "stock", "labor", "production", "review", "clan", "rank", "sponsor", "upgrade", "friend", "system"] as const;
export type Cat = (typeof CATS)[number];
export const SCREENS = new Set(["rent", "bank", "guarantee", "stock", "staff", "production", "orders", "reviews", "clan", "clanecon", "rank", "sponsor", "friends", "home", "estate", "finance"]);
export interface Note { cat: Cat; kind: string; title: string; body: string; screen: string; id?: string | number; dedup: string }

/** Kaydeder; aynı (kullanıcı, dedup) ikinci kez eklenmez. Kapalı kategori kutuya düşmez ('off'). Dönüş: 'new' | 'dup' | 'off'. */
export async function notify(db: Db, uid: string, n: Note, nowMs: number): Promise<"new" | "dup" | "off"> {
  const p = (await db.query<any>("select kinds from push_prefs where user_id=$1", [uid])).rows[0]; if (p?.kinds?.[n.cat] === false) return "off";
  const link = `patronlar://${SCREENS.has(n.screen) ? n.screen : "home"}${n.id != null ? `/${n.id}` : ""}`;
  const r = await db.query("insert into notifications(user_id, kind, category, title, body, link, dedup, payload, created_at) values ($1,$2,$3,$4,$5,$6,$7,'{}',$8) on conflict (user_id, dedup) where dedup is not null do nothing returning id", [uid, n.kind, n.cat, n.title.slice(0, 80), n.body.slice(0, 200), link, n.dedup, new Date(nowMs).toISOString()]);
  if (!r.rows.length) return "dup";
  await enqueuePush(db, uid, n.cat, n.title, n.body, n.dedup, nowMs, link).catch(() => "off"); return "new";
}

/** Çevrimdışı olaylar: borç/ödenmemiş yükümlülük ve düşük stok (günlük tekrar korumalı). Zamanlanmış iş çağırır. */
export async function scanEvents(db: Db, nowMs: number): Promise<number> {
  let n = 0; const day = new Date(nowMs).toISOString().slice(0, 10);
  const rows = (await db.query<any>("select u.id, g.state from game_state g join users u on u.id=g.user_id where not u.is_test")).rows;
  for (const r of rows) { const s = r.state as any;
    if ((s.unpaid ?? 0) > 0) n += +((await notify(db, r.id, { cat: "salary", kind: "unpaid", title: "Ödenmemiş yükümlülük", body: `${Math.round(s.unpaid)} TL ödenemeyen gider var; işletmelerin gelir kaybı yaşayabilir.`, screen: "staff", dedup: `unpaid:${day}` }, nowMs)) === "new");
    if ((s.bank?.loans ?? []).some((l: any) => (l.overdue ?? 0) > 0)) n += +((await notify(db, r.id, { cat: "debt", kind: "overdue", title: "Gecikmiş kredi taksiti", body: "Gecikmiş bir taksitin var; gecikme faizi işliyor.", screen: "bank", dedup: `overdue:${day}` }, nowMs)) === "new");
    if ((s.est?.arrears ?? 0) > 0) n += +((await notify(db, r.id, { cat: "debt", kind: "estate_arrears", title: "Ev/araç gider borcu", body: `${Math.round(s.est.arrears)} TL ödenmemiş ev/araç/garaj gideri var; borç ödenene kadar yeni varlık alamazsın.`, screen: "estate", dedup: `estate_arrears:${day}` }, nowMs)) === "new");
    // Aşama 6/10: ev/araç/garaj ödemeleri, garaj tamamlanması, maaş (kayıtlı durumdan; tekrar koruması dedup ile)
    for (const x of (s.est?.log ?? []).slice(-30)) if (x.per === "yıllık" && x.st === "ödendi") n += +((await notify(db, r.id, { cat: "finance", kind: "estate_yearly", title: `${String(x.what).split(": ")[1] ?? "Yıllık gider"} ödendi`, body: `${x.what} · ${Math.round(x.a)} TL tahsil edildi.`, screen: "finance", dedup: `estlog:${x.n}` }, nowMs)) === "new");
    if (s.est?.gar && !s.est.gar.up && (s.est.gar.lvl > 1 || s.est.gar.packs > 0)) n += +((await notify(db, r.id, { cat: "upgrade", kind: "garage_done", title: "Garaj genişletmesi tamamlandı", body: "Yeni garaj kapasiten kullanıma hazır.", screen: "estate", dedup: `garage:${s.est.gar.lvl}:${s.est.gar.packs}` }, nowMs)) === "new");
    const led = (s.ledger ?? [])[(s.ledger ?? []).length - 1]; if (led && led.salary > 0) { const staff = (s.businesses ?? []).reduce((a: number, b: any) => a + (b.staff ?? 0), 0); if (staff > 0) n += +((await notify(db, r.id, { cat: "salary", kind: "payroll", title: "Maaşlar ödendi", body: `${staff} çalışanın maaşı ödendi (oyun günü ${led.day + 1}).`, screen: "staff", dedup: `payroll:${led.day}` }, nowMs)) === "new"); }
    const low = Object.entries(s.stock ?? {}).filter(([, v]: any) => v.n <= 0).length; if (low > 0) n += +((await notify(db, r.id, { cat: "stock", kind: "low", title: "Stok tükendi", body: `${low} ürünün stoğu bitti.`, screen: "stock", dedup: `stock:${day}` }, nowMs)) === "new");
  }
  return n;
}

export async function notifyRoutes(app: FastifyInstance, _now: () => number, rateScale = 1) {
  const db: Db = app.db, pre = { preHandler: app.authUser }, uidOf = (r: any) => (r.user as { sub: string }).sub; const lim = (max: number) => ({ config: { rateLimit: { max: max * rateScale, timeWindow: "1 minute" } } });
  app.get("/v1/notifications", { ...pre, ...lim(60) }, async (req, rep) => {
    const q = z.object({ cat: z.enum(CATS).optional(), unread: z.coerce.boolean().optional(), before: z.coerce.number().int().positive().optional() }).safeParse(req.query); if (!q.success) return rep.code(400).send({ error: "invalid" });
    const uid = uidOf(req), rows = (await db.query<any>("select id, category, kind, title, body, link, read, created_at from notifications where user_id=$1 and title is not null and ($2::text is null or category=$2) and (not $3 or not read) and ($4::bigint is null or id < $4) order by id desc limit 30", [uid, q.data.cat ?? null, !!q.data.unread, q.data.before ?? null])).rows;
    const un = Number((await db.query<any>("select count(*) n from notifications where user_id=$1 and not read and title is not null", [uid])).rows[0].n);
    return { unread: un, rows: rows.map((r) => ({ ...r, id: Number(r.id) })), next: rows.length === 30 ? Number(rows[29].id) : null, cats: CATS };
  });
  app.post("/v1/notifications/read", { ...pre, ...lim(60) }, async (req, rep) => {
    const b = z.object({ ids: z.array(z.number().int()).max(100).optional(), all: z.boolean().optional() }).safeParse(req.body); if (!b.success) return rep.code(400).send({ error: "invalid" });
    const uid = uidOf(req); if (b.data.all) await db.query("update notifications set read=true where user_id=$1 and not read", [uid]); else if (b.data.ids?.length) await db.query("update notifications set read=true where user_id=$1 and id = any($2::bigint[])", [uid, b.data.ids]); return { ok: true };
  });
}
