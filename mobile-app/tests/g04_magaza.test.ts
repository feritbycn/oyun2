import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import * as E from "../src/engine/economy";
import * as ES from "../src/engine/estate";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
const kit = readFileSync("src/ui/kit.tsx", "utf8"), est = readFileSync("src/ui/estate_ui.tsx", "utf8"), css = readFileSync("src/ui/styles.css", "utf8");

describe("G4: modern mağaza ve onay penceresi (kaynak denetimi + motor)", () => {
  it("Evler ve Araçlar ekranında yerel <select> ve satır içi onay kartı kalmadı", () => {
    expect(est).not.toMatch(/<select|<option|type="checkbox"/); expect(est).not.toMatch(/<b>Onay<\/b>/); expect(est).toMatch(/<ConfirmModal/);
  });
  it("istenen bileşenler var: ülke/şehir/fiyat sıralama/marka/konum seçimi ve havuz anahtarı; konum seçenekleri tanımlı", () => {
    for (const l of ["Ülke", "Şehir", "Fiyat sıralaması", "Marka", "Konum", "Havuz"]) expect(est).toContain(`label="${l}"`);
    expect(ES.LOCS.map((l) => l.id)).toEqual(expect.arrayContaining(["std", "walk", "sea"])); expect(kit).toMatch(/role="switch"/);
  });
  it("onay penceresi portal ile body'ye çizilir, ortalanır, tüm alanları gösterir ve çift dokunuşu kilitler", () => {
    expect(kit).toContain("createPortal"); expect(css).toMatch(/\.cm-bg\{[^}]*position:fixed;inset:0/); expect(css).toMatch(/\.cm-bg\{[^}]*place-items:center/);
    for (const f of ["Birim fiyat", "Adet", "Toplam tutar", "Mevcut bakiye", "İşlem sonrası bakiye", "Aylık gider", "Yıllık gider", "Garaj kapasitesi", "Vazgeç", "Onayla"]) expect(kit).toContain(f);
    expect(kit).toMatch(/lock\.current/); expect(kit).toMatch(/disabled=\{short\}/);
  });
  it("karşılaştırma ayrı pencere; kart alanları ayrı (fiyat/seviye/kapasite/aylık) ve 'Gider detayları' bölümü var", () => {
    expect(est).toContain("<CompareModal"); expect(est).toContain("Gider detayları"); expect(est).toMatch(/\["Fiyat", .*\["Seviye".*\["Garaj/s);
  });
  it("yazı tipi paketli (ağ gerektirmez) ve Türkçe karakter aralığını kapsar; güvenli alan kuralları var", () => {
    expect(existsSync("public/fonts/inter-latin-ext-wght-normal.woff2")).toBe(true); expect(css).toContain("U+0100-02BA"); expect(css).toMatch(/font-family:"Inter"/);
    expect(css).toContain("safe-area-inset-top"); expect(css).toContain("safe-area-inset-left"); expect(readFileSync("index.html", "utf8")).toContain("viewport-fit=cover");
  });
  it("aynı satın alma iki kez uygulanmaz: aynı durum üzerinde ikinci alım garaj/bakiye kuralına takılır", () => {
    let s = E.newGame("G", 1); s.xp = 1e9; s.money = 1e9; const a = ok(ES.buyCar(s, "arvena", 1)); expect(ES.buyCar(a, "arvena", 1).ok).toBe(false);
  });
});
