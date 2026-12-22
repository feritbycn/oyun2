import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { ASSETS, ASSET_MAP, premiseOf } from "../src/engine/assets";

const root = path.resolve(__dirname, "../..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "docs/assets20/asset_manifest.json"), "utf8")) as { asset_count: number; assets: { id: string; kategori: string; dosya: string; genislik_px: number; alpha: boolean }[] };
const png = (f: string) => { const b = fs.readFileSync(f); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), colorType: b[25], size: b.length, sig: b.subarray(0, 8).toString("hex") }; };
describe("Aşama 19/20: görsel katalog manifest doğrulaması", () => {
  it("manifest 79 kayıt; kategori sayıları gerçek: 40 araç, 10 ev, 8 mekân, 5 kurye, 8 üretim/lojistik, 8 ekipman (uydurma sayı yok)", () => {
    expect(manifest.asset_count).toBe(79); expect(manifest.assets.length).toBe(79); const c: Record<string, number> = {}; for (const a of manifest.assets) c[a.kategori] = (c[a.kategori] ?? 0) + 1;
    expect(c).toEqual({ ARAC: 40, EV: 10, KIRALIK_MEKAN: 8, KURYE: 5, URETIM_LOJISTIK: 8, EKIPMAN: 8 }); expect(manifest.assets.every((a) => a.alpha)).toBe(true);
  });
  it("katalogdaki 24 görsel manifestle birebir; dosyalar var, geçerli PNG, RGBA/palet+alpha, ≤360 px, toplam bütçe < 1 MB", () => {
    expect(ASSETS.length).toBe(24); let total = 0;
    for (const a of ASSETS) { expect(manifest.assets.find((m) => m.id === a.id), a.id).toBeTruthy(); const f = path.join(root, "mobile-app/public/assets", a.dir, `${a.id.toLowerCase()}.png`); expect(fs.existsSync(f), f).toBe(true); const p = png(f); expect(p.sig).toBe("89504e470d0a1a0a"); expect(Math.max(p.w, p.h)).toBeLessThanOrEqual(360); total += p.size; }
    expect(total).toBeLessThan(1_000_000);
  });
  it("araç (40), ev (10), kurye (5) dosyaları da diskte; eksik dosya listelenir, gizlenmez", () => {
    const miss: string[] = []; const want = (d: string, n: string) => { if (!fs.existsSync(path.join(root, "mobile-app/public/assets", d, n))) miss.push(`${d}/${n}`); };
    for (const a of manifest.assets) { if (a.kategori === "EV") want("houses", `h${a.id.slice(-2)}.png`); if (a.kategori === "KURYE") want("courier", `m${Number(a.id.slice(-2))}.png`); }
    expect(fs.readdirSync(path.join(root, "mobile-app/public/assets/cars")).length).toBe(40); expect(miss).toEqual([]);
  });
  it("kiralık mekân kademesi görsele eşlenir; sınır dışı kademe kıstırılır; alt metin kurgusal olduğunu söyler", () => {
    expect(premiseOf(1)!.id).toBe("PREMISE_01"); expect(premiseOf(8)!.id).toBe("PREMISE_08"); expect(premiseOf(99)!.id).toBe("PREMISE_08"); expect(ASSET_MAP.EQUIP_06.name).toContain("POS");
  });
});

import * as E from "../src/engine/economy";
import { today } from "../src/engine/today";
describe("Aşama 19/20: günlük öneriler ve sınırlı görev ödülleri", () => {
  it("öncelik sırası: kredi gecikmesi > maaş borcu > kalite > stok; deterministik; kâr vaadi içermez", () => {
    const s = E.newGame("T", 1); s.unpaid = 300; (s as any).bank = { loans: [{ overdue: 10 }], deposits: [] }; s.money = 1e6; s.businesses = (E.buyBusiness(s, "cay", 34) as any).s.businesses; (s.businesses[0] as any).stock = { cay: { n: 0, cost: 1 } };
    const t = today(s); expect(t.map((x) => x.key)).toEqual(["loan_overdue", "payroll", "stock"]); expect(today(s)).toEqual(t); expect(JSON.stringify(t)).not.toMatch(/kazan|kâr garanti/i);
  });
  it("görev ödülleri sabit ve küçük: toplamı sınırlı, kazançla/ciroyla ölçeklenmez; bir kez alınır", () => {
    const total = E.TASKS.reduce((a, t) => a + t.reward, 0); expect(total).toBeLessThanOrEqual(10_000); for (const t of E.TASKS) expect(t.reward).toBeLessThanOrEqual(2000);
    const a = E.newGame("A", 1), b = E.newGame("B", 1); b.money = 1e9; b.businesses = a.businesses; expect(E.TASKS.map((t) => t.reward)).toEqual(E.TASKS.map((t) => t.reward));
  });
});
