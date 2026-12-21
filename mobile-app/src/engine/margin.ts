/** 20 aşama / Aşama 4: %25 kesin net marj üst sınırı. Saf, tam sayı kuruş. Admin dahi değiştiremez (sabit; ECON/admin yapılandırmasında anahtarı yoktur).
 *  R = max(0, net ticari satış cirosu), E = gerçek tahakkuk giderleri (≥0), Kmax = floor(R·0,25), Edenge = max(0, R−E−Kmax), Knet = R−E−Edenge.
 *  Edenge oyun içi para sink'idir ("işletme dengeleme katkısı"), gerçek vergi değildir; sahte gider şişirilmez, ayrı kalem olarak gösterilir. */
import { toMinor, toTL, type Minor } from "./money";
export const MARGIN_CAP_BP = 2500;      // %25. Sabit: ayarlanabilir değil.
export interface MarginSplit { R: Minor; E: Minor; Kmax: Minor; Edenge: Minor; Knet: Minor }
export function marginSplitMinor(Rm: Minor, Em: Minor): MarginSplit {
  const R = Math.max(0, Rm), E = Math.max(0, Em);
  const Kmax = Math.floor((R * MARGIN_CAP_BP) / 10000);
  const Edenge = Math.max(0, R - E - Kmax);
  return { R, E, Kmax, Edenge, Knet: R - E - Edenge };
}
/** TL girişli kolaylık: sonuçlar TL. */
export function marginSplit(R: number, E: number) {
  const m = marginSplitMinor(toMinor(Math.max(0, R)), toMinor(Math.max(0, E)));
  return { R: toTL(m.R), E: toTL(m.E), Kmax: toTL(m.Kmax), Edenge: toTL(m.Edenge), Knet: toTL(m.Knet) };
}
