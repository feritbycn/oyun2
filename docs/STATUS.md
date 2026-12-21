# Durum raporu

## Tamamlanan (Aşama 1) — kodlandı ve otomatik testle doğrulandı
- Modern dikey mobil arayüz, koyu/açık tema, alt menü (5 sekme), animasyonlu para efekti ve ses (WebAudio).
- Ana ekran: nakit, net servet, lig, seviye/XP, günlük gelir/gider, aylık tahmini kâr, bekleyen gelir, işletme/personel sayısı, yaklaşan maaş, ödenmemiş maaş, görevler, gelir-gider grafiği, kural tabanlı Patron Asistanı.
- 10 sektör (6 başlangıç + kafe, oto tamir, restoran, süpermarket); her birinin ciro/gider/personel/risk/büyüme/dalgalanma/mevsimsellik değerleri farklı. Sektöre göre ayrışan izometrik bina çizimleri; yıldız/seviyeyle değişir.
- İşletme satın alma (isim verme, aynı sektörde çoklu), seviye (1–100), yıldız (1–5, para + seviye + memnuniyet + personel şartı), satış, personel (basit "genel işçi"), aylık maaş, ödenmemiş maaş etkisi, depo kapasiteli pasif gelir, Para Topla / Tümünü Topla.
- Oyun zamanı (1 dk = 1 gün), çevrimdışı kazanç (8 saat sınırı, giderler dahil, geri alınan saatte kazanç yok), demo reklamla ikiye katlama (bir kez).
- Net servet, 15 lig, görev ve ödül sistemi.
- Testler: `mobile-app/tests/engine.test.ts` → 19 test geçiyor.

## Eklendi (arayüz yenileme + sohbet)
- Yatay/dikey uyumlu yeni arayüz: yan menü (geniş ekran) / alt menü (dar ekran), üst bilgi çubuğu (kasa, lig, seviye, elmas, oyun tarihi), sekmeler, illüstrasyonlu sahne kartları (gün/gece döngüsü), Personel ekranı, iki sütunlu çevrimdışı özet.
- Gerçek çevrimiçi sohbet: `server/src/chat.ts` (WebSocket, 3 kanal, oda bölme, filtre, hız sınırı) + istemci. Sunucuda 4 yeni test (uçtan uca iki istemci dahil) geçiyor; istemci yerelde gerçek sunucuya bağlanıp mesaj gönderilerek tarayıcıda denendi.
- Sohbette bilinen sınırlar: oyuncu adı doğrulanmıyor, özel mesaj yok, moderasyon/şikâyet/engelleme yok, filtre listesi kısa.

## Eklendi (otomatik gelir, büyüme, reklam, sıralama, klan, hesap)
- **Otomatik gelir:** net gelir her saniye kasaya akar; "Topla" ve birikim kaldırıldı. Eski kayıtlardaki birikmiş gelir açılışta kasaya taşınır.
- **Kapasite modeli:** karşılanan müşteri/gün = gelir ÷ müşteri başı ücret; kapasite seviye ve personel sınırıyla büyür. Personel arttıkça doluluk ve gelir artar. Bina 1 katla başlar, seviye/yıldızla katlanır (sahne çiziminde de). Testli.
- **Reklam ödülleri:** nakit ödül + 10 dk gelir ×2, günlük 6 hak, 45 sn bekleme. **DEMO sağlayıcı: gerçek reklam ağı (AdMob) bağlı değil**, düğme ödülü doğrudan verir. Çevrimdışı özette "ikiye kat" aynı şekilde demo.
- **Sunucu (`server/src/social.ts`, migration 003), 25 test geçiyor:** sıralama (genel/günlük/aylık, lige göre, klan), klan sistemi (kur/ara/katıl/başvuru/ayrıl/at/rütbe/düzenle; simge, arka plan rengi, kapak), klan giriş-çıkış günlüğü, hesap aktarma kodu + bulut kayıt, yönetici para yüklemesi (oyuncu bir kez alır; defter + denetim kaydı), CORS.
- **Yönetim paneli:** oyuncu ayrıntısı (kazanç defteri, klan geçmişi, hesap olayları), para yükleme, klan listesi, klan günlüğü, hesap olayları, hile eşikleri.
- **İstemci:** ok'lu lig geçişi (açılışta kendi ligin), Günlük/Aylık/Genel, Bireysel/Klan sıralaması; Klan sekmesinde Klanım/Klan bul/Klan sıralaması; yeni tasarım sohbet (odalar: Lobi, Ortak Arayış, Borsa Köşesi); Ayarlar'da ad ve hesap aktarma. Yerel sunucuyla tarayıcıda uçtan uca denendi (ekran görüntüleriyle).
- Yerelde bulunan gerçek hata: sunucuda CORS yoktu (tarayıcı/APK çağrıları engellenirdi) ve gövdesiz POST'lar reddediliyordu; ikisi de düzeltildi, CORS testli.
- Sınırlar: ekonomi hâlâ cihazda hesaplanır; sunucu yalnızca servet artış hızını denetler (tam hile koruması değil). Günlük/aylık kazanç = doğrulanmış servet farkı. Yönetici yüklemesi alınırken uygulama çökerse tutar kaybolabilir. Klan sohbet odası, klan kasası/savaşı, arkadaşlık yok. Hesap aktarmada kod ile bulut kaydı kullanılır (e-posta/şifre girişi yok).

## Şehir güncellemesi (Türkiye haritası + il ekonomisi) — 1. dilim
**Yapıldı ve testli (istemci 36 test):**
- 81 il, gerçek (OpenStreetMap kaynaklı, sadeleştirilmiş) sınırlı SVG harita: yakınlaştır/kaydır/iki parmak, dokun-seç, il arama (ad/plaka), harita/liste geçişi, işletmesi olan iller yeşil, genel merkez ★, il başına işletme sayısı veya plaka etiketi. Harita verisi © OpenStreetMap katkıda bulunanlar (ODbL).
- İşletme kurma sihirbazı: tür → il (zorunlu, tahmini net kâra göre sıralı) → il ekonomisi, kuruluş/işe alma/ilk maaş/minimum sermaye/tahmini net kâr/geri dönüş/rekabet → ad → onay.
- İl ekonomisi gerçekten hesaba girer: müşteri, talep, ticaret/turizm/sanayi/tarım potansiyeli (sektöre göre ağırlıklı), kuruluş, kira, bakım, lojistik, maaş katsayısı, rekabet, büyüme. Uç değerler testle sınırlandı; her ilde çay ocağı pozitif net kâr.
- Aynı ilde aynı türden sınırsız şube; rekabet müşteri paylaşımı (en fazla %40 düşüş); her şube ayrı seviye/personel/gelir/gider; şubeye otomatik ad ("Çay Ocağı – İstanbul 3. Şube") veya özel ad; gelir/gider/maaş il katsayısıyla.
- İl detay ekranı: işletme/personel/değer/ciro/gider/net, en çok kazandıran, zarar edenler, il katsayıları, yatırım fırsatları (hesaplanmış), sektör talepleri, şubeler, personel, gelir-gider raporu, genel merkez seçimi.
- Eski kayıtlar korunur; ilsiz işletmeler için ücretsiz tek seferlik il seçimi. İlk işletmede 1 personel ücretsiz (maaşı normal). Faaliyet durdurma/yeniden başlatma (bakım gideri %40 sürer, açıkça gösterilir).
- Para gösterimi: 1.250 ₺ / 1,25 Milyon / Milyar / Trilyon / Katrilyon… 3.000 işletmede 1 dakikalık ilerleme hızlı test edildi (toplu hesap; işletme başına zamanlayıcı yok).
**YAPILMADI (bu dilimde yok; sahte buton eklenmedi):** marka/zincir ve marka geliştirme, franchise, hizmet kilidi ve ürün/ekipman ağaçları (çay ocağı okey masası vb.), ekipman satın alma, fiziksel genişletme, yönetici pozisyonları (şehir müdürü vb.), toplu işlemler, personelin şubeler arası atanması/transferi (personel hâlâ "genel işçi"), dinamik şehir fırsatları, şehirler arası ticaret/lojistik, işletme dönüşümü, işletme taşıma/birleştirme, prestij, başarılar/rozetler, çoklu ülke altyapısı, yeni reklam türleri, klan ortak işletmeleri, Patron Asistanı'nın şehir/marka analizleri, sektörlere özel yeni görseller, yönetim panelinden il/ekonomi katsayısı düzenleme (değerler şimdilik kodda), şehir veritabanı tabloları ve migration'ları (şubeler yalnızca cihazdaki kayıtta/bulut kaydında), başlangıç kredisi.
**Sınırlar:** il değerleri benim ürettiğim denge simülasyonudur, ayar gerektirir; JS sayıları ~9×10¹⁵ üstünde tam hassasiyet vermez (üstü yaklaşık; sunucuda BigInt/numeric gerekir); harita sınırları sadeleştirilmiş olduğundan küçük iller (ör. Yalova, Kilis) küçük görünür.

## Telefondan gelen geri bildirim düzeltmeleri
- Cihazda ₺ simgesi görünmüyordu (sistem yazı tipi desteklemiyor) → para artık "TL" yazılır; yazı tipi Roboto öncelikli.
- Harita etiket seçimi açılır liste yerine hap düğmeler. Tüm pencerelerde geri düğmesi; Android geri tuşu açık pencereyi kapatır (APK'da denenmedi, tarayıcıda geri ile denendi).
- Menü simgeleri emoji yerine özel çizgi simgeler.
- Personel piyasası: işletme başına 10 aday (1–5 yıldız, farklı seviye), yıldız/seviyeye göre işe alma ücreti ve maaş, verim çarpanı (testli). İşe alma, çıkarma ve aday yenileme onaylı. Meslek adı şimdilik görünümdür (etkisi yok). Aday yenileme 500 TL.
- Eski "genel işçi" kayıtları korunur.

## Klan: arama, davet, gizlilik
- Klan ara: ada veya klan koduna (etiket) göre; sonuçta sıra, üye/kapasite, katılım türü görünür. Klan davet kodu (yetkili üretir/yeniler, eski kod geçersiz olur) ile kapalı klana da girilir. Oyuncu kodu ile belirli oyuncuya davet gönderilir; oyuncu "Davetlerim"den kabul/ret eder. Davetler klan günlüğüne yazılır.
- Gizlilik (sunucu tarafında zorunlu, testli): klan toplam servet/parası ve üye servetleri yalnızca kendi klanının lider/yardımcı/yetkililerine görünür; dışarıdan ve sıradan üyeler görmez. Sıralamada para yerine 🔒; sıra ve üye sayısı herkese açık. Yönetim paneli her şeyi görür.
- Not: oyunda ayrı bir "klan kasası" henüz yok; gizlenen değer üyelerin toplam net servetidir.

## Doğrulanmayan
- Gerçek Android cihazda çalışma (APK CI'da derlenir; cihazda denenmedi).
- Oyun dengesi uzun oturumda (yüksek seviyelerde rakamlar çok büyür; ayar gerekir).
- Release imzalama akışı (Secrets ile) hiç çalıştırılmadı.

## Yapılmadı (şartnamedeki sonraki aşamalar)
- Aşama 2: yıldızlı personel piyasası, seviye/eğitim/terfi, motivasyon, sözleşme (şimdiki "genel işçi" geçicidir).
- Aşama 3: 42 sektörün kalanı, tedarik zinciri, banka/kredi, holding, dinamik ekonomi olayları, ticari fırsatlar/açık artırma.
- Aşama 4–5: sunucu, hesaplar, sıralama, sohbet, arkadaşlık, para transferi, ortak şirketler.
- Aşama 6–7: klan sistemi, savaşlar, projeler, sezonlar.
- Aşama 8–9: mini oyunlar, gerçek reklam (AdMob), satın alma, bildirimler (FCM), yönetim paneli, hile önleme.
- Arkadaşlar sekmesi bilerek "yapılmadı" işaretlidir. Sunucu yokken Sıralama/Klan/Sohbet uydurma veri göstermez.

## Mağaza, profil, gün sayacı (cihazda denenmedi)
- Mağaza (altınla): Gelir ×2 30 dk, işletme gideri −%25 30 dk, nakit paketi, personel piyasası yenileme. Çalışır; testlidir.
- Reklam kaldırılmadı; reklamla +5 altın seçeneği eklendi (hâlâ DEMO, gerçek reklam ağı yok).
- Altın satın alma (gerçek para) YOK; Google Play Faturalandırma bağlanınca eklenecek. Stok/malzeme sistemi yok.
- Üst sağ çip: "Gün N" (oyunda geçen gün) + takvim tarihi.
- Profil: varlık, sıra (sunucu bağlıysa), lig, oynama süresi, gün, ad değiştirme (30 altın).
- Puanlama: Google Play bağlantısı oyun yayınlanana kadar açılmaz; e-posta için VITE_FEEDBACK_EMAIL gerekir.
- İşletme ayrıntı ekranı kompakt 2 sütunlu kartlara çevrildi.

## Yeni sektörler ve güncelleme (cihazda denenmedi)
- 8 yeni sektör: Fast Food, Araç Galerisi, Araç Kiralama, Akaryakıt, Lüks Galeri, Otel, AVM, Otomobil Firması (toplam 18). Önceden vardı: oto yıkama, oto tamir, süpermarket.
- Araç markaları kurgusaldır (BNC, Marsides, Audo...); fiyat listesi ayrıntı ekranında. Tek tek araç alım-satımı/stok YOK: gelir sektör modeliyle hesaplanır.
- Güncelleme kaydı: kayıt telefonda localStorage'da durur; APK artık sabit debug anahtarıyla imzalanır ve sürüm numarası her derlemede artar, yani sonraki APK eskisinin üzerine kurulur ve kayıt silinmez. Bu değişiklikten ÖNCEKİ APK farklı anahtarla imzalıydı: bir kez kaldırıp yeniden kurmak gerekir (önce Ayarlar'dan hesap aktarma kodu al).

## Banka sistemi (motor testli; cihazda denenmedi)
**Çalışan ve test edilen (63 istemci + 29 sunucu testi):** kilit/şart ilerleme göstergesi (seviye 5, net servet 15.000, 1 işletme; bir kez açılınca kalıcı), dinamik kredi limiti (servet + aylık net kâr + puan + müşteri seviyesi, sabit tavan yok), 4 kredi türü (esnaf, işletme, personel, holding: ayrı faiz katsayısı/vade/üst tutar/müşteri seviyesi şartı), 3–48 ay vade, onay ekranı (faiz, toplam, taksit, ilk/son ödeme, kâr oranı, tahmini nakit), her 30 oyun günü **otomatik taksit** (aynı taksit iki kez kesilmez, çevrimdışıyken de işlenir, saati geri alma kazanç vermez), yetersiz bakiyede gecikmiş borç + sınırlı gecikme faizi + puan düşüşü + 3 ay sonra yeni kredi kapanması, yeni para gelince otomatik tahsilat, kredi puanı (0–1000) ve müşteri seviyeleri (faiz indirimi/limit), erken ödeme (tam kapama: kalan faizin %50'si silinir; kısmi: taksiti azalt veya vadeyi kısalt), borç yapılandırma (maliyeti gösterilir, kredi başına en çok 2), mevduat (vadesiz + 7/15/30/90/180 gün; faizler kredi maliyetinden düşük, krediyle mevduat kâr ettirmez), net servet = nakit + varlık + mevduat − borç (kredi çekmek serveti artırmaz), nakdi yetmeyen işletmeyi eksik tutar kadar kredi ile kurma, Patron Asistanı önerileri (onaysız işlem yapmaz), uygulama içi bildirimler (türe göre kapatılabilir), isteğe bağlı DEMO reklamlar (sonraki kredide faiz %5 indirimi, taksit erteleme [borç silinmez], gecikme cezasında %50), yönetim paneli → "Bankacılık" sekmesi (JSON; yeni APK gerekmez, imzalanmış krediler değişmez), sunucuda `bank_config` tablosu.
**Yapılmadı / sınırlı:** (1) Kredi işlemleri istemcide hesaplanır, sunucu kredi defterini doğrulamıyor; sunucu yalnız servet büyüme hızını denetler (hileye açık, özellikle kayıt düzenleme). (2) Amaca kısıtlı krediler (fabrika/araç/gayrimenkul/inşaat/ekipman/şube) YOK; fabrika vb. sektör olmadığı için. (3) Taksitli işletme/ekipman satın alma (peşinat) yok; yalnız "eksik tutarı krediyle kur". (4) Uzun süreli gecikme için "ekonomik yaptırım" yok (yalnız limit/puan/yeni kredi engeli). (5) Telefon bildirimi yok, uygulama içi. (6) Banka kampanyaları ve "özel işletme finansman teklifi/yatırım fırsatı" reklamları yok. (7) Yönetim panelinde "şüpheli kredi işlemleri" ayrı liste yok. (8) Mevduat tavanı yok. (9) Müşteri seviyesi profil simgesi yok.

## Günlük giriş ödülü (sunucu testli; cihazda denenmedi)
- 7 günlük döngü (altın + net gelire göre nakit). Gün ve saat **sunucuda** (İstanbul saati, 00:00'da yenilenir) tutulur; telefon saati hiç kullanılmaz. Aynı gün ikinci talep reddedilir (eşzamanlı istekte de tek ödül); gün atlanırsa seri sıfırlanır.
- Yalnız sunucuya bağlıyken çalışır; yerel demo modunda ödül yoktur (saat hilesine açık olacağı için).
- Sınırlama: ödül sunucuda "alındı" yazılır, istemciye ise yanıtla uygulanır; yanıt gelmeden uygulama kapanırsa o günün ödülü kaybolur (yönetim panelinden elle yükleme yapılabilir).

## Üst çubuk sadeleştirme ve bildirimler (cihazda denenmedi)
- Üst çubuk: sol üstte profil resmi + ad + lig/seviye (dokununca Profil), sağda kasa; altında altın, takvim tarihi ve 3-4 simge (günlük ödül, banka, mağaza, ayarlar). Profil resmi şimdilik adına göre üretilen portredir; kendi fotoğrafını yükleme YOK.
- Ayarlar'daki ücretsiz ad değiştirme kaldırıldı (ad yalnız Profil'den 30 altınla değişir).
- **Yerel bildirimler (Android):** uygulama arka plana geçince telefonda planlanır, öne gelince iptal edilir: günlük hediye hatırlatması (alınmadıysa 20:00, alındıysa ertesi gün 10:00; yalnız sunucuya bağlıyken), çevrimdışı sınır dolunca "işletmelerin durdu", 3 gün sonra "seni özledik", kasa yetersizse yaklaşan kredi taksiti. Ayarlar'dan türe göre kapatılır. İzin ilk açılışta istenir.
- **YOK:** arkadaş isteği / klan daveti / "sana hediye geldi" gibi başkalarının eylemiyle tetiklenen bildirimler. Bunlar sunucudan anlık bildirim (Firebase Cloud Messaging) gerektirir; Firebase projesi ve google-services.json olmadan yapılamaz.

## Stoklu ticaret: Telefon Mağazası, galeri, lüks galeri (testli; cihazda denenmedi)
- Yeni sektör **Telefon Mağazası** (kurgusal markalar: iFon, Samsang, Xiaomo, Hawei...; en pahalı iFon 17 Pro Max ≈ 98.000 TL). Araç Galerisi ve Lüks Araç Galerisi de aynı sisteme geçti (BNC, Marsides, Ferrary... ). Otomobil Firması hâlâ yalnız fiyat listesi.
- İşletme ayrıntısı → "Ticaret": **Toptan al** (piyasanın %90'ı; 1/10/50/100 adet; depo 100 + 10×seviye adet), **Stok · hemen sat** (piyasa değerinden ya da +%5 teklifle; nakit anında; günlük alıcı bütçesi ile sınırlı), **Online pazar** (ilan fiyatı piyasanın %90–115'i; fiyat yükseldikçe satış yavaşlar; %6 komisyon; uygulama kapalıyken de satılır).
- Piyasa fiyatı ±%10 günlük dalgalanır (deterministik, yukarı/aşağı oku gösterilir). Stok net servete alış maliyetiyle girer (alım serveti değiştirmez).
- Bütçe/sömürü: toptan al → hemen sat kâr marjı alıcı bütçesiyle sınırlıdır (testle doğrulandı); denge cihazda oynanarak ayarlanmalıdır.
- **Yok:** yeni model çıkınca eski modelin ucuzlaması, ürün bozulması/kayıp, tedarikçi seçimi, bankayla stok kredisi, diğer sektörlerde stok, "satın alma teklifi veren alıcı" (pazarlık). Pazarlık yerine sabit teklif seçeneği (+%5) vardır.

## Yeni ana sayfa, açılış ekranı, logo (tarayıcıda görüldü; telefonda denenmedi)
- Ana sayfa taslağa göre: ülke/şehir seçici + "Şehir Haritası", seçili şehrin kartı (şube, günlük gelir/gider/net kâr), şehirdeki işletmeler sektöre göre gruplu (risk, geri dönüş, net kâr, şube sayısı; dokununca ayrıntı), Yeni Şube Aç / Personel Yönetimi / Banka & Kredi, "Şehirlerim" listesi ve "Büyüme Hedefi" (= ilk alınmamış görev, gerçek ödül). Üst çubukta Kasa + Net Servet. Eski 8'li istatistik "Genel durum" açılır kutusuna taşındı; reklam, grafik, asistan ve görevler korundu.
- Taslaktaki küçük Türkiye haritası ana sayfaya konmadı (harita sekmesi var). Ülke seçici yalnız Türkiye'yi gösterir (başka ülke yok). Alt menü taslaktaki 5 yerine 7 sekme (Harita ve Personel ayrı).
- Açılış ekranı: sizin görseliniz + ilerleme çubuğu (≈3,8 sn'de, yavaş-hızlı-yavaş dolar; hemen dolmaz). Giriş ekranında logo. Uygulama simgesi (Android launcher) sizin logonuzdan üretildi.

## Ekonomi dengeleme güncellemesi (birim testlerle doğrulandı; telefonda denenmedi)
**Yapılanlar (kod + test):**
- Zaman: 5 gerçek dakika = 1 oyun günü (150 dk = 1 oyun ayı). Kredi vadesi/bildirim/reklam süreleri `CONFIG.dayRealSec`'ten hesaplanır; krediler oyun günüyle saklandığı için mevcut krediler korunur.
- Kök neden düzeltmeleri: gelir ve gider artık seviyeyle **doğrusal** (1 + (L−1)×0,08); eski üstel çarpan kaldırıldı. Yıldız × personel bonusu ortak üst sınırla (varsayılan ×3) sınırlı; İşletme detayında çarpanlar gösterilir. Yeni sektörlerin müşteri ücreti tablosu eklendi (eskiden varsayılan 50 TL ⇒ 537 bin müşteri/gün).
- Geliştirme maliyeti: kuruluş×0,35×(1+L/10)^2,2. Seviye kapıları (10, 20, 30, 40, 50, 75, 100): ekipman/otomasyon sistemi henüz olmadığı için personel, yıldız, memnuniyet ve uzman personel şartlarına bağlandı (gerçek ekipman sistemi YOK).
- XP: kazanılan paradan XP verilmez. Kaynaklar: ilk işletme, yeni sektör/şehir (yalnız ilk kez), geliştirme/yıldız/işe alım (günlük yumuşak sınırlı), günlük+haftalık görevler (seviyeye ölçekli), mevcut görevler. Seviye eğrisi: bir sonraki seviye için 100+20×L^1,35 (L200 ≈ 25,6 bin); seviye sınırı kaldırıldı (1000 güvenlik tavanı).
- Sektörler: açılış seviyeleri ve gelirler gerçek formüle göre ayarlandı; geri dönüş (net kâra göre) 24–390 oyun günü (tablo `docs/ECONOMY_SIM.md`). Seviyeye bağlı işletme sayısı sınırı: 3 + 0,8×seviye (yalnız yeni alımları etkiler).
- Kredi: seviye tavanı 5000×L^2,2; toplam taksit aylık net kârın %55'ini aşamaz; krediler arası 7 oyun günü bekleme. Kredi XP vermez.
- Reklam/mağaza gelir bonusu üst üste binmez; kalan süre en fazla 30 gerçek dakika. Çevrimdışı sınır 8 saat (yönetim panelinden 1–12).
- Eski kayıt: ekonomi sürümü 2'ye geçişte işletme/para/borç korunur, XP kilometre taşlarından yeniden hesaplanır, işletme "yatırım" değeri yeni maliyet formülünü aşıyorsa düşürülür ve oyuncuya açıklama notu gösterilir.
- Yönetim: "Ekonomi Denge Merkezi" (sınırlı/doğrulanmış çarpanlar, sektör çarpanı, sektör açılış seviyesi, sürüm, denetim kaydı, varsayılana dön), test hesabı işaretleme (sıralamadan çıkar) ve yalnız test hesabına ekonomi sıfırlama.
- Simülatör: `mobile-app/tests/econ_sim.test.ts` 10 profil × 7 kontrol noktasını GERÇEK motorla çalıştırır ve `docs/ECONOMY_SIM.md` üretir.

**Bilinen sınırlar (dürüst durum):**
- Ekonomi hâlâ cihazda hesaplanır; sunucu tam hile koruması değildir (yalnız servet artış hızını denetler). Yönetim ayarı ve ekonomi sıfırlama istemciye "iyi niyetle" uygulanır.
- Simülatördeki oyuncu basit bir bottur; seviye kapılarını (ör. 4★ uzman personel) kullanmadığı için orta seviyelerde takılıyor. Raporda normal profil 90. günde ~Sv 33, yoğun profil 180. günde ~Sv 117: hedeflerin (Sv 50: 1–2 ay, Sv 100: 3–6 ay) normal oyuncu için **yavaş** kaldığı görülüyor; XP/görev değerleri gerçek oyuncu verisiyle yeniden ayarlanmalı (panelden XP çarpanı değiştirilebilir). Servet büyümesi ise hâlâ hızlı (AFK profil 180 günde ~157 milyon TL).
- Sistem sıfırdan gerçek oyuncuyla test edilmedi. Prestij, fabrikalar, ekipman/otomasyon, banka dışı para yutakları (lüks harcama vb.), aylık denge raporu ve sunucu doğrulamalı kredi YOK.
- Bildirim/Android davranışı değişmedi; APK'da bu sürüm CI'dan geçince denenmelidir.

## Aşama 4 tamamlama: kod bölme
9 ağır sheet (banka, ticaret, zincir/sözleşme, marka, yaşam, sohbet2, haftalık, klan savaşı, pazar) `React.lazy` ile ayrı parçalar; ana paket 511→449 kB. FPS/açılış süresi gerçek cihazda ÖLÇÜLMEDİ.
