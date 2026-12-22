import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import * as ES from "../src/engine/estate";
import * as W from "../src/engine/wealth";
import type { GameState } from "../src/engine/types";
import { readFileSync, existsSync } from "node:fs";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
const rich = () => { const s = E.newGame("G", 1); s.xp = 1e9; s.money = 1e12; return s; };

describe("G3: modern profil verisi", () => {
  it("vitrin evi: seçilir/kaldırılır; seçilmezse ikamet evi; yabancı id reddedilir; satılınca temizlenir", () => {
    let s = rich(); s = ok(ES.buyHome(s, "H03", 34, "std", false)); s = ok(ES.buyHome(s, "H04", 34, "std", false)); const [a, b] = ES.est(s).homes.map((h) => h.id);
    const show = () => W.assets(s).homes.filter((x) => x.kind === "home" && x.showcase).map((x) => x.id);
    expect(show().length).toBe(1); expect(ES.setFavHome(s, 9999).ok).toBe(false);
    s = ok(ES.setFavHome(s, b)); expect(show()).toEqual([`H${b}`]); s = ok(ES.setFavHome(s, 0)); expect(ES.est(s).favHome).toBeUndefined(); expect(show().length).toBe(1);
    s = ok(ES.setFavHome(s, a)); s.day += 30; s = ok(ES.sellHome(s, a)); expect(ES.est(s).favHome).toBeUndefined();
  });
  it("vitrin aracı: yalnız favori araç showcase; görsel yolu gerçek bir dosyaya işaret eder; bakiye alanı yok", () => {
    let s = rich(); s = ok(ES.buyHome(s, "H04", 34, "std", false)); s = ok(ES.buyCar(s, "arvena", 2)); s = ok(ES.buyCars(s, "arvena", 3, 1)); const id = ES.est(s).cars[1].id; s = ok(ES.setFavCar(s, id));
    const v = W.assets(s).vehicles.filter((x) => x.showcase); expect(v.length).toBe(1); expect(v[0].id).toBe(`C${id}`); expect(existsSync(`public/${v[0].img}`)).toBe(true);
    expect(JSON.stringify(W.assets(s))).not.toMatch(/money|balance|debt/i);
  });
  it("tüm model görselleri diskte var (kırık kart yok): 40 araç, 10 ev, 6 garaj", () => {
    for (const f of ES.FAMS) for (let t = 1; t <= 4; t++) expect(existsSync(`public/${ES.carImg(f.id, t)}`), `${f.id}_${t}`).toBe(true);
    for (const m of ES.HOMES) expect(existsSync(`public/${m.img}`), m.id).toBe(true); for (let i = 1; i <= 6; i++) expect(existsSync(`public/assets/garages/g${i}.png`)).toBe(true);
  });
  it("dil seçimi profil ana ekranından kalktı, Ayarlar'da duruyor", () => {
    const app = readFileSync("src/ui/App.tsx", "utf8"); const pt = app.slice(app.indexOf("function ProfileTab("), app.indexOf("function Settings(")); const st = app.slice(app.indexOf("function Settings("));
    expect(pt).not.toMatch(/LOCALES|setLocale/); expect(st).toMatch(/LOCALES/);
  });
  it("profil kartları: 12 başlık da tanımlı", () => {
    const src = readFileSync("src/ui/profile_home.tsx", "utf8"); for (const n of ["İşletmelerim", "Garajım", "Evlerim", "Gayrimenkullerim", "Yatırımlarım", "Koleksiyonum", "Finans merkezim", "Banka", "Başarılarım", "Bildirimler", "Mağaza", "Ayarlar"]) expect(src).toContain(`"${n}"`);
  });
});
