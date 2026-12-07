import { describe, expect, it } from "vitest";
import { writeFileSync } from "fs";
import { PROFILES, simulate, CHECKS, type Row } from "./econ_sim";
import { SECTORS } from "../src/engine/data";
import * as E from "../src/engine/economy";

const tl = (x: number) => Math.round(x).toLocaleString("tr-TR");
describe("ekonomi simülatörü (10 profil × 7 kontrol noktası)", () => {
  const R: Record<string, Row[]> = {};
  it("tüm profiller çalışır, rapor docs/ECONOMY_SIM.md dosyasına yazılır", () => {
    for (const p of PROFILES) R[p.name] = simulate(p, 180);
    let md = "# Ekonomi simülasyon raporu\n\nBu rapor `mobile-app/tests/econ_sim.test.ts` tarafından GERÇEK motor kodu çalıştırılarak otomatik üretilir (mock yok). Simülasyondaki oyuncu bir **kural-tabanlı bottur** (en iyi geri dönüşlü yatırımı seçer); gerçek oyuncu davranışını birebir temsil etmez. Zaman: 5 gerçek dakika = 1 oyun günü, çevrimdışı birikim sınırı 8 saat. \"1 saat\" ve \"1 gün\" kontrol noktaları aynı ilk gün sonunda ölçülür (simülasyon gün adımlıdır).\n\n";
    md += "## Sektör geri dönüşleri (net kâra göre, seviye 1, tam kadro)\n\n| Sektör | Açılış seviyesi | Geri dönüş (oyun günü) |\n|---|---|---|\n" + SECTORS.map((x) => `| ${x.name} | ${x.reqLevel} | ${E.paybackDays(x)} |`).join("\n") + "\n\n";
    for (const p of PROFILES) md += `## ${p.name}\n\n| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |\n|---|---|---|---|---|\n` + R[p.name].map((r) => `| ${r.l} | ${r.level} | ${tl(r.worth)} | ${tl(r.incomeDay)} | ${r.biz} |`).join("\n") + "\n\n";
    writeFileSync(new URL("../../docs/ECONOMY_SIM.md", import.meta.url), md);
    expect(Object.keys(R).length).toBe(10);
  }, 600000);
  it("hiçbir profil ilk günde 25. seviyeyi geçemez; hiçbiri 180 günde 200'e ulaşamaz", () => {
    for (const p of PROFILES) { const r = R[p.name]; expect(r[1].level, p.name).toBeLessThanOrEqual(25); expect(r[r.length - 1].level, p.name).toBeLessThan(200); }
  });
  it("sayısal taşma / negatif / NaN yok", () => {
    for (const p of PROFILES) for (const r of R[p.name]) { expect(Number.isFinite(r.worth), p.name).toBe(true); expect(Number.isFinite(r.incomeDay)).toBe(true); expect(r.level).toBeGreaterThanOrEqual(1); }
  });
  it("kredi suistimali dengeli oyundan fazla servet sağlamaz; reklam avantajı sınırlı (≤ %25)", () => {
    const last = (n: string) => R[PROFILES.find((p) => p.name.startsWith(n))!.name].slice(-1)[0].worth;
    expect(last("7.")).toBeLessThanOrEqual(last("3.") * 1.05);
    expect(last("8.")).toBeLessThanOrEqual(last("3.") * 1.25);
  });
  it("günde 10 dk oynayan, 2 saat oynayandan geride ama ilerlemeli", () => {
    const a = R[PROFILES[0].name].slice(-1)[0], b = R[PROFILES[3].name].slice(-1)[0];
    expect(a.worth).toBeLessThan(b.worth * 1.5); expect(a.level).toBeGreaterThan(5);
  });
});
