import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import type { FastifyInstance } from "fastify";
import { moderate, detectLang } from "../src/moderation.js";
import type { TranslateProvider } from "../src/community.js";

function pgliteDb(): Db { const p = new PGlite(); const mk = (c: any): Db => ({ query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }), exec: async (s) => { await c.exec(s); }, tx: async (fn) => c.transaction(async (t: any) => fn(mk(t))), close: async () => { await p.close(); } } as Db); return mk(p); }
let app: FastifyInstance, noProv: FastifyInstance, db: Db, clock = Date.UTC(2026, 11, 21, 12, 0, 0);
const mock: TranslateProvider = { name: "mock", real: false, translate: async (t, _f, to) => `[${to}] ${t}` };
const calls: string[] = []; const spy: TranslateProvider = { name: "spy", real: false, translate: async (t, _f, to) => { calls.push(t); return `[${to}] ${t}`; } };
beforeAll(async () => { db = pgliteDb(); await migrate(db); app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000, rateScale: 1000, now: () => new Date(clock), translate: spy });
  noProv = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000, rateScale: 1000, now: () => new Date(clock), translate: null }); });
afterAll(async () => { await app.close(); await noProv.close(); await db.close(); });
const H = (t: string) => ({ authorization: `Bearer ${t}` });
let n = 0;
async function user(name: string) { const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: `dev-cm-test-${++n}-xxxxxxxx` } })).json(); const me = (await app.inject({ method: "GET", url: "/v1/me/code", headers: H(g.token) })).json(); const id = (JSON.parse(Buffer.from(g.token.split(".")[1], "base64url").toString()) as any).sub; await db.query("update users set username=$2 where id=$1", [id, name]); return { token: g.token as string, id, code: me.code as string }; }
const post = (t: string, url: string, payload: any = {}, a = app) => a.inject({ method: "POST", url, headers: H(t), payload });
const get = async (t: string, url: string, a = app) => (await a.inject({ method: "GET", url, headers: H(t) })).json();
const tick = (ms = 2000) => { clock += ms; };
const adminTok = async () => (await app.inject({ method: "POST", url: "/admin/login", payload: { password: "pw" } })).json().token as string;

describe("moderasyon (saf)", () => {
  it("uzunluk, bağlantı, kişisel bilgi, çocuk güvenliği, XSS, çok dilli küfür", () => {
    expect(moderate("a".repeat(251)).ok).toBe(false); expect(moderate("a".repeat(250)).ok).toBe(true);
    for (const t of ["bak www.site.com", "https://x.io/a", "t.me/grup", "beni ara 0532 123 45 67", "mail: ali@gmail.com", "TR33 0006 1005 1978 6457 8413 26", "adresim şurası", "i am 12 years old", "ekle @kullanici"]) expect(moderate(t).ok, t).toBe(false);
    const x: any = moderate("<script>alert(1)</script> selam"); expect(x.ok).toBe(true); expect(x.text).not.toMatch(/[<>]/);
    const b: any = moderate("you are a bitch"); expect(b.ok).toBe(true); expect(b.masked).toBe(true); expect(b.text).toContain("*****");
    expect(moderate("Merhaba nasılsın").ok).toBe(true);
  });
  it("dil algısı", () => { expect(detectLang("Merhaba nasılsın")).toBe("tr"); expect(detectLang("Hello, thanks a lot")).toBe("en"); expect(detectLang("Danke schön, ich komme")).toBe("de"); expect(detectLang("こんにちは")).toBe("ja"); expect(detectLang("Привет")).toBe("ru"); expect(detectLang("مرحبا")).toBe("ar"); expect(detectLang("xyz")).toBe("und"); });
});

describe("Aşama 11: sohbet (iki hesap, farklı ülke/dil)", () => {
  let a: any, b: any, c: any;
  beforeAll(async () => { a = await user("Ayse"); b = await user("Hans"); c = await user("Cem");
    await app.inject({ method: "PUT", url: "/v1/community/prefs", headers: H(a.token), payload: { country: "TR", ui_lang: "tr" } }); await app.inject({ method: "PUT", url: "/v1/community/prefs", headers: H(b.token), payload: { country: "DE", ui_lang: "de" } }); });
  it("kimliksiz yazılamaz; global kanalda iki ülke sohbet eder; isim sunucudan gelir", async () => {
    expect((await app.inject({ method: "POST", url: "/v1/chat/global", payload: { text: "x" } })).statusCode).toBe(401);
    expect((await post(a.token, "/v1/chat/global", { text: "Merhaba nasılsın" })).statusCode).toBe(200); tick();
    expect((await post(b.token, "/v1/chat/global", { text: "Hallo, danke schön" })).statusCode).toBe(200);
    const r = await get(a.token, "/v1/chat/global"); expect(r.rows.map((x: any) => x.name)).toEqual(["Ayse", "Hans"]); expect(r.rows[1].lang).toBe("de"); expect(r.rows[0].mine).toBe(true);
  });
  it("ülke kanalı: yalnız seçili ülkeye yazılır, okuma serbest; klan kanalı üyelik ister", async () => {
    expect((await post(a.token, "/v1/chat/country:DE", { text: "selam" })).statusCode).toBe(403); tick(); expect((await post(a.token, "/v1/chat/country:TR", { text: "selam millet" })).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/v1/chat/country:TR", headers: H(b.token) })).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/v1/chat/clan", headers: H(a.token) })).statusCode).toBe(403);
    expect((await post(c.token, "/v1/chat/country:TR", { text: "x yy" })).statusCode).toBe(403);     // ülke seçmemiş
  });
  it("flood, tekrar, uzunluk, bağlantı ve ihlal sonrası otomatik susturma + itiraz", async () => {
    tick(); expect((await post(a.token, "/v1/chat/global", { text: "bir" })).statusCode).toBe(200);
    expect((await post(a.token, "/v1/chat/global", { text: "iki" })).statusCode).toBe(429);       // 1,5 sn altı
    tick(); expect((await post(a.token, "/v1/chat/global", { text: "bir" })).statusCode).toBe(422);   // tekrar
    expect((await post(c.token, "/v1/chat/global", { text: "x".repeat(300) })).statusCode).toBe(422);
    for (let i = 0; i < 5; i++) { tick(); expect((await post(c.token, "/v1/chat/global", { text: "bak www.reklam.com " + i })).statusCode).toBe(422); }
    tick(); const m = await post(c.token, "/v1/chat/global", { text: "normal mesaj" }); expect(m.statusCode).toBe(403); expect(m.json().until).toBeTruthy();
    expect((await post(c.token, "/v1/chat/appeal", { text: "Yanlışlıkla oldu lütfen kaldırın" })).statusCode).toBe(200);
    const at = await adminTok(); const ap = (await app.inject({ method: "GET", url: "/admin/chat/appeals", headers: H(at) })).json(); expect(ap.rows.length).toBeGreaterThan(0);
    await app.inject({ method: "POST", url: `/admin/chat/appeals/${c.id}/accept`, headers: H(at) }); tick(); expect((await post(c.token, "/v1/chat/global", { text: "tekrar buradayım" })).statusCode).toBe(200);
    const au = (await app.inject({ method: "GET", url: "/admin/chat/audit", headers: H(at) })).json().rows.map((x: any) => x.action); expect(au).toContain("auto_mute"); expect(au).toContain("appeal_accept");
  });
  it("rapor: 3 farklı oyuncu → mesaj gizlenir; kendi mesajı raporlanamaz; engellenenin mesajı görünmez", async () => {
    tick(); const id = (await post(b.token, "/v1/chat/global", { text: "tartışmalı mesaj" })).json().id;
    expect((await post(b.token, "/v1/chat/report", { msg_id: id, reason: "spam" })).statusCode).toBe(422);
    const d = await user("Dilek"), e = await user("Emre");
    expect((await post(a.token, "/v1/chat/report", { msg_id: id, reason: "hakaret" })).json().hidden).toBe(false); await post(d.token, "/v1/chat/report", { msg_id: id, reason: "hakaret" });
    expect((await post(e.token, "/v1/chat/report", { msg_id: id, reason: "hakaret" })).json().hidden).toBe(true);
    expect((await get(a.token, "/v1/chat/global")).rows.some((x: any) => x.id === id)).toBe(false);
    tick(); await post(b.token, "/v1/chat/global", { text: "başka mesaj" }); await post(d.token, "/v1/chat/block", { user_id: b.id });
    expect((await get(d.token, "/v1/chat/global")).rows.some((x: any) => x.name === "Hans")).toBe(false); expect((await get(e.token, "/v1/chat/global")).rows.some((x: any) => x.name === "Hans")).toBe(true);
  });
  it("admin susturma ve mesaj gizleme", async () => {
    const at = await adminTok(); const f = await user("Fatma"); tick(); const id = (await post(f.token, "/v1/chat/global", { text: "selam herkese" })).json().id;
    await app.inject({ method: "DELETE", url: `/admin/chat/msg/${id}`, headers: H(at) }); expect((await get(a.token, "/v1/chat/global")).rows.some((x: any) => x.id === id)).toBe(false);
    await app.inject({ method: "POST", url: "/admin/chat/mute", headers: H(at), payload: { user_id: f.id, minutes: 30, reason: "test" } }); tick(); expect((await post(f.token, "/v1/chat/global", { text: "yaz" })).statusCode).toBe(403);
    expect((await app.inject({ method: "POST", url: "/admin/chat/mute", headers: H(a.token), payload: { user_id: f.id, minutes: 30, reason: "test" } })).statusCode).toBe(401);   // oyuncu admin değil
  });
});

describe("Aşama 11: çeviri", () => {
  let a: any, b: any, msgId: number;
  beforeAll(async () => { a = await user("Tr1"); b = await user("De1"); await app.inject({ method: "PUT", url: "/v1/community/prefs", headers: H(b.token), payload: { ui_lang: "de" } }); tick(); msgId = (await post(a.token, "/v1/chat/global", { text: "Merhaba nasılsın arkadaşlar" })).json().id; });
  it("sağlayıcı yoksa sahte çeviri yok: 503 + orijinal", async () => {
    const r = await post(b.token, "/v1/chat/translate", { msg_id: msgId }, noProv); expect(r.statusCode).toBe(503); expect(r.json().error).toBe("Çeviri geçici olarak kullanılamıyor"); expect(r.json().original.text).toContain("Merhaba");
    expect((await get(b.token, "/v1/translate/status", noProv)).available).toBe(false);
  });
  it("sağlayıcı varken çeviri + orijinal korunur + önbellek (sağlayıcı bir kez çağrılır)", async () => {
    const r = (await post(b.token, "/v1/chat/translate", { msg_id: msgId })).json(); expect(r.translated.startsWith("[de]")).toBe(true); expect(r.original.text).toContain("Merhaba"); expect(r.note).toBe("Çevrilmiş mesaj"); expect(r.provider).toBe("spy");
    const before = calls.length; const r2 = (await post(b.token, "/v1/chat/translate", { msg_id: msgId })).json(); expect(r2.cached).toBe(true); expect(calls.length).toBe(before);
    expect((await get(b.token, "/v1/translate/status")).real).toBe(false);     // mock/gerçek ayrımı görünür
    expect((await post(a.token, "/v1/chat/translate", { msg_id: msgId, target: "tr" })).statusCode).toBe(422);     // zaten aynı dilde
  });
  it("özel mesaj onay olmadan dış servise gönderilmez", async () => {
    await post(a.token, "/v1/friends/request", { user_id: b.id }); await post(b.token, `/v1/friends/${a.id}/accept`); tick();
    const id = (await post(a.token, `/v1/chat/dm:${b.id}`, { text: "Özel mesajım var sana" })).json().id; const before = calls.length;
    const r = await post(b.token, "/v1/chat/translate", { msg_id: id }); expect(r.statusCode).toBe(422); expect(r.json().needs_consent).toBe(true); expect(calls.length).toBe(before);
    expect((await post(b.token, "/v1/chat/translate", { msg_id: id, consent: true })).statusCode).toBe(200);
    const x = await user("Yabanci"); expect((await post(x.token, "/v1/chat/translate", { msg_id: id, consent: true })).statusCode).toBe(403);     // üçüncü kişi DM'i çeviremez
  });
});

describe("Aşama 11: arkadaşlık", () => {
  it("arama (ad/kod), istek, kabul, DM, çevrimiçi gizlilik, engelle", async () => {
    const a = await user("Arkadas1"), b = await user("Arkadas2"), z = await user("Yabanci2");
    expect((await get(a.token, "/v1/players/search?q=Arkadas2")).rows[0].id).toBe(b.id); expect((await get(a.token, `/v1/players/search?q=${b.code}`)).rows[0].id).toBe(b.id);
    expect((await post(a.token, "/v1/friends/request", { code: b.code })).statusCode).toBe(200); expect((await post(a.token, "/v1/friends/request", { code: b.code })).statusCode).toBe(409);
    expect((await post(a.token, "/v1/friends/request", { user_id: a.id })).statusCode).toBe(422);
    expect((await get(b.token, "/v1/friends")).incoming.length).toBe(1);
    expect((await post(a.token, `/v1/chat/dm:${b.id}`, { text: "arkadaş değiliz henüz" })).statusCode).toBe(403);     // kabulden önce DM yok
    expect((await post(b.token, `/v1/friends/${a.id}/accept`)).statusCode).toBe(200); tick();
    expect((await post(a.token, `/v1/chat/dm:${b.id}`, { text: "selam dostum" })).statusCode).toBe(200); expect((await get(b.token, `/v1/chat/dm:${a.id}`)).rows[0].text).toBe("selam dostum");
    expect((await app.inject({ method: "GET", url: `/v1/chat/dm:${a.id}`, headers: H(z.token) })).statusCode).toBe(403);
    expect((await get(a.token, "/v1/friends")).friends[0].online).toBe(true);
    await app.inject({ method: "PUT", url: "/v1/community/prefs", headers: H(b.token), payload: { show_online: false } }); expect((await get(a.token, "/v1/friends")).friends[0].online).toBeUndefined();
    await post(a.token, "/v1/chat/block", { user_id: b.id }); expect((await get(a.token, "/v1/friends")).friends.length).toBe(0); tick(); expect((await post(b.token, `/v1/chat/dm:${a.id}`, { text: "hala yazıyorum" })).statusCode).toBe(403);
    expect((await post(b.token, "/v1/friends/request", { user_id: a.id })).statusCode).toBe(403);
  });
});

describe("Aşama 11: push kuyruğu", () => {
  it("token + tercih + dedup + sessiz saat; sağlayıcı yok → 'no_provider' (sahte gönderim yok)", async () => {
    const a = await user("PushA"), b = await user("PushB");
    expect((await post(b.token, "/v1/push/token", { token: "x".repeat(30), platform: "android" })).statusCode).toBe(200);
    await post(a.token, "/v1/friends/request", { user_id: b.id }); await db.query("update users set last_seen=now() where id=$1", [a.id]);
    let o = (await db.query<any>("select status, kind from push_outbox where user_id=$1", [b.id])).rows; expect(o.length).toBe(1); expect(o[0].status).toBe("no_provider");
    const d = await user("PushC"); await post(d.token, "/v1/friends/request", { user_id: b.id }); await app.inject({ method: "PUT", url: "/v1/push/prefs", headers: H(b.token), payload: { kinds: { friend: false } } });
    const e = await user("PushD"); await post(e.token, "/v1/friends/request", { user_id: b.id }); o = (await db.query<any>("select * from push_outbox where user_id=$1", [b.id])).rows; expect(o.length).toBe(2);     // 3. istek tercih kapalı
    const p = await get(b.token, "/v1/push/prefs"); expect(p.provider).toBeNull();
    expect((await post(b.token, "/v1/push/token", { token: "kısa", platform: "android" })).statusCode).toBe(400);
  });
});
