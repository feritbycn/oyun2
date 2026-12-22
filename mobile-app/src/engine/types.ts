export interface Worker { id: string; stars: number; level: number; job: string; spec?: boolean }      // spec: sektörün uzman rolü (Aşama 6 tamamlama)
export interface Business {
  lease?: { id: string; tier: number; zone: string; rent?: number };   // 20 aşama/Aşama 3: kiralık mekân (yalnız sunucu yazar); mülk sahipliği yok, kira sunucuda faturalanır
  co?: { id: string; p: { u: string; bp: number }[] };   // Aşama 8: ortak şirket (yalnız sunucu yazar); p = ortaklar ve net kâr payı (baz puan, 10000 = %100)
  crew?: Worker[];      // ayrıntılı personel; staff sayısından az olabilir (kalan: genel işçi)
  uid: string;
  type: string;
  city?: number;        // il plaka kodu (1–81); 0/yok = eski kayıt, ilk girişte ücretsiz seçilir
  paused?: boolean;
  name: string;
  level: number;
  stars: number;
  equip?: number;          // Aşama 6: ekipman seviyesi 0–5 (eski kayıtlarda yok = 0)
  staff: number;
  pending: number;      // eski sürüm uyumu için; artık hep 0 (gelir doğrudan kasaya akar)
  founded: number;      // kuruluş günü
  invested: number;     // satın alma + geliştirme toplamı
  totalEarned: number;
  stock?: Record<string, { n: number; cost: number }>;   // ticaret stoğu: ürün → adet, ortalama alış maliyeti
  lst?: { id: number; item: string; qty: number; price: number; acc: number; sold: number; cost: number }[];   // online pazar ilanları
  pool?: number;        // hemen satış için günlük alıcı bütçesi (TL değeri)
  lid?: number;
  brand?: boolean;      // Aşama 8: oyuncunun markasına bağlı şube
  hold?: boolean;       // Aşama 8: holding iştiraki (net kazancı holding kasasına akar)
  fr?: { id: string; code: string; owner: string; pct: number; until: number };   // franchise lisansı (sunucu sözleşmesi)
  inv?: Record<string, { n: number; cost: number; day: number; q?: "A" | "B" | "C"; ref?: string }[]>;   // Aşama 7: ürün partileri (FIFO, parti maliyeti)
  jobs?: { id: number; rid: string; batches: number; end: number; cost: number; yq?: number; ref?: string }[];   // üretim işleri (girdiler rezerve edildi)
  sold?: Record<string, { d: number; n: number }>;   // günlük NPC satış sayacı
  // 20 aşama / Aşama 7 (supply.ts)
  eq?: { id: number; model: string; bought: number; cond: number; down: number; spent: number }[];   // ekipman birimleri (capex tek sefer; bakım/enerji günlük gider)
  orders?: { id: number; pid: string; qty: number; unit: number; sup: string; arrive: number; q: "A" | "B" | "C" }[];   // yoldaki tedarik siparişleri (nakit sipariş anında ödenir)
  reorder?: Record<string, { min: number; qty: number; sup: string }>;   // otomatik sipariş eşiği
  reFail?: Record<string, string>;   // otomatik sipariş yapılamadı uyarısı
  fac?: unknown;   // Aşama 12/20: fabrika hatları/filo (factory.ts FacState)
  bayi?: unknown;   // Aşama 11/20: kurgusal marka bayiliği (bayi.ts BayiState)
  rebrand?: unknown;   // bayilikten kendi markaya geçiş (until)
  rv?: unknown;   // Aşama 10/20: yorum/puan durumu (reviews.ts RvState)
  onl?: unknown;   // Aşama 9/20: online sipariş + kurye filosu (delivery.ts OnlineState)
  coh?: { role: string; stars: number; lvl: number; n: number }[];   // Aşama 8/20: toplu personel grupları (kohort)
  shifts?: number;   // vardiya sayısı 1–3
  errDay?: number;   // hata kaydının son işlenen günü (idempotans)
  err?: { n: number; loss: number; by: Record<string, number> };   // kümülatif hata/kayıp
  waste?: { n: number; value: number };   // bozulan/fire stok (COGS'tan ayrı)
}
export interface LedgerDay { day: number; income: number; salary: number; opex: number; collected: number; bal?: number }
export interface TaskState { id: string; done: boolean; claimed: boolean }
export interface Contract { id: string; pid: string; qty: number; done: number; price: number; due: number; deposit: number; status: "acik" | "tamam" | "gecikti" | "iptal" }
export interface Ship { id: number; from: string; to: string; pid: string; lots: { n: number; cost: number; day: number }[]; arrive: number }
export interface GameState {
  brand?: { name: string; code: string; color: string; logo: string; since: number; ad: number };
  holding?: { name: string; cash: number; since: number; ceo: boolean };
  hlog?: { day: number; kind: string; amount: number }[];
  coAccrued?: Record<string, number>;   // Aşama 8: ortak şirket → "şirket:ortak" başına ortağa ödenecek birikmiş pay (ortak şirket işletmesinin net kârından düşüldü)
  frAccrued?: Record<string, number>;   // franchise sözleşmesi → marka sahibine ödenecek birikmiş komisyon (zaten franchise alandan düşüldü)
  contracts?: Contract[]; ships?: Ship[]; chainSeq?: number; shipN?: number;
  port?: Record<string, { n: number; cost: number }>; pvol?: { d: number; v: Record<string, number> }; divTotal?: number;   // Aşama 10: sanal borsa
  re?: import("./life").Prop[]; rseq?: number; reNet?: number;                                                               // gayrimenkul
  coreC?: Record<string, number>; coreDC?: Record<string, Record<string, number>>; ctl?: { city: number; pct: number; until: number };   // Aşama 13: şehir bazlı baz kâr; hâkimiyet bonusu
  pf?: number;         // 20 aşama/Aşama 5: proje kredisi fonu (kilitli); yalnız ekipman/stok/kiralama/kurulum/personel için harcanır
  gesc?: number;       // 20 aşama/Aşama 5: kefil olarak bloke edilen nakit escrow (harcanamaz/bağışlanamaz)
  bal?: number;        // 20 aşama/Aşama 4: toplam işletme dengeleme katkısı (%25 marj üst sınırı fazlası, para sink'i)
  core?: number; coreD?: Record<string, number>;      // Aşama 12: yaşam boyu baz net kâr sayacı; UTC gün → o günkü baz net kâr (sunucu yazar)
  lux?: { id: string; since: number; active: boolean }[];
  v: 1;
  name: string;
  money: number;
  diamonds: number;
  xp: number;
  day: number;                // oyun günü (kesirli)
  lastReal: number;           // son kayıt anı (ms)
  businesses: Business[];
  unpaid: number;             // ödenmemiş maaş
  ledger: LedgerDay[];
  tasks: TaskState[];
  netWorthPeak: number;
  seq: number;
  theme: "dark" | "light";
  sound: boolean;
  offlineCapHours: number;
  stats: { collected: number; upgrades: number; hired: number };
  boostUntil?: number;        // gelir ×2 bitiş günü (oyun günü)
  ads?: { day: string; count: number; lastAt: number; total: number };
  clanId?: number | null;
  hq?: number;
  market?: number;
  playSec?: number;           // toplam oynama süresi (uygulama açıkken)
  created?: number;          // ilk oyun başlangıcı (ms)
  costCutUntil?: number;     // malzeme paketi: işletme gideri −%25 bitiş günü
  renames?: number;
  bank?: import("./bank").BankState;
  rescue?: { n: number; at: number };
  xpd?: { d: number; n: number };
  seen?: { sec: string[]; city: number[]; first?: boolean };
  q?: import("./xp").QuestState;
  tv?: number;                 // zaman profili (2 = TIME_V2: 30 gerçek dk = 1 gün; yoksa V1)
  ev?: number;                 // ekonomi sürümü (2 = dengelenmiş)
  econNote?: string;            // personel piyasası yenileme sayacı                // genel merkez ili (plaka)
}
export interface OfflineReport {
  loanPaid?: number;
  seconds: number; days: number; revenue: number; opex: number; salary: number; net: number; doubled: boolean; items: { name: string; amount: number }[];
}
