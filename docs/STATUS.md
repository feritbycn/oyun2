# Durum raporu

## Tamamlanan (Aşama 1) — kodlandı ve otomatik testle doğrulandı
- Modern dikey mobil arayüz, koyu/açık tema, alt menü (5 sekme), animasyonlu para efekti ve ses (WebAudio).
- Ana ekran: nakit, net servet, lig, seviye/XP, günlük gelir/gider, aylık tahmini kâr, bekleyen gelir, işletme/personel sayısı, yaklaşan maaş, ödenmemiş maaş, görevler, gelir-gider grafiği, kural tabanlı Patron Asistanı.
- 10 sektör (6 başlangıç + kafe, oto tamir, restoran, süpermarket); her birinin ciro/gider/personel/risk/büyüme/dalgalanma/mevsimsellik değerleri farklı. Sektöre göre ayrışan izometrik bina çizimleri; yıldız/seviyeyle değişir.
- İşletme satın alma (isim verme, aynı sektörde çoklu), seviye (1–100), yıldız (1–5, para + seviye + memnuniyet + personel şartı), satış, personel (basit "genel işçi"), aylık maaş, ödenmemiş maaş etkisi, depo kapasiteli pasif gelir, Para Topla / Tümünü Topla.
- Oyun zamanı (1 dk = 1 gün), çevrimdışı kazanç (8 saat sınırı, giderler dahil, geri alınan saatte kazanç yok), demo reklamla ikiye katlama (bir kez).
- Net servet, 15 lig, görev ve ödül sistemi.
- Testler: `mobile-app/tests/engine.test.ts` → 19 test geçiyor.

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
- Sıralama/Klan/Sosyal sekmeleri bilerek "yapılmadı" olarak işaretlidir; sahte veri yoktur.
