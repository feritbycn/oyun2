import { describe, expect, it } from "vitest";
import * as L from "../src/engine/lease";
import * as E from "../src/engine/economy";
import { SECTORS } from "../src/engine/data";
import { CITIES } from "../src/engine/cities";
describe("20 aşama · Aşama 3: kira motoru", () => {
  it("8 mekân seviyesi, kira seviyeyle artar; plaza 8 küçük sektöre zorunlu/uygun değil", () => {
    expect(L.TIERS.length).toBe(8); const r = [1, 2, 3, 4, 5, 6, 7, 8].map((t) => L.monthlyRent("cay", 34, t, "standart")); for (let i = 1; i < 8; i++) expect(r[i]).toBeGreaterThan(r[i - 1]);
    const q = L.quoteLease("cay", 34, 8, "standart", 100); expect(q.ok).toBe(false); expect(q.reasons.join()).toMatch(/en fazla/);
  });
  it("kira = şehir × alan × sektör × bölge × talep: merkez bölgesi standarttan, büyükşehir kırsaldan pahalı", () => {
    expect(L.monthlyRent("kafe", 34, 2, "merkez")).toBeGreaterThan(L.monthlyRent("kafe", 34, 2, "standart")); expect(L.monthlyRent("kafe", 34, 2, "standart")).toBeGreaterThan(L.monthlyRent("kafe", 34, 2, "kirsal"));
    const small = CITIES.filter((c) => c.size < 0.3)[0]; expect(L.monthlyRent("kafe", 34, 1, "standart")).toBeGreaterThan(L.monthlyRent("kafe", small.id, 1, "standart"));
  });
  it("bölge şehre uygunsa açılır: küçük ilde prestij/AVM yok", () => {
    const small = CITIES.filter((c) => c.size < 0.3)[0]; expect(L.zoneOk(small.id, "prestij")).toBe(false); expect(L.zoneOk(small.id, "avm")).toBe(false); expect(L.zoneOk(34, "avm")).toBe(true);
  });
  it("teklif toplamı = depozito + ilk ay + kurulum + ruhsat; seviye kapısı; tüm sektörler için ilk kademe kota dışı hata vermez", () => {
    const q = L.quoteLease("cay", 34, 1, "standart", 1); expect(q.ok).toBe(true); expect(q.total).toBe(q.deposit + q.firstMonth + q.fit + q.licence); expect(q.deposit).toBe(q.rent * 2);
    expect(L.quoteLease("cay", 34, 2, "standart", 1).reasons.join()).toMatch(/seviyesi/);
    for (const s of SECTORS) { const x = L.quoteLease(s.id, 34, 1, "standart", 100); expect(Number.isFinite(x.rent) && x.rent > 0, s.id).toBe(true); }
  });
  it("yıllık zam: örnek 10k kira, %8 enflasyon + %2 katkı → 11k; ilk yıl yalnız enflasyon; negatif reel büyüme ceza değil", () => {
    expect(L.applyRaise(10000, L.raisePct(800, 0.08).bp)).toBe(11000);       // 0.08 × %25 = %2
    expect(L.raisePct(800, null).bp).toBe(800); expect(L.raisePct(800, -0.3).bp).toBe(800); expect(L.raisePct(0, -0.3).bp).toBe(0);
    expect(L.raisePct(800, 2).bp).toBe(2000);       // sözleşme üst sınırı %20
    expect(L.raisePct(800, 0.08).why).toContain("reel ciro katkısı"); expect(L.applyRaise(10000, 0)).toBe(10000);
  });
  it("reel büyüme enflasyondan arındırılır; veri yoksa null", () => {
    expect(L.realGrowth(120, 100, 0)).toBeCloseTo(0.2, 9); expect(L.realGrowth(108, 100, 800)).toBeCloseTo(0, 9); expect(L.realGrowth(10, 0, 800)).toBeNull();
  });
  it("kapatma uzlaşması: iade tek sefer, ödenmemiş/hasar düşülür, negatif iade yok", () => {
    expect(L.settleClose(30000, 5000, 2000)).toEqual({ refund: 23000, shortfall: 0 }); expect(L.settleClose(1000, 5000, 0)).toEqual({ refund: 0, shortfall: 4000 });
  });
  it("taşınma süreleri 5/15/30/60/120 dk; önizleme yeni kira, depozito farkı ve eski depozito iadesini gösterir", () => {
    expect([1, 5, 6, 10, 11, 20, 21, 50, 51, 99].map(L.moveMinutes)).toEqual([5, 5, 15, 15, 30, 30, 60, 60, 120, 120]);
    const m = L.quoteMove("kafe", 34, { tier: 1, zone: "standart", rent: 1000, deposit: 2000, level: 12, invested: 10000 }, { tier: 2, zone: "merkez" }, 50);
    expect(m.downMinutes).toBe(30); expect(m.moveCost).toBe(800); expect(m.refundOld).toBe(2000); expect(m.rentDiff).toBe(m.rent - 1000); expect(m.depositDiff).toBe(m.deposit - 2000);
  });
  it("kiralık işletmede eski gider payındaki kira çift sayılmaz (gider düşer), diğer her şey aynı", () => {
    const base: any = { uid: "b1", type: "kafe", city: 34, name: "x", level: 3, stars: 1, staff: 1, pending: 0, founded: 0, invested: 1000, totalEarned: 0 };
    const a = E.opexPerDay(base), b = E.opexPerDay({ ...base, lease: { id: "1", tier: 1, zone: "standart" } }); expect(b).toBeLessThan(a); expect(b / a).toBeCloseTo(1 - E.leaseRentShare("kafe"), 9);
  });
});
