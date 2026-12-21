import { it } from "vitest";
import { writeFileSync } from "fs";
import { CATALOG2 as CATALOG } from "../mobile-app/src/engine/sectors_catalog2";
import { SECTORS, SECTOR_MAP, CONFIG } from "../mobile-app/src/engine/data";
import * as E from "../mobile-app/src/engine/economy";

it("sektör kalibrasyonu üret", () => {
  const out: any[] = [];
  for (const c of CATALOG) {
    const def: any = { id: c.id, name: c.name, cost: c.cost, reqLevel: c.lvl, revPerDay: 1000, opexPerDay: 1000, minStaff: c.staff, equipment: c.equip, risk: c.risk, growth: c.growth, volatility: c.vol, season: c.season, capDays: c.capDays, tint: ["#3b6fe0", "#d6e4ff"], blurb: c.blurb, tradeBase: c.trade };
    const TINT: Record<string, string[]> = { Perakende: ["#d9822b", "#ffe6c7"], Oto: ["#4a5fd0", "#dfe4ff"], "Sağlık": ["#1ea88a", "#d3f5ec"], "Üretim": ["#7a6a55", "#ece3d5"], Hizmet: ["#8a4fe0", "#eadcff"] };
    Object.assign(def, { tint: TINT[c.group], group: c.group, role: c.role, ticket: c.ticket, license: c.license });
    const ex = SECTOR_MAP[c.id]; if (ex) Object.assign(ex, def); else { SECTORS.push(def); SECTOR_MAP[c.id] = def; }
    let s = E.newGame("G", 1); s.xp = 1e9; s.money = 1e12; s = (E.buyBusiness(s, c.id, 1) as any).s; const u = s.businesses[0].uid;
    for (let i = 0; i < 99; i++) { const r: any = E.hire(s, u); if (!r.ok) break; s = r.s; }
    const b = s.businesses[0]; let g = 0; for (let d = 0; d < 96; d++) g += E.grossPerDay(b, d + 48000, 0, 1); g /= 96;
    const w = E.salaryPerDay(b), o = E.opexPerDay(b);        // g,o: revPerDay=1000/opexPerDay=1000 için
    // asgari kadroda (yeni oyuncu) da kâr için: ikinci ölçüm
    let sm = E.newGame("G", 1); sm.xp = 1e9; sm.money = 1e12; sm = (E.buyBusiness(sm, c.id, 1) as any).s; const bm = sm.businesses[0]; bm.staff = c.staff;
    let gm = 0; for (let d = 0; d < 96; d++) gm += E.grossPerDay(bm, d + 48000, 0, 1); gm /= 96; const wm = E.salaryPerDay(bm);
    const base = c.lvl <= 30 ? 25 + 3.2 * c.lvl : Math.min(330, 121 + 6 * (c.lvl - 30)), pb = base * (c.risk === "Düşük" ? 0.85 : c.risk === "Yüksek" ? 1.2 : 1);
    let gt = (c.cost + c.staff * CONFIG.workerHire) / (0.22 * pb); gt = Math.max(gt, w / 0.62);
    const maxO = (G: number) => Math.min(0.78 * G - w, 0.9 * G * (gm / g) - wm);
    while (maxO(gt) < 0.08 * gt) gt *= 1.05;
    const rev = Math.round(1000 * gt / g), opex = Math.max(1, Math.round(1000 * maxO(gt) / o));
    let R = rev, O = opex;
    for (let it = 0; it < 80; it++) {
      Object.assign(SECTOR_MAP[c.id], { revPerDay: 1000, opexPerDay: 1000 });
      const lim = [34, 1, 6, 35].map((city) => { const q = E.projection(c.id, city); return (0.88 * R * (q.gross / 1000) - q.salary) / (q.opex / 1000); });
      O = Math.min(O, Math.floor(Math.min(...lim)));
      Object.assign(SECTOR_MAP[c.id], { revPerDay: R, opexPerDay: Math.max(1, O) });
      const pj = E.projection(c.id, 34), pb0 = E.paybackDays(SECTOR_MAP[c.id]);
      if (O >= 0.12 * R && pj.net > 0 && pj.setup / pj.net <= 1.4 * pb && isFinite(pb0) && pb0 <= 1.6 * pb) break;
      R = Math.round(R * 1.06);
    }
    O = Math.max(1, O);
    out.push({ ...def, revPerDay: R, opexPerDay: O, capacity: b.staff });
  }
  const lines = out.map((d) => "  " + JSON.stringify((({ capacity, ...x }) => x)(d)) + ",");
  writeFileSync("mobile-app/src/engine/sectors3.gen.ts", `// OTOMATİK ÜRETİLDİ: tools/gen_sectors (tools/gen_sectors2.test.ts). Elle düzenleme; katalog sectors_catalog2.ts'dedir.\nimport type { SectorDef } from "./data";\nexport const NEW_SECTORS3: SectorDef[] = [\n${lines.join("\n")}\n];\n`);
});
