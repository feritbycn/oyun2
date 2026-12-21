/** Aşama 4: 5 sekmeli kompakt alt gezinme. Alt sekmeler (segmentler) sayfa içinde seçilir. */
export type Tab = "tasks" | "home" | "biz" | "map" | "staff" | "rank" | "clan" | "social" | "profile";
export interface NavGroup { id: string; icon: string; label: string; tabs: Tab[]; names: string[] }
export const GROUPS: NavGroup[] = [
  { id: "home", icon: "home", label: "Ana Sayfa", tabs: ["home", "tasks"], names: ["Ofis", "Görevler"] },
  { id: "work", icon: "biz", label: "İşletmeler", tabs: ["biz", "staff"], names: ["Şirketlerim", "Personel"] },
  { id: "map", icon: "map", label: "Harita / Pazar", tabs: ["map"], names: ["Harita"] },
  { id: "clan", icon: "chat", label: "Klan", tabs: ["clan", "rank", "social"], names: ["Klan", "Sıralama", "Sohbet"] },
  { id: "profile", icon: "coin", label: "Profil", tabs: ["profile"], names: ["Profil"] },
];
export const groupOf = (t: Tab) => GROUPS.find((g) => g.tabs.includes(t))!;
export const TUTORIAL_KEY = "patronlar-tutorial-v1";
export const TUTORIAL: { t: string; d: string; tab?: Tab }[] = [
  { t: "Hoş geldin patron!", d: "Küçük bir işletmeyle başlayıp holdingini büyüteceksin. Oyundaki para tamamen sanaldır." },
  { t: "İlk işletmeni kur", d: "Harita sekmesinden bir şehir seç, sektör ve işletme kur. Ucuz sektörler (çay ocağı, manav) iyi başlangıçtır.", tab: "map" },
  { t: "Personel al", d: "İşletmeler › Personel bölümünden minimum kadroyu tamamla. Kadro eksikse gelir düşer.", tab: "staff" },
  { t: "Gelir ve gider", d: "Her işletmenin detayında ciro, maaş, kira, vergi ve net kâr ayrı görünür. Net kâr kasana yazılır.", tab: "biz" },
  { t: "Görevler ve ödüller", d: "Günlük giriş ödülü ve görevler Görevler sekmesinde. Tamamladıkça XP ve altın kazanırsın.", tab: "tasks" },
  { t: "Banka ve borsa", d: "Üstteki banka simgesinden mevduat ve kredi; kredi sınırlı ve geri ödemelidir. Hazırsın, bol kazançlar!", tab: "home" },
];
