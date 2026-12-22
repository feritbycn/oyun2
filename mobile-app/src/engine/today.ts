/** 20 aşama / Aşama 19.4: "Bugün ne yapayım" önerileri (saf). Öncelik: borç/maaş > kalite > stok > büyüme. Kâr vaadi yoktur; yalnız durumu ve sonraki adımı söyler. */
import * as RV from "./reviews";
import type { GameState } from "./types";

export interface Todo { key: string; prio: number; text: string; screen: string }
export function today(s: GameState): Todo[] {
  const o: Todo[] = [];
  if ((s.bank?.loans ?? []).some((l: any) => (l.overdue ?? 0) > 0)) o.push({ key: "loan_overdue", prio: 1, text: "Gecikmiş kredi taksitin var: gecikme faizi işliyor, önce onu öde.", screen: "bank" });
  if ((s.unpaid ?? 0) > 0) o.push({ key: "payroll", prio: 2, text: `${Math.round(s.unpaid)} TL ödenmemiş gider/maaş var; verimlilik düşer.`, screen: "staff" });
  for (const b of s.businesses.slice(0, 50)) {
    if (RV.reviewCount(b) >= 20 && RV.rating(b) < 3.5) o.push({ key: `quality:${b.uid}`, prio: 3, text: `${b.name}: puan ${RV.rating(b).toFixed(1)}★ — personel/ekipman kalitesini artır, iadeleri azalt.`, screen: "reviews" });
    if (b.paused) o.push({ key: `paused:${b.uid}`, prio: 4, text: `${b.name} durmuş; kira/gider sorununu çözüp yeniden başlat.`, screen: "home" });
  }
  const empty = s.businesses.flatMap((b) => Object.entries((b as any).stock ?? {}).filter(([, v]: any) => v.n <= 0).map(([k]) => k)); if (empty.length) o.push({ key: "stock", prio: 5, text: `${empty.length} ürünün stoğu bitti (${empty.slice(0, 3).join(", ")}); sipariş ver.`, screen: "stock" });
  if (!s.brand && s.businesses.some((b) => RV.reviewCount(b) >= 20 && RV.rating(b) >= 4)) o.push({ key: "brand", prio: 8, text: "İşletmen iyi puanlı: marka kurmayı değerlendirebilirsin (şartlar Marka sekmesinde).", screen: "home" });
  return o.sort((a, b) => a.prio - b.prio || a.key.localeCompare(b.key));
}
