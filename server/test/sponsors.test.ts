import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { buildApp } from "../src/app.js";
import { migrate, type Db } from "../src/db.js";
import type { FastifyInstance } from "fastify";

function pgliteDb(): Db { const p = new PGlite(); const mk = (c: any): Db => ({ query: async (t, params) => ({ rows: (await c.query(t, params as any[])).rows as any[] }), exec: async (s) => { await c.exec(s); }, tx: async (fn) => c.transaction(async (t: any) => fn(mk(t))), close: async () => { await p.close(); } } as Db); return mk(p); }
let app: FastifyInstance, db: Db, clock = Date.UTC(2026, 11, 21, 12, 0, 0), at = "";
beforeAll(async () => { db = pgliteDb(); await migrate(db); app = await buildApp({ db, jwtSecret: "test-secret-test-secret", adminPassword: "pw", adminDir: "/nonexistent", guestRateMax: 1000, rateScale: 1000, now: () => new Date(clock) }); at = (await app.inject({ method: "POST", url: "/admin/login", payload: { password: "pw" } })).json().token; });
afterAll(async () => { await app.close(); await db.close(); });
const H = (t: string) => ({ authorization: `Bearer ${t}` });
let n = 0; const user = async () => { const g = (await app.inject({ method: "POST", url: "/v1/auth/guest", payload: { device_id: `dev-sp-test-${++n}-xxxxxxxx` } })).json(); return g.token as string; };
const adm = (method: any, url: string, payload?: any) => app.inject({ method, url, headers: H(at), payload });
const show = async (tk: string, q: string) => (await app.inject({ method: "GET", url: `/v1/sponsors?${q}`, headers: H(tk) })).json().items as any[];

describe("Aşama 14: sponsor kampanyası", () => {
  let sid: number, cid: number, tk: string;
  beforeAll(async () => { tk = await user(); sid = (await adm("POST", "/admin/sponsors", { company: "Boğaz Kahve A.Ş.", contact: "gizli@firma.example", permit_note: "İzin belgesi no 123", notes: "sözleşme x" })).json().id; });
  it("doğrulama: https zorunlu, IP/localhost/kimlik bilgisi/yanlış uzantı reddedilir", async () => {
    const mk = (o: any) => adm("POST", "/admin/campaigns", { sponsor_id: sid, title: "Ist", countries: ["TR"], cities: [34], starts_at: new Date(clock).toISOString(), ends_at: new Date(clock + 86400_000).toISOString(), ...o });
    for (const bad of [{ click_url: "http://x.com/a" }, { click_url: "https://127.0.0.1/a" }, { click_url: "https://u:p@x.com/a" }, { image_url: "https://x.com/a.gif" }, { image_url: "javascript:alert(1)" }, { ends_at: new Date(clock - 1000).toISOString() }, { countries: [] }]) expect((await mk(bad)).statusCode, JSON.stringify(bad)).toBe(400);
    cid = (await mk({ image_url: "https://cdn.example.com/kahve.webp", click_url: "https://kahve.example.com/ist", description: "Boğaz'ın kahvesi", langs: ["tr"] })).json().id; expect(cid).toBeGreaterThan(0);
  });
  it("taslak/duraklatılmış görünmez; onaylanınca yalnız İstanbul + Türkçe + tarih aralığında görünür; başka il/ülke/dil görmez; süre bitince kalkar", async () => {
    expect(await show(tk, "country=TR&city=34&lang=tr")).toHaveLength(0);
    expect((await adm("POST", `/admin/campaigns/${cid}/status`, { status: "paused" })).statusCode).toBe(422); expect((await adm("POST", `/admin/campaigns/${cid}/status`, { status: "approved" })).statusCode).toBe(200);
    const items = await show(tk, "country=TR&city=34&lang=tr"); expect(items).toHaveLength(1); expect(items[0]).toMatchObject({ sponsor: "Boğaz Kahve A.Ş.", label: "Reklam / Sponsorlu" }); expect(JSON.stringify(items)).not.toMatch(/gizli|izin belgesi|sözleşme/i);       // özel alan sızmaz
    expect(await show(tk, "country=TR&city=6&lang=tr")).toHaveLength(0); expect(await show(tk, "country=DE&city=34&lang=tr")).toHaveLength(0); expect(await show(tk, "country=TR&city=34&lang=en")).toHaveLength(0);
    const pv = (await adm("GET", `/admin/campaigns/${cid}/preview?country=TR&city=6&lang=tr`)).json(); expect(pv.visible).toBe(false); expect(pv.reasons).toContain("şehir eşleşmiyor");
    clock += 2 * 86400_000; expect(await show(tk, "country=TR&city=34&lang=tr")).toHaveLength(0);          // süresi bitti → otomatik kalkar
    clock -= 2 * 86400_000;
  });
  it("öncelik, sıklık sınırı, telemetri (gösterim/tıklama) ve rapor/CSV; demo kampanya normal oyuncuya gösterilmez", async () => {
    const hi = (await adm("POST", "/admin/campaigns", { sponsor_id: sid, title: "Öncelikli", countries: ["TR"], cities: [], starts_at: new Date(clock).toISOString(), ends_at: new Date(clock + 86400_000).toISOString(), priority: 10, freq_cap: 2 })).json().id; await adm("POST", `/admin/campaigns/${hi}/status`, { status: "approved" });
    expect((await show(tk, "country=TR&city=34&lang=tr"))[0].title).toBe("Öncelikli");
    expect((await app.inject({ method: "POST", url: `/v1/sponsors/${hi}/click`, headers: H(tk), payload: { city: 34 } })).statusCode).toBe(422);        // gösterimsiz tıklama sayılmaz
    for (let i = 0; i < 3; i++) await app.inject({ method: "POST", url: `/v1/sponsors/${hi}/view`, headers: H(tk), payload: { city: 34 } });
    expect((await show(tk, "country=TR&city=34&lang=tr")).some((x) => x.title === "Öncelikli")).toBe(false);          // sıklık sınırı (2) doldu → bu oyuncuya bugün tekrar gösterilmez
    const rep = (await adm("GET", `/admin/campaigns/${hi}/report`)).json().rows[0]; expect(rep).toMatchObject({ city: 34, views: 2, clicks: 0 });           // 3. gösterim sıklık sınırı nedeniyle sayılmadı
    await app.inject({ method: "POST", url: `/v1/sponsors/${cid}/view`, headers: H(tk), payload: { city: 34 } }); expect((await app.inject({ method: "POST", url: `/v1/sponsors/${cid}/click`, headers: H(tk), payload: { city: 34 } })).json().counted).toBe(true);
    const csv = (await adm("GET", `/admin/campaigns/${cid}/report.csv`)).body; expect(csv.split("\n")[0]).toBe("city,views,unique_viewers,clicks,ctr_pct"); expect(csv).toContain("34,1,1,1,100");
    const demo = (await adm("POST", "/admin/campaigns", { sponsor_id: sid, title: "Örnek Sponsor", countries: ["TR"], starts_at: new Date(clock).toISOString(), ends_at: new Date(clock + 86400_000).toISOString(), priority: 99, is_demo: true })).json().id; await adm("POST", `/admin/campaigns/${demo}/status`, { status: "approved" });
    expect((await show(tk, "country=TR&city=34&lang=tr")).some((x) => x.title === "Örnek Sponsor")).toBe(false);
  });
  it("yerleşim bazlı telemetri: harita/işletme/sıralama gösterimi ayrı raporlanır; geçersiz yerleşim reddedilir", async () => {
    const id = (await adm("POST", "/admin/campaigns", { sponsor_id: sid, title: "Yerlesim", countries: ["TR"], freq_cap: 5, starts_at: new Date(clock).toISOString(), ends_at: new Date(clock + 86400_000).toISOString() })).json().id; await adm("POST", `/admin/campaigns/${id}/status`, { status: "approved" });
    for (const placement of ["home", "map", "map", "biz", "rank"]) await app.inject({ method: "POST", url: `/v1/sponsors/${id}/view`, headers: H(tk), payload: { city: 34, placement } });
    expect((await app.inject({ method: "POST", url: `/v1/sponsors/${id}/view`, headers: H(tk), payload: { city: 34, placement: "bilinmeyen" } })).statusCode).toBe(400);
    await app.inject({ method: "POST", url: `/v1/sponsors/${id}/click`, headers: H(tk), payload: { city: 34, placement: "map" } });
    const rows = (await adm("GET", `/admin/campaigns/${id}/placements`)).json().rows; expect(rows.find((r: any) => r.placement === "map")).toMatchObject({ views: 2, clicks: 1 }); expect(rows.map((r: any) => r.placement).sort()).toEqual(["biz", "home", "map", "rank"]);
  });
  it("silme yok: arşiv geri dönmez; admin dışı erişim yok", async () => {
    expect((await adm("POST", `/admin/campaigns/${cid}/status`, { status: "archived" })).statusCode).toBe(200); expect((await adm("POST", `/admin/campaigns/${cid}/status`, { status: "approved" })).statusCode).toBe(422); expect(await show(tk, "country=TR&city=34&lang=tr")).not.toContainEqual(expect.objectContaining({ id: cid }));
    expect((await app.inject({ method: "GET", url: "/admin/sponsors", headers: H(tk) })).statusCode).toBe(401);
  });
});
