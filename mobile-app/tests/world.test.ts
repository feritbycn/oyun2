import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import { CITIES, CITY_MAP } from "../src/engine/cities";
import { COUNTRIES, cityIdOf, countryOfCity, entryCheck, fmtLocal, toLocal, DISPLAY_RATES } from "../src/engine/world";
import { ALL_KEYS, DICT, LOCALES, suggest, t } from "../src/ui/i18n";

const base = () => { const s = E.newGame("W", 1); s.xp = 1e9; s.money = 1e12; return s; };
describe("Aşama 5: dünya", () => {
  it("81 il korunur, Türkiye varsayılan; yabancı şehir kimlikleri çakışmaz", () => {
    expect(CITIES).toHaveLength(81); expect(countryOfCity(34).id).toBe("TR");
    const ids = COUNTRIES.flatMap((c) => c.cities.map((_, i) => cityIdOf(c.id, i))); expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) { expect(id).toBeGreaterThan(1000); expect(CITY_MAP[id]).toBeTruthy(); }
  });
  it("TR + en az 6 ek ülke oynanabilir (≥4 şehir); istenen ülkeler listede", () => {
    const ok = COUNTRIES.filter((c) => c.enabled && c.id !== "TR" && c.cities.length >= 4); expect(ok.length).toBeGreaterThanOrEqual(6);
    for (const id of ["DE", "GB", "US", "AE", "CN", "JP", "FR", "NL", "SA", "IT", "ES", "AZ", "KR", "IN"]) expect(COUNTRIES.some((c) => c.id === id)).toBe(true);
  });
  it("yurt dışı yatırım şartları: seviye, işletme sayısı, likidite; sağlanınca kurulur ve giriş bedeli ödenir", () => {
    let s = E.newGame("W", 1); s.money = 1e12; const city = cityIdOf("DE", 0);
    s.xp = 0; expect(E.buyBusiness(s, "cay", city).ok).toBe(false);          // seviye
    s = base(); expect(E.buyBusiness(s, "cay", city).ok).toBe(false);        // işletme sayısı 0 < 3
    for (let i = 0; i < 3; i++) s = (E.buyBusiness(s, "cay", 34 + 0) as any).s;
    s.money = 100; expect(entryCheck(s, 99, "DE").ok).toBe(false);           // likidite
    s.money = 1e12; const before = s.money; const r: any = E.buyBusiness(s, "cay", city); expect(r.ok).toBe(true);
    expect(before - r.s.money).toBeCloseTo(E.setupCost("cay", city) + COUNTRIES.find((c) => c.id === "DE")!.entryFee, 0);
    const r2: any = E.buyBusiness(r.s, "cay", cityIdOf("DE", 1)); expect(before - r.s.money - (r.s.money - r2.s.money)).toBeLessThan(before);  // 2. işletmede giriş bedeli yok
    expect(r.s.money - r2.s.money).toBeCloseTo(E.setupCost("cay", cityIdOf("DE", 1)), 0);
  });
  it("yabancı şehirde gelir üretir ve ülke katsayıları (maaş/kira) Türkiye'den farklıdır", () => {
    let s = base(); for (let i = 0; i < 3; i++) s = (E.buyBusiness(s, "cay", 34) as any).s;
    s = (E.buyBusiness(s, "manav", cityIdOf("US", 0)) as any).s; const b = s.businesses[3]; expect(countryOfCity(b.city!).id).toBe("US");
    expect(E.grossPerDay(b, 0, 0, 1)).toBeGreaterThan(0); expect(E.opexPerDay(b)).toBeGreaterThan(0);
    expect(CITY_MAP[cityIdOf("US", 0)].wage).toBeGreaterThan(CITY_MAP[34].wage);
  });
  it("kur gösterimi sanal ve baz TL'yi değiştirmez; gidiş-dönüş tutarlı", () => {
    for (const ccy of Object.keys(DISPLAY_RATES)) { expect(toLocal(1e6, ccy) * DISPLAY_RATES[ccy].rate).toBeCloseTo(1e6, 3); expect(fmtLocal(1e6, ccy).startsWith("≈")).toBe(true); }
    const s = base(); const m = s.money; fmtLocal(s.money, "USD"); expect(s.money).toBe(m);
  });
});
describe("Aşama 5: i18n", () => {
  it("9 dil; tüm anahtarlar her dilde dolu (eksik çeviri yok); tr/en dışı diller en'den farklı", () => {
    expect(LOCALES).toHaveLength(9);
    for (const l of LOCALES) for (const k of ALL_KEYS) { expect(DICT[l.id][k], `${l.id}.${k}`).toBeTruthy(); }
    for (const l of LOCALES.filter((x) => !["tr", "en"].includes(x.id))) { const same = ALL_KEYS.filter((k) => DICT[l.id][k] === DICT.en[k]).length; expect(same, l.id).toBeLessThan(8); }
  });
  it("Arapça RTL; cihaz dili önerisi; bilinmeyen dil tr'ye düşer; metinler makul uzunlukta", () => {
    expect(LOCALES.find((l) => l.id === "ar")!.rtl).toBe(true); expect(suggest("de-DE")).toBe("de"); expect(suggest("xx")).toBe("tr"); expect(suggest(undefined)).toBe("tr");
    for (const l of LOCALES) for (const k of ALL_KEYS) expect(DICT[l.id][k].length).toBeLessThan(160);
    expect(t("home", "ja")).toBe("ホーム"); expect(t("nope" as any, "fr")).toBe("nope");
  });
});
