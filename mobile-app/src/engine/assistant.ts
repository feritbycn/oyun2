// Aşama 15: Patron Asistanı — KURAL TABANLI, açıklanabilir öneriler. Hiçbir işlemi kendi başına yapmaz; yalnız oyuncunun durumuna bakıp "neden" ile birlikte öneri sunar.
import type { GameState } from "./types";
import { netWorth } from "./economy";
import { debtOf } from "./bank";

export interface Advice { id: string; level: "uyarı" | "fırsat" | "bilgi"; title: string; why: string; go?: "biz" | "staff" | "bank" | "map" | "tasks" | "market" }
const tl = (n: number) => Math.round(n).toLocaleString("tr-TR") + " TL";

export function advise(s: GameState): Advice[] {
  const out: Advice[] = [], b = s.businesses, worth = netWorth(s);
  if (b.length === 0) out.push({ id: "ilk", level: "fırsat", title: "İlk işletmeni kur", why: "Henüz hiç işletmen yok; gelir yalnız işletmelerden gelir. Küçük sermayeli bir işletme bile günlük kâr üretir.", go: "biz" });
  if (s.unpaid > 0) out.push({ id: "maas", level: "uyarı", title: `${tl(s.unpaid)} ödenmemiş maaş var`, why: "Ödenmemiş maaş personel memnuniyetini düşürür ve gelirini azaltır; kasan yetiyorsa önce bunu kapat.", go: "staff" });
  const late = (s.bank?.loans ?? []).filter((l) => l.overdue > 0);
  if (late.length) out.push({ id: "gecikme", level: "uyarı", title: `${late.length} kredinde gecikme var`, why: "Gecikme faizi ve kredi puanı kaybı oluşur. Taksidi ödemek ya da yapılandırmak daha ucuzdur.", go: "bank" });
  const debt = debtOf(s);
  if (debt > 0 && s.money < debt * 0.05 && b.length > 0) out.push({ id: "nakit", level: "uyarı", title: "Nakit düşük, borç yüksek", why: `Kasan ${tl(s.money)}; borcun ${tl(debt)}. Yeni yatırımdan önce nakit tamponu oluştur.`, go: "bank" });
  const idle = b.filter((x) => x.paused);
  if (idle.length) out.push({ id: "duran", level: "bilgi", title: `${idle.length} işletmen duraklatılmış`, why: "Duraklatılan işletme gelir üretmez ama sabit gideri sürebilir; gerekçen yoksa yeniden başlat.", go: "biz" });
  const noEquip = b.filter((x) => (x.equip ?? 0) === 0 && x.level >= 2);
  if (noEquip.length && s.money > 20_000) out.push({ id: "ekipman", level: "fırsat", title: "Ekipmansız işletmen var", why: `${noEquip[0].name} seviye ${noEquip[0].level} ama ekipmanı yok; ekipman geliri artırır. Kasan buna yetiyor.`, go: "biz" });
  const hqs = new Set(b.map((x) => x.city ?? 0).filter(Boolean));
  if (b.length >= 3 && hqs.size === 1) out.push({ id: "cesit", level: "bilgi", title: "Tüm işletmelerin tek şehirde", why: "Farklı şehirler yerel olay ve talep dalgalanmasına karşı riski dağıtır; haftalık çeşitlilik puanına da katkı verir.", go: "map" });
  if ((s.bank?.deposits ?? []).length === 0 && s.money > Math.max(50_000, worth * 0.3) && !late.length) out.push({ id: "mevduat", level: "fırsat", title: "Atıl nakdin var", why: `Kasanda ${tl(s.money)} duruyor; yeni işletme/geliştirme ya da vadeli mevduat bu nakdi çalıştırabilir.`, go: "bank" });
  const open = s.tasks.filter((t) => t.done && !t.claimed).length;
  if (open) out.push({ id: "gorev", level: "fırsat", title: `${open} görev ödülü alınmayı bekliyor`, why: "Tamamlanmış görevlerin ödülü otomatik verilmez; Görevler sekmesinden alırsın.", go: "tasks" });
  const rank = { "uyarı": 0, "fırsat": 1, "bilgi": 2 };
  return out.sort((a, c) => rank[a.level] - rank[c.level]).slice(0, 4);
}
