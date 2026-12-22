/**
 * 20 aşama / Aşama 13: doğrulanmış (muhafazakâr) net servet, mülk/koleksiyon görünümü, prestij.
 * Yalnız bilgi/sıralama içindir; oyun içi net servet (E.netWorth: lig/rozet) değişmez. Burada SİMÜLE LİKİDASYON değerleri kullanılır, alış fiyatı değil.
 * Hariç: kiralık bina (zaten sahip değil), klan kasası, sponsor değeri, marka prestiji/değeri, uydurma piyasa değerlemesi, kilitli kefil emaneti başkasının borcu için kaybedilebilir (yine de oyuncunundur, ayrı satır).
 */
import * as E from "./economy";
import * as L from "./life";
import { bookValue } from "./supply";
import { debtOf, depositsTotal } from "./bank";
import { stockValue } from "./trade";
import * as ES from "./estate";
import type { Business, GameState } from "./types";

export const HAIRCUT = { equip: 0.6, stock: 0.8, biz: 0.5, deposit: 0.9, port: 0.995 };
export interface WealthLine { key: string; label: string; value: number; note?: string }
export interface Wealth { lines: WealthLine[]; assets: number; liabilities: number; net: number; freeCash: number; escrow: number }
const r2 = (n: number) => Math.round(n * 100) / 100;
const invCost = (b: Business) => Object.values(b.inv ?? {}).reduce((a, l) => a + l.reduce((x, y) => x + y.n * y.cost, 0), 0);
/** Doğrulanmış net servet = serbest nakit + emanet/proje fonu + (donanım, stok, evler, araçlar, yatırımlar, mülkler, alacaklar likidasyon değeriyle) − (borç, ödenmemiş yükümlülük). Negatif olabilir (borçlu). */
export function wealth(s: GameState): Wealth {
  const lines: WealthLine[] = [], add = (key: string, label: string, value: number, note?: string) => lines.push({ key, label, value: r2(value), note });
  const locked = Math.min(s.money, (s.pf ?? 0) + (s.gesc ?? 0)), free = Math.max(0, s.money - locked);
  add("cash", "Serbest nakit", free); add("escrow", "Emanet / proje fonu (sana ait, kilitli)", locked, "Likidite kısıtlı");
  let eq = 0, stk = 0, biz = 0; for (const b of s.businesses) {
    eq += (b.eq ?? []).reduce((a, e) => a + bookValue(s, e), 0) * HAIRCUT.equip; stk += (invCost(b) + stockValue(b)) * HAIRCUT.stock;
    if (!b.lease && !b.fr && !b.co) biz += E.businessValue(b) * HAIRCUT.biz;           // yalnız eski (kiralık olmayan) işletmeler; kiralık mekânın binası sende değil, itibar/iyi niyet bedeli sayılmaz
  }
  add("equip", "Makine/ekipman (defter değeri, %60)", eq); add("stock", "Stok (maliyet, %80)", stk); add("biz", "Eski işletmeler (%50)", biz, "Kiralık işletmelerde yalnız donanım ve stok sayılır");
  add("homes", "Evler/araçlar/koleksiyon (likidasyon)", L.luxValue(s)); add("estates", "Gayrimenkul (harç düşülmüş)", (s.re ?? []).reduce((a, p) => a + L.propValue(p, s.day) * (1 - L.SELL_TAX), 0));
  { const e = ES.est(s); add("homes2", "Evler (tahmini satış değeri)", e.homes.reduce((a, h) => a + ES.homeResale(h), 0)); add("cars2", "Araçlar (tahmini satış değeri)", e.cars.reduce((a, c) => a + ES.carResale(c, s.day), 0)); }
  add("invest", "Sanal borsa (satış fiyatı)", L.portValue(s) * HAIRCUT.port); add("deposit", "Geri alınabilir depozito (%90)", depositsTotal(s) * HAIRCUT.deposit); add("holding", "Holding nakdi", s.holding?.cash ?? 0);
  const debt = debtOf(s), unp = Math.max(0, s.unpaid); add("debt", "Banka borcu", -debt); add("unpaid", "Ödenmemiş yükümlülük", -unp); add("arrears", "Ev/araç gider borcu", -ES.est(s).arrears);
  const assets = r2(lines.filter((l) => l.value > 0).reduce((a, l) => a + l.value, 0)), liabilities = r2(-lines.filter((l) => l.value < 0).reduce((a, l) => a + l.value, 0));
  return { lines, assets, liabilities, net: r2(assets - liabilities), freeCash: r2(free), escrow: r2(locked) };
}
/** Sıralama puanı: negatif servet 0'a sabitlenir (borçlu oyuncu eksiye gitmez, sıralamada 0). */
export const rankScore = (s: GameState) => Math.max(0, Math.floor(wealth(s).net));

// ---------- sergilenen varlıklar (profilde) ----------
/** Eski lüks kalemler yalnız en yakın oyun içi görselle gösterilir; değer/servet hesabı life.ts kaydından tek kez yapılır, estate kayıtlarıyla toplanmaz. */
const LUX_IMG: Record<string, string> = { villa: "assets/houses/h08.png", malikane: "assets/houses/h09.png" };
export const CAR_IDS = ["otomobil", "yat", "ucak"], HOME_IDS = ["villa", "malikane", "holdbina"], COLLECTION_IDS = ["sanat", "saat"];
export interface Asset { img?: string; kind: string; id: string; name: string; icon?: string; tier?: string; since?: number; showcase?: boolean; extra?: string }
/** Aynı varlık iki listede çift görünmez (Evlerim/Gayrimenkullerim ayrımı filtredir): lüks evler "homes", mülk kayıtları "estates". */
export function assets(s: GameState) {
  const lux = (ids: string[]) => (s.lux ?? []).filter((l) => ids.includes(l.id)).map((l): Asset => { const d = L.LUX_MAP[l.id]; return { kind: "lux", id: l.id, name: d.name, icon: d.icon, tier: d.prestige >= 80 ? "efsane" : d.prestige >= 25 ? "nadir" : "seçkin", since: l.since, showcase: l.active !== false, img: LUX_IMG[l.id], extra: "Eski lüks sistem (ayrı kayıt, çift sayılmaz)" }; });
  const e = ES.est(s);
  const nh = e.homes.map((h): Asset => ({ kind: "home", id: `H${h.id}`, name: ES.HOME_MAP[h.model].name, icon: "🏠", img: ES.HOME_MAP[h.model].img, tier: `Sv ${h.lvl}`, since: h.since, showcase: e.favHome !== undefined ? e.favHome === h.id : e.res === h.id, extra: `${ES.HOME_MAP[h.model].tags.join("/") || "şehir"} · ${h.city}${e.res === h.id ? " · ikamet" : ""}` }));
  const nc = e.cars.map((c): Asset => ({ kind: "car", id: `C${c.id}`, name: ES.FAM_MAP[c.fam].models[c.tier - 1], icon: "🚗", img: ES.carImg(c.fam, c.tier), tier: ES.TIER_NAMES[c.tier - 1], since: c.since, showcase: e.favCar === c.id, extra: ES.FAM_MAP[c.fam].kind }));
  return {
    vehicles: [...nc, ...lux(CAR_IDS)], homes: [...nh, ...lux(HOME_IDS)], collection: lux(COLLECTION_IDS),
    estates: (s.re ?? []).map((p): Asset => ({ kind: "prop", id: String(p.id), name: L.PROP_MAP[p.type]?.name ?? p.type, tier: `Sv ${p.level}`, since: p.since, extra: `şehir ${p.city}` })),
    businesses: s.businesses.map((b): Asset => ({ kind: "biz", id: b.uid, name: b.name, tier: `Sv ${b.level}`, extra: b.type })),
    investments: Object.entries(s.port ?? {}).filter(([, p]) => p.n > 0).map(([id, p]): Asset => ({ kind: "stock", id, name: L.COMPANY_MAP[id]?.name ?? id, extra: `${p.n} hisse` })),
  };
}
/** Prestij: nadir/sahip olunan benzersiz varlık, marka, holding, şehir ve başarı. Tekrarlı al-sat ve yükseltme puan kazandırmaz (kümelenen kayıtlar kümeye göre bir kez sayılır). Altın/ödeme etkilemez. */
export function prestigeScore(s: GameState) {
  const owned = new Set((s.lux ?? []).filter((l) => l.active !== false).map((l) => l.id)); const lux = [...owned].reduce((a, id) => a + (L.LUX_MAP[id]?.prestige ?? 0), 0);
  const ach = L.badges(s).filter((b) => b.ok).reduce((a, b) => a + b.pts, 0), brand = s.brand ? 20 : 0, hold = s.holding ? 30 : 0, cities = Math.min(40, new Set(s.businesses.map((b) => b.city ?? 0)).size * 2);
  const e = ES.est(s), hm = [...new Set(e.homes.map((h) => h.model))].reduce((a, m) => a + 4 * Number(m.slice(1)), 0), cr = [...new Set(e.cars.map((c) => `${c.fam}${c.tier}`))].reduce((a, k) => a + 2 * (ES.FAMS.findIndex((f) => f.id === k.slice(0, -1)) + 1) + 3 * Number(k.slice(-1)), 0);
  return { total: lux + ach + brand + hold + cities + hm + cr, lux, ach, brand, hold, cities, homes: hm, cars: cr };
}
