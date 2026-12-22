import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import type { FastifyInstance } from "fastify";
import { totp } from "../src/ops.js";
import * as E from "../../mobile-app/src/engine/economy";

function pgliteDb(): Db {
  const p = new PGlite();
  const mk = (c: any): Db => ({
    query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }),
    exec: async (s) => { await c.exec(s); },
    tx: (fn) => p.transaction((tx) => fn(mk(tx))),
    close: async () => { await p.close(); },
  });
  return mk(p);
}
let clock = new Date("2026-03-10T10:00:00Z");
let app: FastifyInstance, db: Db;
beforeAll(async () => { db = pgliteDb(); await migrate(db); app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000, rateScale: 1000, now: () => clock }); });
afterAll(async () => { await app.close(); await db.close(); });
const H = (t: string) => ({ authorization: `Bearer ${t}` });
const guest = async (d: string) => (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: d } })).json();
const admin = async (b: object) => (await app.inject({ method: "POST", url: "/admin/login", payload: b })).json();
const mk = async (token: string) => { await app.inject({ method: "POST", url: "/v1/game/import", headers: { authorization: `Bearer ${token}` }, payload: { save: E.newGame("T", 1) } }); };
const A = (t: string) => ({ authorization: `Bearer ${t}` });

describe("Aşama 15: yönetim rolleri", () => {
  it("iki rol: ekonomi yazar ama yönetici ekleyemez; readonly yazamaz; devre dışı anında düşer; her yazma denetlenir", async () => {
    const boot = (await admin({ password: "pw" })).token;
    expect((await app.inject({ method: "POST", url: "/admin/admins", headers: A(boot), payload: { username: "eko1", password: "uzunparola123", role: "economy" } })).statusCode).toBe(200);
    await app.inject({ method: "POST", url: "/admin/admins", headers: A(boot), payload: { username: "oku1", password: "uzunparola123", role: "readonly" } });
    expect((await app.inject({ method: "POST", url: "/admin/admins", headers: A(boot), payload: { username: "zayif", password: "kisa", role: "economy" } })).statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url: "/admin/login", payload: { username: "eko1", password: "yanlis-parola" } })).statusCode).toBe(401);
    const eko = (await admin({ username: "eko1", password: "uzunparola123" })).token, oku = (await admin({ username: "oku1", password: "uzunparola123" })).token;
    expect((await app.inject({ method: "GET", url: "/admin/admins", headers: A(eko) })).statusCode).toBe(403);       // ekonomi yönetici listesini göremez
    expect((await app.inject({ method: "POST", url: "/admin/admins", headers: A(eko), payload: { username: "x1x1x1", password: "uzunparola123", role: "super" } })).statusCode).toBe(403);
    expect((await app.inject({ method: "POST", url: "/admin/gifts", headers: A(eko), payload: { money: 500, max_uses: 2, expires_at: "2026-04-01T00:00:00Z" } })).statusCode).toBe(200);
    expect((await app.inject({ method: "POST", url: "/admin/gifts", headers: A(eko), payload: { money: 90000, max_uses: 2, expires_at: "2026-04-01T00:00:00Z" } })).statusCode).toBe(403);   // hassas eşik
    expect((await app.inject({ method: "POST", url: "/admin/gifts", headers: A(boot), payload: { money: 90000, max_uses: 2, expires_at: "2026-04-01T00:00:00Z" } })).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/admin/stats", headers: A(oku) })).statusCode).toBe(200);          // readonly okur
    expect((await app.inject({ method: "POST", url: "/admin/gifts", headers: A(oku), payload: { money: 1, max_uses: 1, expires_at: "2026-04-01T00:00:00Z" } })).statusCode).toBe(403);
    expect((await app.inject({ method: "GET", url: "/admin/whoami", headers: A(eko) })).json().role).toBe("economy");
    const id = ((await app.inject({ method: "GET", url: "/admin/admins", headers: A(boot) })).json().rows as any[]).find((r) => r.username === "eko1").id;
    await app.inject({ method: "PUT", url: `/admin/admins/${id}`, headers: A(boot), payload: { active: false } });
    expect((await app.inject({ method: "GET", url: "/admin/stats", headers: A(eko) })).statusCode).toBe(401);
    const au = (await db.query<any>("select actor, action from admin_audit where action like 'POST /admin/gifts%'")).rows; expect(au.some((r) => r.actor === "eko1:economy")).toBe(true); expect((await db.query<any>("select detail from admin_audit where actor='oku1:readonly' and action like 'POST /admin/gifts%'")).rows[0].detail).toMatchObject({ status: 403 });       // reddedilen deneme de kayda düşer
  });
});

describe("Aşama 15: hediye kodu", () => {
  it("tek kullanım/hesap, kota, süre ve pasif kod; oyun durumuna ve deftere yazılır", async () => {
    const boot = (await admin({ password: "pw" })).token, a = await guest("dev-gift-aaaa"), b = await guest("dev-gift-bbbb"), c = await guest("dev-gift-cccc");
    for (const g of [a, b, c]) await mk(g.token);
    const code = (await app.inject({ method: "POST", url: "/admin/gifts", headers: A(boot), payload: { money: 1000, gold: 5, max_uses: 2, expires_at: "2026-03-12T00:00:00Z" } })).json().code;
    const r1 = await app.inject({ method: "POST", url: "/v1/gift/redeem", headers: A(a.token), payload: { code: code.toLowerCase() } }); expect(r1.statusCode).toBe(200);
    expect((await app.inject({ method: "POST", url: "/v1/gift/redeem", headers: A(a.token), payload: { code } })).statusCode).toBe(409);
    expect((await app.inject({ method: "POST", url: "/v1/gift/redeem", headers: A(b.token), payload: { code } })).statusCode).toBe(200);
    expect((await app.inject({ method: "POST", url: "/v1/gift/redeem", headers: A(c.token), payload: { code } })).statusCode).toBe(410);       // kota
    expect((await app.inject({ method: "POST", url: "/v1/gift/redeem", headers: A(c.token), payload: { code: "YOKYOKYOK" } })).statusCode).toBe(404);
    const led = (await db.query<any>("select cmd, money_after::float - money_before::float d from game_ledger where cmd='gift_code'")).rows; expect(led.length).toBe(2); expect(led[0].d).toBeCloseTo(1000, 0);
    const c2 = (await app.inject({ method: "POST", url: "/admin/gifts", headers: A(boot), payload: { money: 10, max_uses: 5, expires_at: "2026-03-11T00:00:00Z" } })).json().code;
    clock = new Date("2026-03-12T12:00:00Z"); expect((await app.inject({ method: "POST", url: "/v1/gift/redeem", headers: A(c.token), payload: { code: c2 } })).statusCode).toBe(410);       // süresi dolmuş
    clock = new Date("2026-03-10T10:00:00Z");
    expect((await app.inject({ method: "POST", url: "/admin/gifts", headers: A(boot), payload: { money: 200000, max_uses: 1, expires_at: "2026-04-01T00:00:00Z" } })).statusCode).toBe(400);   // üst sınır
    await app.inject({ method: "POST", url: `/admin/gifts/${c2}/deactivate`, headers: A(boot) }); expect((await app.inject({ method: "POST", url: "/v1/gift/redeem", headers: A(c.token), payload: { code: c2 } })).statusCode).toBe(404);
  });
});

describe("Aşama 15: günlük giriş (UTC) ve adil geri dönüş", () => {
  it("bir gün kaçırınca seri bozulmaz (14 günde bir), ikinci kez ve uzun aradan sonra sıfırlanır", async () => {
    const g = await guest("dev-grace-0001"), claim = async () => (await app.inject({ method: "POST", url: "/v1/daily/claim", headers: A(g.token) })).json();
    clock = new Date("2026-05-01T10:00:00Z"); expect((await claim()).streak).toBe(1);
    clock = new Date("2026-05-02T00:00:30Z"); expect((await claim()).streak).toBe(2);       // UTC gece yarısı yeni gün
    clock = new Date("2026-05-04T10:00:00Z"); const r = await claim(); expect(r.streak).toBe(3); expect(r.grace_used).toBe(true);
    clock = new Date("2026-05-06T10:00:00Z"); expect((await claim()).streak).toBe(1);       // ikinci kaçırma 14 gün dolmadan: sıfırlanır
    clock = new Date("2026-03-10T10:00:00Z");
  });
});

describe("Aşama 15: geri bildirim, veri hakları, bakım/sürüm", () => {
  it("geri bildirim kaydı + sınır; dışa aktarma kendi verini verir; silme onay ister ve hesabı kaldırır/anonimleştirir", async () => {
    const boot = (await admin({ password: "pw" })).token, g = await guest("dev-priv-0001"); await mk(g.token);
    expect((await app.inject({ method: "POST", url: "/v1/feedback", headers: A(g.token), payload: { kind: "bug", text: "ab" } })).statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url: "/v1/feedback", headers: A(g.token), payload: { kind: "bug", text: "Harita açılmıyor" } })).statusCode).toBe(200);
    const fb = (await app.inject({ method: "GET", url: "/admin/feedback", headers: A(boot) })).json().rows; expect(fb.length).toBeGreaterThan(0);
    expect((await app.inject({ method: "PUT", url: `/admin/feedback/${fb[0].id}`, headers: A(boot), payload: { status: "answered", admin_note: "Bakıyoruz" } })).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/v1/faq" })).json().faq.length).toBeGreaterThan(3);
    const ex = (await app.inject({ method: "GET", url: "/v1/me/export", headers: A(g.token) })).json(); expect(ex.game_state).toBeTruthy(); expect(ex.feedback.length).toBe(1); expect(JSON.stringify(ex)).not.toContain("dev-priv-0001");
    expect((await app.inject({ method: "DELETE", url: "/v1/me", headers: A(g.token), payload: {} })).statusCode).toBe(400);
    const d = await app.inject({ method: "DELETE", url: "/v1/me", headers: A(g.token), payload: { confirm: "HESABIMI SİL" } }); expect(d.statusCode).toBe(200);
    const left = (await db.query<any>("select device_id, banned_until from users where device_id='dev-priv-0001'")).rows; expect(left.length).toBe(0);
    expect((await app.inject({ method: "GET", url: "/v1/me/export", headers: A(g.token) })).statusCode).toBeGreaterThanOrEqual(401);       // eski jeton artık geçersiz
  });
  it("bakım modu yazmayı 503 yapar, okuma ve config açık kalır; sürüm zorunluluğu gerekçeyle döner", async () => {
    const boot = (await admin({ password: "pw" })).token, g = await guest("dev-maint-0001");
    expect((await app.inject({ method: "PUT", url: "/admin/app-config", headers: A(boot), payload: { maintenance: true, message: "", min_version: "0.0.0", latest_version: "0.0.0", update_reason: "" } })).statusCode).toBe(400);
    expect((await app.inject({ method: "PUT", url: "/admin/app-config", headers: A(boot), payload: { maintenance: false, message: "", min_version: "2.0.0", latest_version: "1.0.0", update_reason: "" } })).statusCode).toBe(400);
    await app.inject({ method: "PUT", url: "/admin/app-config", headers: A(boot), payload: { maintenance: true, message: "Sunucu güncelleniyor", min_version: "1.2.0", latest_version: "1.3.0", update_reason: "Güvenlik düzeltmesi" } });
    clock = new Date(clock.getTime() + 10_000);
    const w = await app.inject({ method: "POST", url: "/v1/feedback", headers: A(g.token), payload: { kind: "idea", text: "Daha fazla sektör" } }); expect(w.statusCode).toBe(503); expect(w.json().message).toContain("güncelleniyor");
    const c = (await app.inject({ method: "GET", url: "/v1/app/config?v=1.1.0" })).json(); expect(c.maintenance.on).toBe(true); expect(c.update.required).toBe(true); expect(c.update.reason).toContain("Güvenlik");
    expect((await app.inject({ method: "GET", url: "/v1/app/config?v=1.3.0" })).json().update.required).toBe(false);
    await app.inject({ method: "PUT", url: "/admin/app-config", headers: A(boot), payload: { maintenance: false, message: "", min_version: "0.0.0", latest_version: "0.0.0", update_reason: "" } }); clock = new Date(clock.getTime() + 10_000);
    expect((await app.inject({ method: "POST", url: "/v1/feedback", headers: A(g.token), payload: { kind: "idea", text: "Daha fazla sektör" } })).statusCode).toBe(200);
  });
});

describe("Aşama 15: analitik ve sağlık", () => {
  it("az kullanıcıda 'yetersiz örneklem'; test hesapları hariç; ölçülmeyenler açıkça yazılır; sağlık işleri raporlanır", async () => {
    const boot = (await admin({ password: "pw" })).token, g = await guest("dev-an-0001"); await mk(g.token);
    await app.inject({ method: "POST", url: "/v1/telemetry", headers: A(g.token), payload: { event: "tutorial_done" } });
    const an = (await app.inject({ method: "GET", url: "/admin/analytics", headers: A(boot) })); expect(an.statusCode).toBe(200); const j = an.json(); expect(j.economy_health.margin_cap_bp).toBe(2500); expect(j.economy_health.credit).toBeDefined(); expect(j.economy_health.store.granted).toBeGreaterThanOrEqual(0);
    expect(j.users.sample).toBe("yetersiz örneklem"); expect(j.retention.every((r: any) => r.pct === null && r.sample === "yetersiz örneklem")).toBe(true);
    expect(j.funnel.tutorial_done).toBe(1); expect(j.not_measured).toContain("crash"); expect(j.net_worth.n).toBeGreaterThan(0);
    const h = (await app.inject({ method: "GET", url: "/admin/health", headers: A(boot) })).json(); expect(h.db_ms).toBeGreaterThanOrEqual(0); expect(Array.isArray(h.jobs.weekly_unclosed)).toBe(true); expect(h.not_measured).toContain("yedekleme/geri yükleme testi");
  });
});

describe("Aşama 3 eksiği: marj raporu", () => {
  it("her sektör için pozitif marj ve gider payları döner", async () => {
    const boot = (await admin({ password: "pw" })).token; const r = (await app.inject({ method: "GET", url: "/admin/economy/margins", headers: A(boot) })).json();
    expect(r.rows.length).toBeGreaterThan(40); for (const x of r.rows) { expect(x.error).toBeUndefined(); expect(x.margin_pct).toBeGreaterThan(10); expect(x.margin_pct).toBeLessThan(75); expect(Object.keys(x.expense_share_pct).length).toBeGreaterThan(3); }
  });
});

describe("Yönetici 2FA (TOTP)", () => {
  it("kurulum → etkinleştirme → OTP'siz giriş reddedilir, doğru kodla girilir; RFC 6238 test vektörü", async () => {
    expect(totp("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", 59_000)).toBe("287082");       // RFC 6238 SHA1, T=59 → 94287082 (son 6 hane)
    const boot = (await admin({ password: "pw" })).token;
    await app.inject({ method: "POST", url: "/admin/admins", headers: A(boot), payload: { username: "iki2fa", password: "uzunparola123", role: "super" } });
    const tok = (await admin({ username: "iki2fa", password: "uzunparola123" })).token;
    const sec = (await app.inject({ method: "POST", url: "/admin/2fa/setup", headers: A(tok) })).json().secret;
    expect((await app.inject({ method: "POST", url: "/admin/2fa/enable", headers: A(tok), payload: { otp: "000000" } })).statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url: "/admin/2fa/enable", headers: A(tok), payload: { otp: totp(sec, clock.getTime()) } })).statusCode).toBe(200);
    const no = await app.inject({ method: "POST", url: "/admin/login", payload: { username: "iki2fa", password: "uzunparola123" } }); expect(no.statusCode).toBe(401); expect(no.json().error).toBe("otp_required");
    expect((await app.inject({ method: "POST", url: "/admin/login", payload: { username: "iki2fa", password: "uzunparola123", otp: "123456" } })).statusCode).toBe(401);
    expect((await app.inject({ method: "POST", url: "/admin/login", payload: { username: "iki2fa", password: "uzunparola123", otp: totp(sec, clock.getTime()) } })).statusCode).toBe(200);
  });
});

describe("Aşama 10 eksiği + ekonomi ayarı sunucuya uygulanır", () => {
  it("admin ekonomi ayarı sunucu hesabını değiştirir; varsayılana dönünce geri gelir; olay takvimi ve kapatma", async () => {
    const boot = (await admin({ password: "pw" })).token, { ECON } = await import("../../mobile-app/src/engine/xp"), { eventMult } = await import("../../mobile-app/src/engine/life");
    const ev = (await app.inject({ method: "GET", url: "/admin/events?day=100", headers: A(boot) })).json(); expect(ev.kinds.length).toBeGreaterThan(3); expect(ev.upcoming.length).toBeGreaterThan(0);
    expect((await app.inject({ method: "PUT", url: "/admin/economy", headers: { ...A(boot), "x-reason": "test gerekçe" }, payload: { opexMult: 1.5, eventScale: 0 } })).statusCode).toBe(200); expect(ECON.opexMult).toBe(1.5);
    let moved = false; for (let d = 0; d < 400; d += 3) if (eventMult(d, "bakkal", 34) !== 1) moved = true; expect(moved).toBe(false);       // eventScale 0 → olay etkisi yok
    expect((await app.inject({ method: "PUT", url: "/admin/economy", headers: { ...A(boot), "x-reason": "test gerekçe" }, payload: { eventScale: 3 } })).statusCode).toBe(400);
    await app.inject({ method: "POST", url: "/admin/economy/defaults", headers: { ...A(boot), "x-reason": "test gerekçe" } }); expect(ECON.opexMult).toBe(1); expect(ECON.eventScale).toBe(1);
    for (let d = 0; d < 400; d += 3) if (eventMult(d, "bakkal", 34) !== 1) moved = true; expect(moved).toBe(true);
  });
});

describe("Aşama 9 eksiği: pazar itirazı ve ikili yoğunlaşma", () => {
  it("yalnız işlem tarafı itiraz eder; admin karara bağlar ve bayraklar; aynı çift 5+ işlem şüpheli listesine düşer", async () => {
    const boot = (await admin({ password: "pw" })).token, a = await guest("dev-mkd-aaaa1"), b = await guest("dev-mkd-bbbb1"), c = await guest("dev-mkd-cccc1");
    const id = (t: string) => (JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString()) as any).sub as string; const A_ = id(a.token), B_ = id(b.token);
    const ids: number[] = []; for (let i = 0; i < 5; i++) ids.push(Number((await db.query<any>("insert into market_trades(buyer_id, seller_id, pid, qty, unit_price, fee, created_at) values ($1,$2,'un',10,100,5,$3) returning id", [A_, B_, new Date(clock.getTime() - 3600_000).toISOString()])).rows[0].id));
    const D = (tok: string, trade_id: number, text = "Ürün gelmedi sanki") => app.inject({ method: "POST", url: "/v1/market/dispute", headers: A(tok), payload: { trade_id, text } });
    expect((await D(c.token, ids[0])).statusCode).toBe(404);       // işlem tarafı değil
    expect((await D(a.token, ids[0])).statusCode).toBe(200); expect((await D(a.token, ids[0])).statusCode).toBe(409);
    const old = Number((await db.query<any>("insert into market_trades(buyer_id, seller_id, pid, qty, unit_price, fee, created_at) values ($1,$2,'un',1,1,0,$3) returning id", [A_, B_, new Date(clock.getTime() - 20 * 86400_000).toISOString()])).rows[0].id);
    expect((await D(a.token, old)).statusCode).toBe(409);       // 14 gün geçti
    const dl = (await app.inject({ method: "GET", url: "/admin/market/disputes", headers: A(boot) })).json().rows; expect(dl.length).toBe(1);
    expect((await app.inject({ method: "POST", url: `/admin/market/disputes/${dl[0].id}`, headers: A(boot), payload: { status: "resolved", admin_note: "İncelendi, tekrarlı işlem", flag_user: B_ } })).statusCode).toBe(200);
    expect((await db.query<any>("select flagged from users where id=$1", [B_])).rows[0].flagged).toBe(true);
    const s = (await app.inject({ method: "GET", url: "/admin/market/suspicious", headers: A(boot) })).json(); expect(s.rows.length).toBe(1); expect(s.rows[0].trades).toBe(5); expect(s.rows[0].one_way_pct).toBe(100);
  });
});
