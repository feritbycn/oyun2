/** Aşama 7 (20 aşama): şartnamede istenip eksik kalan sektörler. Saf veri; ciro/gider tools/gen_sectors2.test.ts ile motorla kalibre edilip sectors3.gen.ts'e yazılır. Hepsi OYUN KURGUSUdur. */
import { D, type CatDef } from "./sectors_catalog";
export const CATALOG2: CatDef[] = [
  D("kofte", "Çiğ Köfte & Dürüm", "Perakende", 7000, 3, 2, 14, "Düşük", "Köfte ustası", "Yoğurma tezgâhı, dürüm hattı, soğutucu", { trade: 0.25 }, 70, 0.1, 0.1, "Hızlı hazırlık, düşük sermaye; öğrenci ve işyeri çevresinde güçlü."),
  D("balik", "Balıkçı", "Perakende", 14000, 6, 2, 15, "Orta", "Balıkçı", "Buz dolabı, tezgâh, fileto makinesi", { tourism: 0.3, agri: 0.1 }, 140, 0.18, 0.25, "Soğuk zincir ve hızlı bozulma; kıyı illerde güçlü."),
  D("dondurma", "Dondurmacı", "Perakende", 12000, 5, 2, 14, "Orta", "Dondurma ustası", "Dondurma makinesi, derin dondurucu, vitrin", { tourism: 0.35 }, 60, 0.2, 0.55, "Yaz sezonuna aşırı bağlı; kışın talep düşer."),
  D("lokanta", "Lokanta", "Perakende", 30000, 9, 3, 16, "Orta", "Aşçı", "Ocak, davlumbaz, buzdolabı, servis hattı", { trade: 0.3, tourism: 0.15 }, 160, 0.14, 0.1, "Günlük taze malzeme ve öğle yoğunluğu."),
  D("butik", "Butik", "Perakende", 55000, 12, 2, 18, "Orta", "Stilist", "Vitrin, kabin, aksesuar rafı", { trade: 0.4, tourism: 0.2 }, 480, 0.2, 0.25, "Sezonluk koleksiyon; marka ve itibar önemli."),
  D("beyazesya", "Beyaz Eşya Mağazası", "Perakende", 140000, 22, 4, 20, "Orta", "Satış danışmanı", "Showroom, depo, teslimat aracı", { trade: 0.5, industry: 0.15 }, 6500, 0.12, 0.1, "Yüksek bilet, kampanya dönemleri; kurulum hizmeti."),
  D("pansiyon", "Pansiyon", "Hizmet", 150000, 20, 3, 21, "Orta", "Resepsiyonist", "Odalar, kahvaltı salonu, çamaşırhane", { tourism: 0.6 }, 1200, 0.14, 0.4, "Küçük otel; sezon ve yorumlara bağlı doluluk."),
  D("mobfab", "Mobilya Fabrikası", "Üretim", 1500000, 46, 16, 30, "Orta", "Marangoz operatörü", "CNC kesim, boya hattı, paketleme", { industry: 0.55, trade: 0.25 }, 5500, 0.12, 0.1, "Kereste ve boya girdisi; mobilya mağazalarına toptan."),
  D("otoparca", "Otomotiv Parça Fabrikası", "Üretim", 2800000, 62, 22, 34, "Orta", "CNC operatörü", "CNC tezgâhlar, pres hattı, kalite laboratuvarı", { industry: 0.7 }, 9000, 0.14, 0.05, "Çelik girdisi; galeri ve servislere parça."),
  D("ambalaj", "Ambalaj Fabrikası", "Üretim", 1100000, 44, 12, 29, "Düşük", "Hat operatörü", "Oluklu hat, baskı, kesim makineleri", { industry: 0.6, trade: 0.2 }, 3800, 0.08, 0.05, "Düzenli sanayi talebi; enerji gideri belirgin."),
  D("elekfab", "Elektronik Üretim Tesisi", "Üretim", 3600000, 70, 28, 36, "Yüksek", "Montaj teknisyeni", "SMT hattı, temiz oda, test istasyonu", { industry: 0.7 }, 14000, 0.2, 0.05, "Teknoloji döngüsü ve parça tedariği riskli."),
  D("depo", "Depo İşletmesi", "Hizmet", 700000, 36, 8, 26, "Düşük", "Depo görevlisi", "Raf sistemi, forklift, paketleme alanı", { industry: 0.35, trade: 0.35 }, 1500, 0.08, 0.05, "Alan kiralama ve elleçleme; forklift ve depo personeli."),
  D("kargo", "Kargo Şirketi", "Hizmet", 1300000, 45, 16, 30, "Orta", "Kurye ve dağıtımcı", "Dağıtım araçları, aktarma merkezi, takip", { trade: 0.4, industry: 0.2 }, 1100, 0.12, 0.12, "Hacim ve rota verimliliği; yoğun dönemler kampanya."),
  D("b2b", "Ofis & B2B Hizmetleri", "Hizmet", 350000, 30, 5, 23, "Orta", "Hesap yöneticisi", "Ofis, CRM, toplantı odaları", { trade: 0.4 }, 11000, 0.16, 0.05, "Kurumsal sözleşmeler; müşteri portföyü ile büyür."),
  D("holding", "Holding", "Hizmet", 12000000, 90, 30, 40, "Yüksek", "Yönetici", "Merkez ofis, hukuk ve finans birimi", { trade: 0.4, industry: 0.3 }, 80000, 0.2, 0.03, "İştirak yönetimi; çok yüksek sermaye ve kadro.", { growth: 1.22 }),
];
