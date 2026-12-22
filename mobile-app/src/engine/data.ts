import { NEW_SECTORS } from "./sectors2.gen";
import { NEW_SECTORS3 } from "./sectors3.gen";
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
  tradeBase?: [number, number]; // stoklu ticaret: [hemen satış, online] günlük alıcı bütçesi (TL, 1. seviye)
  tint: [string, string];  // bina renkleri
  blurb: string;
  group?: string;          // Aşama 6: sektör grubu
  role?: string;           // uzman personel rolü
  ticket?: number;         // müşteri başı bilet (TL, 1. seviye)
  license?: boolean;       // kurgusal oyun içi ruhsat gerekir
}

export const SECTORS: SectorDef[] = [
  { id: "cay", name: "Çay Ocağı", cost: 3000, reqLevel: 1, revPerDay: 340, opexPerDay: 73, minStaff: 1, equipment: "Semaver, masa takımı", risk: "Düşük", growth: 1.14, volatility: 0.05, season: 0.12, capDays: 2, tint: ["#2f9e6f", "#c9f2dc"], blurb: "Düşük sermaye, istikrarlı gelir. Kışın talep artar." },
  { id: "manav", name: "Sebze & Meyve Dükkânı", cost: 3500, reqLevel: 3, revPerDay: 340, opexPerDay: 212, minStaff: 1, equipment: "Reyon, soğutucu", risk: "Orta", growth: 1.15, volatility: 0.22, season: 0.2, capDays: 1.5, tint: ["#e0682d", "#ffe2c4"], blurb: "Bozulan ürün gideri yüksek, talep oynak." },
  { id: "bakkal", name: "Küçük Bakkal", cost: 4000, reqLevel: 1, revPerDay: 450, opexPerDay: 261, minStaff: 1, equipment: "Raf, kasa", risk: "Düşük", growth: 1.16, volatility: 0.08, season: 0.06, capDays: 2.5, tint: ["#3b6fe0", "#d6e4ff"], blurb: "Dengeli ve öngörülebilir. İlk adım için ideal." },
  { id: "aksesuar", name: "Telefon Aksesuar Dükkânı", cost: 5000, reqLevel: 3, revPerDay: 520, opexPerDay: 317, minStaff: 1, equipment: "Vitrin, tamir tezgâhı", risk: "Orta", growth: 1.17, volatility: 0.15, season: 0.1, capDays: 2, tint: ["#8a4fe0", "#eadcff"], blurb: "Trend ürünlerde yüksek marj, stok riski var." },
  { id: "yikama", name: "Oto Yıkama", cost: 6500, reqLevel: 5, revPerDay: 1100, opexPerDay: 340, minStaff: 2, equipment: "Basınçlı yıkama, kurutma", risk: "Orta", growth: 1.16, volatility: 0.18, season: 0.3, capDays: 1.5, tint: ["#16a8c7", "#d0f4fb"], blurb: "En az 2 personel ister; yazın talep patlar." },
  { id: "eticaret", name: "Küçük E-Ticaret", cost: 8000, reqLevel: 6, revPerDay: 540, opexPerDay: 363, minStaff: 1, equipment: "Depo rafı, paketleme", risk: "Yüksek", growth: 1.21, volatility: 0.3, season: 0.15, capDays: 3, tint: ["#e0a216", "#fff0c4"], blurb: "Başta zayıf, yükseldikçe en hızlı büyüyen sektör." },
  { id: "kafe", name: "Kafe", cost: 18000, reqLevel: 8, revPerDay: 1350, opexPerDay: 716, minStaff: 2, equipment: "Espresso makinesi, mobilya", risk: "Orta", growth: 1.17, volatility: 0.14, season: 0.1, capDays: 2, tint: ["#a05a2c", "#f3dcc8"], blurb: "Müşteri memnuniyeti geliri güçlü etkiler." },
  { id: "tamir", name: "Oto Tamir", cost: 26000, reqLevel: 15, revPerDay: 1500, opexPerDay: 969, minStaff: 3, equipment: "Lift, diagnostik cihaz", risk: "Düşük", growth: 1.15, volatility: 0.06, season: 0.05, capDays: 3, tint: ["#5b6577", "#dfe3ec"], blurb: "Usta personel gerektirir, talep istikrarlı." },
  { id: "restoran", name: "Restoran", cost: 45000, reqLevel: 12, revPerDay: 2960, opexPerDay: 1597, minStaff: 4, equipment: "Endüstriyel mutfak", risk: "Yüksek", growth: 1.18, volatility: 0.2, season: 0.18, capDays: 1.5, tint: ["#c22d4a", "#ffd6de"], blurb: "Yüksek ciro ama yüksek gider ve personel ihtiyacı." },
  { id: "market", name: "Süpermarket", cost: 90000, reqLevel: 20, revPerDay: 3620, opexPerDay: 2338, minStaff: 6, equipment: "Soğuk hava deposu, kasa hattı", risk: "Orta", growth: 1.15, volatility: 0.07, season: 0.08, capDays: 3, tint: ["#2c7a3f", "#d3f0dc"], blurb: "İnce marj, büyük hacim, geniş depo." },
  { id: "fastfood", name: "Fast Food Zinciri Şubesi", cost: 60000, reqLevel: 10, revPerDay: 3980, opexPerDay: 2342, minStaff: 5, equipment: "Izgara hattı, sipariş kiosku", risk: "Orta", growth: 1.17, volatility: 0.14, season: 0.1, capDays: 1.5, tint: ["#e0402d", "#ffe0a8"], blurb: "Yüksek hacimli, düşük marjlı hızlı servis. Kalabalık illerde parlar." },
  { id: "telefon", name: "Telefon Mağazası", cost: 150000, reqLevel: 22, revPerDay: 1910, opexPerDay: 1387, minStaff: 3, equipment: "Vitrin, tamir servisi, depo", risk: "Orta", growth: 1.15, volatility: 0.12, season: 0.1, capDays: 3, tradeBase: [35000, 60000], tint: ["#1f6feb", "#d4e4ff"], blurb: "Telefon markalarını toptan al, mağazada ya da online pazarda sat. Fiyatlar günden güne oynar." },
  { id: "galeri", name: "Araç Galerisi", cost: 120000, reqLevel: 25, revPerDay: 1410, opexPerDay: 923, minStaff: 4, equipment: "Vitrin alanı, ekspertiz bölümü", tradeBase: [160000, 260000], risk: "Orta", growth: 1.16, volatility: 0.2, season: 0.12, capDays: 4, tint: ["#2f4a7a", "#d3def5"], blurb: "İkinci el ve sıfır araç alım-satımı. Fiyat listesi ayrıntı ekranında." },
  { id: "kiralama", name: "Araç Kiralama", cost: 150000, reqLevel: 18, revPerDay: 3430, opexPerDay: 3063, minStaff: 3, equipment: "Filo, sigorta, teslim noktası", risk: "Orta", growth: 1.15, volatility: 0.16, season: 0.35, capDays: 3, tint: ["#d98a1a", "#fdecc8"], blurb: "Turistik illerde yazın çok kazandırır." },
  { id: "akaryakit", name: "Akaryakıt İstasyonu", cost: 250000, reqLevel: 30, revPerDay: 6310, opexPerDay: 4681, minStaff: 5, equipment: "Pompa adaları, depo, market", risk: "Düşük", growth: 1.14, volatility: 0.06, season: 0.1, capDays: 3, tint: ["#d63a3a", "#ffe1e1"], blurb: "Düzenli ama dar marjlı; ana yollar üzerindeki illerde güçlü." },
  { id: "luxgaleri", name: "Lüks Araç Galerisi", cost: 900000, reqLevel: 40, revPerDay: 8760, opexPerDay: 7448, minStaff: 6, equipment: "Cam vitrin, VIP salon, özel servis", tradeBase: [1200000, 2000000], risk: "Yüksek", growth: 1.2, volatility: 0.35, season: 0.1, capDays: 6, tint: ["#1d1f2b", "#c6a85a"], blurb: "Milyonluk arabalar. Az müşteri, büyük satış; talep dalgalıdır." },
  { id: "otel", name: "Otel", cost: 1200000, reqLevel: 50, revPerDay: 19170, opexPerDay: 11335, minStaff: 12, equipment: "Odalar, resepsiyon, restoran", risk: "Orta", growth: 1.16, volatility: 0.15, season: 0.4, capDays: 3, tint: ["#2a7f8f", "#d8f2f6"], blurb: "Turizm potansiyeli yüksek illerde ve yaz aylarında kazandırır." },
  { id: "avm", name: "Alışveriş Merkezi", cost: 2500000, reqLevel: 60, revPerDay: 23930, opexPerDay: 18747, minStaff: 20, equipment: "Mağaza katları, otopark, sinema", risk: "Orta", growth: 1.15, volatility: 0.08, season: 0.1, capDays: 4, tint: ["#8a4fe0", "#e9ddff"], blurb: "Büyük yatırım; kiracılardan istikrarlı gelir. Büyük şehirlerde çok daha iyi." },
  { id: "araba", name: "Otomobil Firması", cost: 6000000, reqLevel: 100, revPerDay: 57670, opexPerDay: 56121, minStaff: 40, equipment: "Montaj hattı, Ar-Ge, bayi ağı", risk: "Yüksek", growth: 1.19, volatility: 0.25, season: 0.08, capDays: 6, tint: ["#3b3f55", "#cfd5ee"], blurb: "Kendi markanı üret, bayilere sat. Model fiyat listesi ayrıntı ekranında." },
];

SECTORS.push(...NEW_SECTORS, ...NEW_SECTORS3);
export const SECTOR_MAP: Record<string, SectorDef> = Object.fromEntries(SECTORS.map((s) => [s.id, s]));

// Aşama 6 sonrası HÂLÂ eklenmemiş sektörler (aktif değil, oynanamaz): sonraki aşamalarda/tur planında.
export const PLANNED_SECTORS: string[] = [
  "Gayrimenkul yatırımları", "Kereste fabrikası", "Beton/çimento fabrikası", "Bankacılık/finans (sanal)", "Madencilik",
  "Havayolu şirketi", "Liman işletmeciliği", "Deniz taşımacılığı", "Tren taşımacılığı", "Telekomünikasyon", "Medya", "Spor kulübü", "Uzay teknolojileri", "Uluslararası ticaret", "Depo", "Rüzgâr enerjisi",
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
  dayRealSec: 1800,          // TIME_V2 (Aşama 9): 30 gerçek dakika = 1 oyun günü; 30 gün = 1 ay; 360 gün = 1 yıl. Eski profil V1 = 300 sn (calendar.ts, geçiş: migrateTime)
  payCycleDays: 30,          // maaş döngüsü
  workerSalary: 4_000,       // aylık (Aşama 1: genel işçi; Aşama 2'de yıldızlı personel sistemi)
  workerHire: 1_500,
  offlineCapHours: 8,
  collectCapBase: 2,
  startDate: Date.UTC(2026, 0, 1),
};

// ---------- araç fiyat listeleri (marka adları kurgusaldır; gerçek markalarla ilgisi yoktur) ----------
export interface CarModel { brand: string; model: string; price: number; tier: "Ekonomik" | "Orta" | "Lüks" | "Süper lüks" }
export const CAR_CATALOG: CarModel[] = [
  { brand: "Fiyat", model: "Kent 1.3", price: 620_000, tier: "Ekonomik" }, { brand: "Renolt", model: "Clio X", price: 710_000, tier: "Ekonomik" },
  { brand: "Hyundal", model: "i20 Plus", price: 780_000, tier: "Ekonomik" }, { brand: "Tayota", model: "Corolla S", price: 1_050_000, tier: "Orta" },
  { brand: "Foard", model: "Fokus ST", price: 1_150_000, tier: "Orta" }, { brand: "Volksvagen", model: "Pasat 2.0", price: 1_650_000, tier: "Orta" },
  { brand: "BNC", model: "320x Sedan", price: 4_200_000, tier: "Lüks" }, { brand: "Marsides", model: "C-Klas Pro", price: 4_800_000, tier: "Lüks" },
  { brand: "Audo", model: "A5 Quattra", price: 4_000_000, tier: "Lüks" }, { brand: "Porshe", model: "Karrera 911", price: 9_500_000, tier: "Süper lüks" },
  { brand: "Bentlay", model: "Kontinental GT", price: 18_000_000, tier: "Süper lüks" }, { brand: "Lamborgin", model: "Urkan", price: 22_000_000, tier: "Süper lüks" },
  { brand: "Ferrary", model: "Roma Sport", price: 25_000_000, tier: "Süper lüks" }, { brand: "Rolls Roys", model: "Hayalet", price: 35_000_000, tier: "Süper lüks" },
];
const OWN: [string, number][] = [["Şehir (mini)", 450_000], ["Sedan", 900_000], ["SUV", 1_700_000], ["Spor", 3_600_000], ["Lüks amiral", 6_800_000]];
/** Sektörün satış/üretim listesi; yoksa null. Araba firmasında marka adı işletmenin adıdır. */
export function priceList(type: string, bizName: string): { name: string; sub: string; price: number }[] | null {
  if (type === "galeri") return CAR_CATALOG.filter((c) => c.tier === "Ekonomik" || c.tier === "Orta").map((c) => ({ name: `${c.brand} ${c.model}`, sub: c.tier, price: c.price }));
  if (type === "luxgaleri") return CAR_CATALOG.filter((c) => c.tier === "Lüks" || c.tier === "Süper lüks").map((c) => ({ name: `${c.brand} ${c.model}`, sub: c.tier, price: c.price }));
  if (type === "araba") return OWN.map(([m, p]) => ({ name: `${bizName} ${m}`, sub: "Kendi markan", price: p }));
  return null;
}
