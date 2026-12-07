// Oyun verisi. Değerler sunucu/yönetim panelinden ileride ezilebilir (Config).
export type Risk = "Düşük" | "Orta" | "Yüksek";

export interface SectorDef {
  id: string;
  name: string;
  cost: number;            // kuruluş maliyeti
  reqLevel: number;        // gerekli oyuncu seviyesi
  revPerDay: number;       // 1. seviye günlük brüt ciro
  opexPerDay: number;      // günlük işletme gideri (hammadde, enerji, vergi...)
  minStaff: number;
  equipment: string;
  risk: Risk;
  growth: number;          // seviye başına ciro çarpanı (sektöre özgü)
  volatility: number;      // günlük talep dalgalanması (0..0.5)
  season: number;          // mevsimsel talep genliği
  capDays: number;         // birikebilen gelir (gün) – seviye ile artar
  tint: [string, string];  // bina renkleri
  blurb: string;
}

export const SECTORS: SectorDef[] = [
  { id: "cay", name: "Çay Ocağı", cost: 3000, reqLevel: 1, revPerDay: 300, opexPerDay: 60, minStaff: 1, equipment: "Semaver, masa takımı", risk: "Düşük", growth: 1.14, volatility: 0.05, season: 0.12, capDays: 2, tint: ["#2f9e6f", "#c9f2dc"], blurb: "Düşük sermaye, istikrarlı gelir. Kışın talep artar." },
  { id: "manav", name: "Sebze & Meyve Dükkânı", cost: 3500, reqLevel: 1, revPerDay: 380, opexPerDay: 150, minStaff: 1, equipment: "Reyon, soğutucu", risk: "Orta", growth: 1.15, volatility: 0.22, season: 0.2, capDays: 1.5, tint: ["#e0682d", "#ffe2c4"], blurb: "Bozulan ürün gideri yüksek, talep oynak." },
  { id: "bakkal", name: "Küçük Bakkal", cost: 4000, reqLevel: 1, revPerDay: 400, opexPerDay: 120, minStaff: 1, equipment: "Raf, kasa", risk: "Düşük", growth: 1.16, volatility: 0.08, season: 0.06, capDays: 2.5, tint: ["#3b6fe0", "#d6e4ff"], blurb: "Dengeli ve öngörülebilir. İlk adım için ideal." },
  { id: "aksesuar", name: "Telefon Aksesuar Dükkânı", cost: 5000, reqLevel: 1, revPerDay: 450, opexPerDay: 140, minStaff: 1, equipment: "Vitrin, tamir tezgâhı", risk: "Orta", growth: 1.17, volatility: 0.15, season: 0.1, capDays: 2, tint: ["#8a4fe0", "#eadcff"], blurb: "Trend ürünlerde yüksek marj, stok riski var." },
  { id: "yikama", name: "Oto Yıkama", cost: 6500, reqLevel: 2, revPerDay: 650, opexPerDay: 200, minStaff: 2, equipment: "Basınçlı yıkama, kurutma", risk: "Orta", growth: 1.16, volatility: 0.18, season: 0.3, capDays: 1.5, tint: ["#16a8c7", "#d0f4fb"], blurb: "En az 2 personel ister; yazın talep patlar." },
  { id: "eticaret", name: "Küçük E-Ticaret", cost: 8000, reqLevel: 2, revPerDay: 520, opexPerDay: 90, minStaff: 1, equipment: "Depo rafı, paketleme", risk: "Yüksek", growth: 1.21, volatility: 0.3, season: 0.15, capDays: 3, tint: ["#e0a216", "#fff0c4"], blurb: "Başta zayıf, yükseldikçe en hızlı büyüyen sektör." },
  { id: "kafe", name: "Kafe", cost: 18000, reqLevel: 4, revPerDay: 1300, opexPerDay: 420, minStaff: 2, equipment: "Espresso makinesi, mobilya", risk: "Orta", growth: 1.17, volatility: 0.14, season: 0.1, capDays: 2, tint: ["#a05a2c", "#f3dcc8"], blurb: "Müşteri memnuniyeti geliri güçlü etkiler." },
  { id: "tamir", name: "Oto Tamir", cost: 26000, reqLevel: 5, revPerDay: 1700, opexPerDay: 600, minStaff: 3, equipment: "Lift, diagnostik cihaz", risk: "Düşük", growth: 1.15, volatility: 0.06, season: 0.05, capDays: 3, tint: ["#5b6577", "#dfe3ec"], blurb: "Usta personel gerektirir, talep istikrarlı." },
  { id: "restoran", name: "Restoran", cost: 45000, reqLevel: 7, revPerDay: 2800, opexPerDay: 1100, minStaff: 4, equipment: "Endüstriyel mutfak", risk: "Yüksek", growth: 1.18, volatility: 0.2, season: 0.18, capDays: 1.5, tint: ["#c22d4a", "#ffd6de"], blurb: "Yüksek ciro ama yüksek gider ve personel ihtiyacı." },
  { id: "market", name: "Süpermarket", cost: 90000, reqLevel: 10, revPerDay: 5200, opexPerDay: 2600, minStaff: 6, equipment: "Soğuk hava deposu, kasa hattı", risk: "Orta", growth: 1.15, volatility: 0.07, season: 0.08, capDays: 3, tint: ["#2c7a3f", "#d3f0dc"], blurb: "İnce marj, büyük hacim, geniş depo." },
];

export const SECTOR_MAP: Record<string, SectorDef> = Object.fromEntries(SECTORS.map((s) => [s.id, s]));

// Şartnamedeki 42 sektör: şu an kodlananlar yukarıdaki 10'dur. Kalanı Aşama 3'te açılacak (kilitli liste).
export const PLANNED_SECTORS: string[] = [
  "Süpermarket zinciri", "Fast food zinciri", "Otomobil galerisi", "Araç kiralama", "Otomobil fabrikası", "Akaryakıt istasyonu",
  "İnşaat şirketi", "Emlak şirketi", "Gayrimenkul yatırımları", "Kereste fabrikası", "Mobilya fabrikası", "Beton fabrikası",
  "Demir-çelik fabrikası", "Tekstil fabrikası", "Gıda fabrikası", "Elektronik fabrikası", "Tarım", "Hayvancılık",
  "Lojistik şirketi", "Kargo şirketi", "Otel", "Turizm şirketi", "Alışveriş merkezi", "Bankacılık", "Enerji üretimi",
  "Madencilik", "Teknoloji şirketi", "Havayolu şirketi", "Liman işletmeciliği", "Deniz taşımacılığı", "Sağlık sektörü",
  "Eğitim sektörü", "Telekomünikasyon", "Futbol kulübü", "Uzay teknolojileri", "Uluslararası ticaret",
];

export const STAR_NAMES = ["", "Küçük işletme", "Gelişen işletme", "Profesyonel işletme", "Büyük işletme", "Premium işletme"];
export const STAR_MULT = [0, 1, 1.25, 1.6, 2.1, 2.8];
// Yıldız yükseltme şartları: [gerekli seviye, gerekli memnuniyet, gerekli personel (min üstü), maliyet çarpanı]
export const STAR_REQ: Record<number, { level: number; sat: number; extraStaff: number; costMult: number }> = {
  2: { level: 15, sat: 55, extraStaff: 0, costMult: 3 },
  3: { level: 35, sat: 65, extraStaff: 1, costMult: 8 },
  4: { level: 60, sat: 75, extraStaff: 2, costMult: 20 },
  5: { level: 85, sat: 85, extraStaff: 3, costMult: 50 },
};
export const MAX_LEVEL = 100;

export interface LeagueDef { id: number; name: string; min: number; color: string }
export const LEAGUES: LeagueDef[] = [
  { id: 1, name: "Çaylak", min: 0, color: "#8b95a8" },
  { id: 2, name: "Çırak", min: 10_000, color: "#b07a4a" },
  { id: 3, name: "Esnaf", min: 25_000, color: "#7aa35c" },
  { id: 4, name: "Tüccar", min: 50_000, color: "#3aa6a0" },
  { id: 5, name: "Girişimci", min: 100_000, color: "#3b82e0" },
  { id: 6, name: "İş İnsanı", min: 250_000, color: "#6a5fe0" },
  { id: 7, name: "Yatırımcı", min: 500_000, color: "#a24fe0" },
  { id: 8, name: "Milyoner", min: 1_000_000, color: "#e05fa8" },
  { id: 9, name: "Sanayi Patronu", min: 5_000_000, color: "#e0603f" },
  { id: 10, name: "Holding Patronu", min: 25_000_000, color: "#e08a1f" },
  { id: 11, name: "Ekonomi Kralı", min: 100_000_000, color: "#d9b21a" },
  { id: 12, name: "Milyarder", min: 1_000_000_000, color: "#f0c419" },
  { id: 13, name: "Dünya Devi", min: 10_000_000_000, color: "#35d0b0" },
  { id: 14, name: "İmparator", min: 100_000_000_000, color: "#ff7a45" },
  { id: 15, name: "Efsane", min: 1_000_000_000_000, color: "#ffd84d" },
];

export const CONFIG = {
  startCash: 10_000,
  startDiamonds: 50,
  dayRealSec: 60,            // 1 gerçek dakika = 1 oyun günü
  payCycleDays: 30,          // maaş döngüsü
  workerSalary: 4_000,       // aylık (Aşama 1: genel işçi; Aşama 2'de yıldızlı personel sistemi)
  workerHire: 1_500,
  offlineCapHours: 8,
  collectCapBase: 2,
  startDate: Date.UTC(2026, 0, 1),
};
