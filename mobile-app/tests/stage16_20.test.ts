import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import { boards, MIN_SAMPLE } from "../src/engine/boards";
import type { GameState } from "../src/engine/types";

const mk = (name: string, n: number, avg: number, brand = false): GameState => { const s = E.newGame(name, 1); s.money = 1e6; const r: any = E.buyBusiness(s, "cay", 34); const g = r.s as GameState; (g.businesses[0] as any).rv = { wn: n, ws: n * avg, n, rows: [] }; if (brand) { (g.businesses[0] as any).brand = true; (g as any).brand = { name: `${name} Markası`, code: "AAA", color: "#fff", logo: "a", since: 1, ad: 0 }; } return g; };
describe("Aşama 16/20: marka/sektör/şehir/prestij tabloları", () => {
  it("≥20 yorum örneklemi olmayan işletme/marka listelenmez; örneklemli olanlar puana göre sıralanır", () => {
    const b = boards([{ id: "1", name: "A", s: mk("A", 100, 4.8, true) }, { id: "2", name: "B", s: mk("B", 100, 4.2, true) }, { id: "3", name: "C", s: mk("C", MIN_SAMPLE - 5, 5, true) }]);
    expect(b.brand.map((r) => r.owner)).toEqual(["A", "B"]); expect(b.sector[0].owner).toBe("A"); expect(b.sector.length).toBe(1);   // sektör başına tek en iyi
    expect(b.city.length).toBe(1); expect(b.city[0].n).toBe(200);
  });
  it("sıralama deterministik; en çok 20 satır; prestij tablosu ekonomik tablolardan ayrı", () => {
    const ps = Array.from({ length: 30 }, (_, i) => ({ id: String(i), name: `P${String(i).padStart(2, "0")}`, s: mk(`P${i}`, 100, 4.5, true) }));
    const a = boards(ps), c = boards([...ps].reverse()); expect(a.brand.length).toBe(20); expect(a.brand).toEqual(c.brand);
    expect(Object.keys(a).sort()).toEqual(["brand", "city", "prestige", "sector"]);
  });
});
