import { describe, expect, it } from "vitest";
import * as M from "../src/engine/money";
import * as C from "../src/engine/calendar";
describe("Aşama 2/20 · para politikası", () => {
  it("toMinor ikili kayma yuvarlama açığı yaratmaz; tek yuvarlama kuralı sıfırdan uzağa", () => {
    expect(M.toMinor(1.005)).toBe(101); expect(M.toMinor(0.1 + 0.2)).toBe(30); expect(M.toMinor(-2.5 / 100)).toBe(-3); expect(M.toMinor(19.99)).toBe(1999);
    expect(() => M.toMinor(NaN)).toThrow(); expect(() => M.toMinor(Infinity)).toThrow();
  });
  it("mulBp tam sayı baz puan: %25 tavan 100.000 TL'de tam 25.000 TL; yarım kuruş yukarı", () => {
    expect(M.mulBp(M.toMinor(100000), 2500)).toBe(M.toMinor(25000)); expect(M.mulBp(5, 5000)).toBe(3); expect(M.mulBp(-5, 5000)).toBe(-3); expect(() => M.mulBp(1, 0.5)).toThrow();
  });
  it("taşma ve güvenli olmayan sayı reddedilir (negatif/overflow)", () => {
    expect(() => M.addM(M.MAX_MINOR, 1)).toThrow(); expect(() => M.assertMinor(1.5)).toThrow(); expect(() => M.mulBp(M.MAX_MINOR, 20000)).toThrow();
  });
  it("allocate toplamı korur: para yaratılmaz/yok olmaz (özellik testi, 2000 rastgele)", () => {
    let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    for (let i = 0; i < 2000; i++) { const total = Math.floor(rnd() * 1e9), n = 1 + Math.floor(rnd() * 9), w = Array.from({ length: n }, () => rnd() + 0.01); const a = M.allocate(total, w); expect(a.reduce((x, y) => x + y, 0)).toBe(total); expect(a.every((v) => v >= 0)).toBe(true); }
  });
  it("addM/subM ters işlem: a+b-b = a", () => { for (const a of [0, 1, 99, 123456789]) for (const b of [0, 7, 100000]) expect(M.subM(M.addM(a, b), b)).toBe(a); });
});
describe("Aşama 2/20 · oyun takvimi", () => {
  it("v2 profili: 30 gerçek dk = 1 gün, 15 gerçek saat = 1 ay, 7,5 gerçek gün = 1 yıl", () => {
    const p = C.TIME_V2; expect(C.dayMs(p)).toBe(1800000); expect(C.gameDaysToRealSec(p, p.daysPerMonth) / 3600).toBe(15); expect(C.gameDaysToRealSec(p, p.daysPerYear) / 86400).toBe(7.5);
  });
  it("v1 (eski kayıtlar) bozulmaz: 5 gerçek dk = 1 gün", () => { expect(C.dayMs(C.TIME_V1)).toBe(300000); });
  it("dönem anahtarı gün/ay/yıl sınırında benzersiz ve kararlı (aynı dönem iki kez aynı anahtar)", () => {
    const p = C.TIME_V2; expect(C.periodKey(p, "month", 29.99)).toBe(C.periodKey(p, "month", 0)); expect(C.periodKey(p, "month", 30)).not.toBe(C.periodKey(p, "month", 29.99)); expect(C.periodKey(p, "year", 360)).toBe("v2:year:1");
  });
  it("etiketler gerçek/oyun ayrımını açıkça söyler", () => { expect(C.realLabel(1800)).toBe("30 dk (gerçek)"); expect(C.gameLabel(C.TIME_V2, 45)).toContain("oyun ayı"); expect(C.gameLabel(C.TIME_V2, 3)).toContain("oyun günü"); });
  it("haftalık sınır Pazartesi 00:00 TR (=Pazar 21:00 UTC); saat dilimi/cihaz saati farkı etkilemez", () => {
    const mon = Date.UTC(2026, 11, 21, 0, 0, 0) - 3 * 3600000;      // 21 Aralık 2026 Pazartesi 00:00 TR
    expect(C.weekStartTR(mon)).toBe(mon); expect(C.weekStartTR(mon + 6 * 86400000 + 86399000)).toBe(mon); expect(C.weekStartTR(mon - 1)).toBe(mon - 7 * 86400000); expect(C.weekEndTR(mon)).toBe(mon + 7 * 86400000);
  });
  it("saat geri sarma: monoton zaman geriye gitmez", () => { expect(C.monotonic(1000, 500)).toBe(1000); expect(C.monotonic(1000, 2000)).toBe(2000); });
});
