# 20 aşama · Aşama 9/20 — Online sipariş, kurye, teslimat araçları
Durum: **DEVAM EDİYOR** (motor, sunucu komutları, panel ve 5 kurye görseli testli/derlendi; batch teslimat, B2B lojistik araçları ve gerçek zamanlı manuel oynanış sorunları açık).

## Yapılan (testli; mobil 266, sunucu 154)
- **Akış** (`engine/delivery.ts`): pending → accepted → prepared → packed → enroute → delivered | canceled | rejected | refunded. Sipariş: kimlik, NPC müşteri, ürün/adet, bedel, mesafe, söz verilen süre, durum. Üretim günlük ve deterministiktir (işletme+gün tohumu).
- **Para çoğalmaz**: online talep, işletmenin soyut cirosunun %25'lik PAYIDIR. Online AÇIKKEN bu pay soyut ciroda yoktur; yalnız teslim edilen sipariş kazandırır. Teslim geliri ve araç giderleri `economy.advance` içinden, **%25 marj tavanı yolundan** geçer (test: online açık net ≤ kapalı net). Eski "ticaret payı tavan dışı" açığı burada tekrarlanmadı.
- **Stok**: stok gerektiren sektörlerde (restoran, kafe, market…) kabulde stok REZERVE edilir; rezerve stok satış/sevk/üretim/tüketime kapalı; paketlemede tüketilir; iptalde serbest kalır. Stoksuz otomatik kabul yapılmaz (sipariş iptal, puan düşer). İki siparişin son stoğu alması engelli (test).
- **ETA**: hazırlık + kuyruk + rota; rota = baz(60/50/40/30/20) × mesafe/3 km × trafik (12–14, 18–21 ×1.3; gece ×0.85) × sürücü yıldızı (−%3/★) × bakım (≥%50 durum ×1, <50 ×1.2, <25 ×1.4), en az 20 dk. Motor yükseltmesi yalnız rota kısmını iyileştirir (hazırlık sabit). Baz örnek testli.
- **Kurye filosu**: 5 model (30k/60k/100k/200k/350k TL, görseller `public/assets/courier/m1–m5.png`, 256 px), araç başına bir sürücü ('Kurye' rolünde personel) gerekir; bir kurye aynı anda tek rota; paralel teslimat sürücü sayısı kadar. Alım, yükseltme (eski aracın %60 değerini düşer), bakım, satış. Günlük gider = fiyatın %0,35'i (yakıt/şarj + bakım + sigorta); amortisman yalnız defter (çift sayım yok). Arıza/kaza simülasyonu: koşula bağlı olasılık, kısa servis dışı + onarım gideri (grafik şiddet yok). Dış kurye: 75 dk sabit rota, bedelin %30'u (min 15 TL) = masraflı alternatif.
- **Otomasyon**: kabul (online sorumlusu rolü), paketleme (paketleyici rolü), kurye ataması (araç veya dış hizmet izni); ilgili personel olmadan açılamaz. **Çevrimdışı**: yalnız otomasyon ilerler; elle adımlar süre dolunca (kabul 240 dk, hazır sipariş 180 dk) iptal olur.
- **Gecikme/yanlış/iade**: söz verilen süre aşımı %50 → %10 iade, %100 → %25 iade; yanlış ürün (Aşama 8 hata oranından, sipariş tohumlu deterministik) → tam iade, puan 1. Gönüllü iade yalnız sorunlu siparişte (puan sömürüsü engeli; iadenin bedeli ödenir). Hepsi gelir kovasında negatif/eksik gelir olarak düzeltilir.
- **Puan**: EMA puanı → talep çarpanı (puan 4 = 1.0, her puan ±%10). Teslim hızı memnuniyeti/tekrar siparişi etkiler, marjı değil.
- **Sunucu**: 12 komut (zod şeması). **Arayüz**: işletme ekranındaki depo/ekipman sayfasında "Online siparişler" paneli (sipariş listesi + eylemler, otomasyon, filo, istatistik).

## YAPILMADI / açık (dürüst)
1. **Gerçek zaman ölçeği**: global saat hâlâ V1 (1 oyun günü = 5 gerçek dk). 60 oyun dk teslim = ~12 sn; kabul penceresi 240 oyun dk ≈ 50 sn. Elle oynanış telefonda zor; otomasyon bu yüzden fiilen ana yol. TIME_V2 (30 dk/gün) benimsenmeden elle akış rahat olmaz — **karar gerekli**.
2. **Toplu (batch) teslimat yok**: bir kurye aynı anda tek sipariş taşır (kapasite = 1). "Batched orders kapasite kontrolü" uygulanmadı.
3. **Van/kamyon/depo (B2B lojistik) araç görselleri** kullanılmadı; yalnız kurye motorları. Kurye/araç görsel ikonu panelde küçük; kataloğu Aşama 19.
4. Hata (Aşama 8 günlük kaybı) ile online yanlış sipariş iadesi ayrı sayılır; ikisi aynı yanlışı iki kez cezalandırabilir (online açıkken günlük hata fırsatı düşürülmedi).
5. Yorum/yıldız ekranı yok (Aşama 10); puan şimdilik yalnız talep çarpanı. Sipariş geçmişi son 20 kayıt (eski kayıtlar yalnız sayaçta).
6. Yakıt fiyatı/yakıt stoğu yok; gider sabit oran. Kurye gelir/gider "görevlere" bağlı değil.
7. Rakipsiz NPC talep modeli: sipariş sayısı ciro/bilet'ten türetilir; mahalle/yoğunluk haritası yok.
8. Telefonda denenmedi.
