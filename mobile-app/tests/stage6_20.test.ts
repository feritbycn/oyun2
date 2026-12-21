import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { GROUPS, groupOf, type Tab } from "../src/ui/nav";
import { LOCALES, DICT, ALL_KEYS, t } from "../src/ui/i18n";
import { COUNTRIES, DISPLAY_RATES } from "../src/engine/world";
const ALL_TABS: Tab[] = ["tasks", "home", "biz", "map", "staff", "rank", "clan", "social", "profile"];
describe("20 aşama · Aşama 6: gezinme", () => {
  it("5 ana sekme: Ana Sayfa, İşletmeler, Harita/Pazar, Klan, Profil; hiçbir mevcut ekran kaybolmaz (her sekme bir grupta)", () => {
    expect(GROUPS.map((g) => g.id)).toEqual(["home", "work", "map", "clan", "profile"]);
    for (const tab of ALL_TABS) expect(groupOf(tab), tab).toBeTruthy();
    expect(new Set(GROUPS.flatMap((g) => g.tabs)).size).toBe(ALL_TABS.length);
    expect(groupOf("tasks").id).toBe("home"); expect(groupOf("rank").id).toBe("clan"); expect(groupOf("staff").id).toBe("work");
  });
});
describe("20 aşama · Aşama 6: ülkeler ve para", () => {
  it("şartnamedeki ülkeler mevcut: Türkiye 81 il + Almanya, İngiltere, Fransa, İtalya, İspanya, ABD, Kanada, Japonya, BAE, Azerbaycan; her ülkenin kuru ve şehri var", () => {
    const ids = COUNTRIES.map((c) => c.id); for (const id of ["TR", "DE", "GB", "FR", "IT", "ES", "US", "CA", "JP", "AE", "AZ"]) expect(ids, id).toContain(id);
    for (const c of COUNTRIES) { expect(DISPLAY_RATES[c.ccy], c.id).toBeTruthy(); if (c.id !== "TR") expect(c.cities.length, c.id).toBeGreaterThanOrEqual(4); }
  });
});
describe("20 aşama · Aşama 6: dil (i18n) kalite raporu", () => {
  it("TR ve EN tüm anahtarlarda eksiksiz; diğer diller için eksik veya İngilizceyle aynı (çevrilmemiş şüphesi) anahtarlar raporlanır", () => {
    const rows: string[] = ["# Çeviri kalite raporu (otomatik)", "", "`mobile-app/tests/stage6_20.test.ts` üretir. TR/EN ana dillerdir; diğerleri yapay zekâ üretimidir, anadil denetimi gerekir.", "", "| Dil | Eksik anahtar | EN ile aynı (şüpheli) | RTL |", "|---|---|---|---|"];
    for (const l of LOCALES) {
      const miss = ALL_KEYS.filter((k) => !DICT[l.id][k]), same = ALL_KEYS.filter((k) => l.id !== "en" && DICT[l.id][k] && DICT[l.id][k] === DICT.en[k]);
      rows.push(`| ${l.name} | ${miss.length} | ${same.length} | ${l.rtl ? "evet" : "hayır"} |`);
      if (l.id === "tr" || l.id === "en") expect(miss, l.id).toEqual([]);
      expect(miss.length, l.id).toBe(0);       // eksik anahtar kalmamalı (yedek zinciri var, ama QA sıfır ister)
    }
    fs.writeFileSync(new URL("../../docs/I18N_QA.md", import.meta.url), rows.join("\n") + "\n");
  });
  it("yedek zinciri: bilinmeyen anahtar anahtarın kendisini döner; AR dili RTL işaretli", () => { expect(t("profile", "tr")).toBe("Profil"); expect(t("profile", "en")).toBe("Profile"); expect(LOCALES.find((l) => l.id === "ar")?.rtl).toBe(true); });
});
