import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import * as E from "../src/engine/economy";
import * as ES from "../src/engine/estate";
import * as W from "../src/engine/wealth";
import { EST_DICT, EST_KEYS } from "../src/ui/i18n_estate";
import { LOCALES } from "../src/ui/i18n";
import { CITY_MAP } from "../src/engine/cities";
import type { GameState } from "../src/engine/types";

const ok = (r: any): GameState => { expect(r.ok, r.error).toBe(true); return r.s; };
const rich = () => { const s = E.newGame("G", 1); s.xp = 1e9; s.money = 1e12; return s; };
const small = Object.values(CITY_MAP).find((c) => c.size < 0.3)!.id;

describe("G8: ev fiyatı (şehir/konum), seviye görselleri, satış bekleme, eski lüks birleşimi, çeviri", () => {
  it("şehir endeksi: İstanbul 1,00; küçük şehir daha ucuz; konum+havuz farkı bir kez; kıyı modelinde konum ikinci kez çarpılmaz", () => {
    expect(ES.cityM(34)).toBe(1); expect(ES.cityM(small)).toBeLessThan(0.9); expect(ES.cityM(small)).toBeGreaterThanOrEqual(0.75);
    const a = ES.homePrice("H04", "std", false, 34) as any, b = ES.homePrice("H04", "std", false, small) as any; expect(b.price).toBe(Math.round(2.5e6 * ES.cityM(small))); expect(b.price).toBeLessThan(a.price);
    const c = ES.homePrice("H04", "central", true, small) as any; expect(c.price).toBe(Math.round(2.5e6 * 1.15 * 1.25 * ES.cityM(small)));
    const coast = 34; const h7 = ES.homePrice("H07", "sea", false, coast) as any; expect(h7.locM).toBe(1);
  });
  it("satın alma ücreti = önizleme fiyatı (şehir endeksi dahil), çift çekim yok", () => {
    const s0 = rich(), p = ES.homePrice("H05", "view", false, small) as any, s = ok(ES.buyHome(s0, "H05", small, "view", false));
    expect(Math.round(s0.money - s.money)).toBe(p.price); expect(ES.est(s).homes[0].paid).toBe(p.price);
  });
  it("satış bekleme süresi: elde tutma + satışlar arası bekleme; bekleme bitince satış önizleme ağı = sunucu ağı", () => {
    let s = ok(ES.buyCars(ok(ES.buyHome(rich(), "H04", 34, "std", false)), "arvena", 2, 1)); const c = ES.est(s).cars[0];
    expect(ES.saleWait(s, c).days).toBeGreaterThan(0); expect(() => ok(ES.sellCar(s, c.id))).toThrow();
    s.day += ES.MIN_HOLD; expect(ES.saleWait(s, c).days).toBe(0); const prev = ES.saleNet(c, "car", s.day).net, m0 = s.money; s = ok(ES.sellCar(s, c.id)); expect(Math.round(s.money - m0)).toBe(Math.round(prev));
  });
  it("eski lüks villa estate evinden ayrı sayılır: servet yalnız eklenen kayıt kadar artar; profilde görsel ve etiket var", () => {
    const base = rich(), w0 = W.wealth(base).net; const a = ok(ES.buyHome(base, "H04", 34, "std", false)); const wH = W.wealth(a).net - w0;
    const b = structuredClone(a); b.lux = [{ id: "villa", since: 0, active: true }] as any; const wL = W.wealth(b).net - W.wealth(a).net;
    expect(wL).toBeGreaterThan(0); expect(Math.round(wL)).toBe(Math.round(8_000_000 * 0.8));    // yalnız lüks kaydın satış değeri, ev iki kez değil
    const as = W.assets(b); expect(as.homes.filter((x) => x.kind === "lux")[0].img).toMatch(/assets\/houses/); expect(as.homes.filter((x) => x.kind === "home").length).toBe(1);
  });
  it("seviye görselleri ve garaj görselleri diskte; 9 dilin hepsinde tüm yeni anahtarlar dolu", () => {
    for (const n of [1, 2, 3, 4, 5]) expect(existsSync(`public/assets/homelv/l${n}.png`)).toBe(true); for (let n = 1; n <= 6; n++) expect(existsSync(`public/assets/garages/g${n}.png`)).toBe(true);
    for (const l of LOCALES) for (const k of EST_KEYS) expect(EST_DICT[l.id][k]?.length, `${l.id}.${k}`).toBeGreaterThan(0);
    expect(readFileSync("src/ui/estate_ui.tsx", "utf8")).toContain("lvstrip");
  });
});
