# 20 aşama · Aşama 14/20 — Lüks evler, villalar, araç markaları, koleksiyon
Durum: **DEVAM EDİYOR** (ev kataloğu, konum/havuz katsayıları, çoklu ev, yükseltme, aylık giderler, 40 araçlık koleksiyon, değer kaybı/satış/yükseltme, kredi kapısı, mağaza arayüzü, 50 gerçek sprite bağlandı; seviye başına ayrı ev görselleri, kozmetik varyant ve profil vitrin seçimi yok).

## Yapılan (testli)
- **10 ev sınıfı** (`engine/estate.ts`, H01–H10, fiyatlar şartnamedeki örnek TL): konum katsayıları standart 1.0 / merkezi 1.15 / manzara 1.25 / sahile yürüyüş 1.35 / denize sıfır 1.60; sahil/deniz yalnız kıyı şehirlerinde (26 kıyı ili, sunucu doğrular); H07/H09/H10 sahili, H08/H09/H10 havuzu fiyata dahil içerir → ikinci kez çarpılmaz; havuz eklentisi yalnız H04 (+25%), H05 (+20%), H06 (+10%). Çoklu ev, ikamet seçimi. Kira değil satın alma; kişisel (işletme mekânı değil).
- **Ev gelişimi**: L1–L5, maliyet = ödenen fiyat × (0.08, 0.16, 0.28, 0.45), süreli (3/7/14/30 gün), seviye adları iç dekor/peyzaj+güvenlik/akıllı ev/premium; bitmeden satılamaz; model otomatik değişmez; seviye arttıkça gider %10 artar, değer yükseltmenin %60'ı kadar artar.
- **Aylık giderler** (30 günde bir nakitten): vergi, aidat, temizlik, bakım, sigorta, enerji. Ödenemeyen kısım **gider borcu**: net servetten düşer, yeni alım/yükseltmeyi engeller, "öde" komutu var. Gün başına bir kez (idempotent).
- **Araç koleksiyonu**: 10 KURGUSAL aile × 4 kademe = 40 model (BNC S1–S4 … ZENOVAR H1–H4), fiyat = baz × (1, 1.5, 2.4, 4), gerçek marka adı yok. Garaj kapasitesi = 1 açık otopark + ev garajları. Aylık bakım/sigorta/vergi/garaj (premium ailede ölçeklenir). Değer kaybı yaşla (aylık %1.2, taban %35) ve durumla; servis yeniler.
- **Satış**: tahmini değerin %10 altı + %3 harç (üst sınırlı), 7 gün elde tutma, satışlar arası 1 gün soğuma; al-sat zararla sonuçlanır (testli). **Kademe yükseltme**: (yeni fiyat − eski değer) + %3 işçilik, eski araç kimliği atomik değişir (çoğalma/çift tahsilat yok).
- **Kredi kapısı**: harcanabilir = serbest nakit − banka borcu; kilitli proje fonu/kefil emaneti kullanılamaz.
- **Net servet**: ev/araç tahmini satış değeriyle bir kez, gider borcu düşülür; **prestij**: benzersiz model/kademe başına, altın etkilemez; profilde (ACL aynen) ev/araç görsel yoluyla listelenir.
- **Görseller**: ZIP'teki **40 araç + 10 ev PNG** (şeffaf alpha korundu, ≤360 px, toplam ~1.3 MB, `public/assets/cars|houses`) gerçekten bağlandı; test dosyaların varlığını ve 40 farklı içeriği doğruluyor. Lazy-load, yüklenemezse "görsel yok" yedeği.
- **Arayüz** (`ui/estate_ui.tsx`, Profil → Evler & Araçlar): evler/araçlar sekmeleri, marka/fiyat/şehir/konum/havuz filtreleri, 2 öğe karşılaştırma, garajım/evlerim, satın al/yükselt/sat onay penceresi (toplam nakit + aylık gider), kredi/borç uyarısı.
- Sunucu komutları: buyHome, setResidence, upgradeHome, sellHome, buyCar, serviceCar, upgradeCar, sellCar, payEstateArrears. Migration yok (`est` alanı opsiyonel).
- Testler: `stage14_20.test.ts` (22), `server/test/estate.test.ts` (2).

## YAPILMADI / açık (dürüst)
1. **Seviye başına ayrı ev görseli yok**: L1–L5 yalnız rozet/metin; ZIP'te tek ev sprite'ı var. Sonraki sprite ihtiyacı: her model için L2–L5 (dekor/peyzaj/güvenlik/akıllı ev aksesuarları) ve sahil/havuz ayrı sınıf görselleri (H07–H10 zaten kendi sprite'ına sahip).
2. Eski **life.ts lüks eşyaları** (villa/otomobil/yat/uçak/sanat/saat, tek adet) hâlâ ayrı sistemde duruyor; yeni ev/araç sistemiyle birleştirilmedi (iki ayrı listede ama çift sayılmıyor). Eski lüks ürünlerin kapatılıp yenisine taşınması yapılmadı.
3. Garaj/dekor eşyası, ikamet edilen evin oyun etkisi (yalnız profilde "ikamet" etiketi), mülk vergisi dönemi tek aylık; yıllık vergi/ruhsat yok.
4. Profilde vitrin seçimi, ev/araç galeri kartı görseli (profil sheet'i metinle listeliyor; `img` alanı API'de var) arayüze bağlanmadı.
5. Klan ortak koleksiyonu yok (Aşama 15). Karşılaştırma yalnız temel alanlar.
6. Ev fiyatı şehre özgü endeksle değişmez (yalnız konum katsayısı); piyasa dalgalanması yok.
7. Telefonda/APK'da denenmedi; görsel boyutları (360 px) yalnız bu bütçeye göre seçildi.
