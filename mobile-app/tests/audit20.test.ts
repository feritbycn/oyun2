import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as B from "../src/engine/bankops";
import { CONFIG, SECTORS } from "../src/engine/data";
import { playerLevel } from "../src/engine/xp";
const T0 = 1_700_000_000_000;
/** Aşama 1/20 (yeni şartname) denetim ölçümleri: HEAD'de gerçek motoru çalıştırır, bulguları sayıyla doğrular. Hiçbir şeyi değiştirmez. */
describe("20 aşama · Aşama 1: HEAD denetimi (ölçüm)", () => {
  const out: Record<string, unknown> = {};
  it("başlangıç, zaman profili, işletme alımı (sahiplik mi kira mı), kredi tavanı, marj", () => {
    const s = E.newGame("A", T0);
    out.baslangicNakit = s.money; out.dayRealSec = CONFIG.dayRealSec; out.sektorSayisi = SECTORS.length;
    out.kredi_yeni = B.creditLimit(s).limit;
    const s2 = structuredClone(s); s2.xp = 1e6; s2.money = 1e9; const r: any = E.buyBusiness(s2, "bakkal", 1); const b = r.s.businesses[0];
    out.satinAlmaBedeli = 1e9 - r.s.money; out.isletmeDegeri = E.businessValue(b); out.mulkSahipligi = !("rent" in b);
    // seviye 5, 1 işletme, yeni oyuncu: kredi limiti
    const s3 = structuredClone(r.s); s3.money = 20000; s3.xp = 5000; out.seviye = playerLevel(s3.xp); out.kredi_seviye = B.creditLimit(s3).limit;
    out.krediCooldownGercekMs = B.LOAN_COOLDOWN_REAL_MS;
    // marj: hiçbir sektörde günlük net marj >= %25 üstüne çıkmaz mı
    let maxM = 0; for (const sec of SECTORS) { const x = structuredClone(s2); const q: any = E.buyBusiness(x, sec.id, 1); if (!q?.s) continue; const bb = q.s.businesses[0]; const e = E.expenseBreakdown(bb, 48000, 0, 1); maxM = Math.max(maxM, e.net / e.gross); }
    out.enYuksekNetMarj = Math.round(maxM * 1000) / 1000;
    console.log("AUDIT20", JSON.stringify(out));
    expect(out.dayRealSec).toBeGreaterThan(0);
  });
});
