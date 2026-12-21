# 20 aşama · Aşama 10/20 — Müşteri memnuniyeti, yıldızlar, yorumlar, talep
Durum: **DEVAM EDİYOR** (motor, hesap, panel ve testler tamam; oyuncular arası doğrulanmış B2B yorum/moderasyon, şehir/sektör "en iyiler" listesi ve kalite görevleri yok).

## Yapılan (testli; mobil 279, sunucu 155)
- **Memnuniyet bileşenleri** (`engine/reviews.ts`): çalışan, servis, ürün/stok kalitesi, temizlik, ekipman, bekleme/teslim, fiyat adaleti. Ağırlıklar sektör grubuna göre (toplam 100; yemek = şartname örneği 25/20/15/15/10/10/5). Her bileşen gerçek durumdan hesaplanır: etkin kadro ve yetkinlik, hata oranı (Aşama 8) ve vardiya yorgunluğu, stok doluluğu ve parti kalite derecesi (Aşama 7), 'Temizlik' rolü, ekipman durumu/arıza, online teslim süresi/yanlış oranı (Aşama 9).
- **Simüle yorumlar**: her gün müşteri sayısı (ciro/bilet) × %30 olasılık, tohumlu (işletme, gün, sıra); sipariş başına en çok bir yorum (kimlik tekil, `seen`); günde en çok 6. Yıldız = memnuniyetten ortalama ± tohumlu gürültü; gerçek sipariş sonucu belirleyicidir (yanlış ürün → 1★, geç → ≤2★). Metin etiketlerden TR/EN şablonla üretilir ve yıldızla tutarlıdır ("sipariş hızlı geldi", "çalışan sayısı azdı", "eksik ürün vardı"…). Ekranda her yorumda "Oyun içi simüle müşteri yorumu" etiketi.
- **Bayesian puan**: ön değer 4.0 × 15 sanal yorum; ağırlıklar 30 gün yarı ömürle sönümlenir → kötü puan toparlanır, yeni işletme tek 5★ ile yükselmez (testli). Ham sayaçlar silinmez; 7/30 gün eğilim ve şikâyet trendi (9 olumsuz etiket) tutulur.
- **Talep çarpanı**: 1–1.9→0.40, 2–2.9→0.65, 3–3.9→0.85, 4–4.4→1.00, 4.5–4.9→1.15, 5.0→1.25 (bantlar merkezlerde yumuşak doğrusal geçişle). `grossPerDay` çarpanı olarak yalnız gelen talebi etkiler; **%25 net tavanı** testle doğrulandı (iyi yönetilen işletmede de ≤%25). Yorumsuz işletme 4.0 → ×1.00 (mevcut oyuncuların ekonomisi bozulmadı).
- **Rapor/ekran**: puan, çarpan, memnuniyet %, bileşen kaybı sıralı liste, 3 öneri ("Temizlik: 'Temizlik' rolünde personel al (−x puan)"), 7/30 gün eğilim, şikâyet özeti, son 6 yorum.
- **Kapalı kapılar**: yorum yazma/satın alma/silme komutu yok (sunucu beyaz listesi testle denetlendi); yönetici yorum silerek puan yükseltemez (silme arayüzü/komutu yok).
- **Sıralamaya giriş eşiği**: 20 yorum (`isPublic`).

## YAPILMADI / açık (dürüst)
1. **Oyuncular arası doğrulanmış B2B yorum** (ayrı etiket, moderasyon/report) yok; yalnız NPC yorumları.
2. **Şehir/sektör "en iyi işletmeler" listesi** yok (çok oyunculu sıralama Aşama 13/16'da; asgari örnek eşiği şimdilik yalnız `isPublic`).
3. **Kalite geliştirme görevleri** görev sistemine bağlanmadı; yalnız ekran önerileri.
4. **Fiyat adaleti** sabit (0.8): oyuncunun ürün fiyatı ayarı yok.
5. Eski `satisfaction()` (kadro tabanlı) gelir çarpanı **duruyor**; yeni puan çarpanı onun üzerine biner (ikisi birlikte etkili; %25 tavan koruyor). Birleştirme ekonomi yeniden kalibrasyonu ister.
6. Mağaza yorumlarında günlük yorum üst sınırı 6 ve bileşenler 3 günde bir yenilenir (performans); yorum sayısı gerçek müşteri sayısını tam yansıtmaz. Yorum geçmişi son 6 + 31 günlük sayaç (eski yorum metni saklanmaz; sayaçlar silinmez).
7. Yorum dili yalnız TR/EN şablonlu; diğer diller Aşama 6 i18n genişlemesi gerektirir.
8. Test süresi: ekonomi simülasyonu ~2–3× yavaşladı (devlet büyüklüğü ve klon maliyeti) → tam mobil test ~5 dk. Telefonda denenmedi.
