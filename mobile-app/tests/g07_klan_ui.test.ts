import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import * as CF from "../src/engine/clanfin";
describe("Aşama 7: klan varlık arayüzü ve komut listesi", () => {
  it("klan garajı/araç/vitrin komutları beyaz listede; aktarım/hediye komutu yok", () => {
    for (const c of ["upgradeGarage", "buyCars", "buyCar", "setFavCar", "setFavHome"]) expect(CF.CLAN_CMDS).toContain(c);
    for (const c of CF.CLAN_CMDS) expect(c).not.toMatch(/gift|transfer|withdraw|payout|toPersonal/i);
    expect(CF.ALWAYS_APPROVE).toContain("upgradeGarage"); expect(CF.ALWAYS_APPROVE).toContain("buyCars");
  });
  it("panel yedi bölümü içerir ve harcama geçmişinde başlatan + onaylayanı gösterir", () => {
    const s = readFileSync("src/ui/clan_assets_ui.tsx", "utf8");
    for (const l of ["Garaj", "Araçlar", "Evler", "İşletmeler", "Yatırımlar", "Finans", "Prestij"]) expect(s).toContain(`"${l}"`);
    expect(s).toContain("Başlatan"); expect(s).toContain("Onaylayan");
  });
});
