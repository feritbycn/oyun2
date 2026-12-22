# Yeni 10 aşamalı plan — Aşama 1/10: Bağımsız garaj / otopark

Durum: **DEVAM EDİYOR** (motor, sunucu komutu, UI ve testler hazır; gerçek cihazda denenmedi).

## Yapılanlar
- Garaj kapasitesi artık ev satın almaya bağlı değil: başlangıç garajı 1 araç, ücretsiz.
- Seviyeler: 1 Başlangıç (1) · 2 Geniş garaj (4, 250.000 TL) · 3 Özel otopark (10, 1.000.000) · 4 Katlı otopark (25, 5.000.000) · 5 Koleksiyon merkezi (50, 25.000.000) · 6 Araç kompleksi (100, 100.000.000).
- 100 araçtan sonra sınırsız "ek kapasite paketi" (+25 araç, 35.000.000 TL, her pakette %5 zam). Üst sınır yoktur.
- Ev garajları korunur ve eklenir; ev seviyesi her 2 seviyede +1 araç kapasitesi verir.
- Garaj gideri (elektrik, güvenlik, bakım, otopark işletme) aylık tahsil edilir; doluluk ve seviyeyle artar. Yetmeyen bakiye borca yazılır. Borçluyken ve kredi fonu/teminat parası kullanılarak genişletme yapılamaz.
- Genişletme süreli (2–40 oyun günü); süre sunucu saatiyle dolar. Çift tıklama / aynı idempotency anahtarı çift tahsilat yapmaz.
- Garaj doluyken araç kartında "Garajı genişlet" butonu görünür; ev almaya veya araç satmaya zorlanmaz.
- 6 özgün, şeffaf PNG garaj görseli: `mobile-app/public/assets/garages/g1..g6.png` (programla çizilmiş, marka/telifli içerik yok).
- Eski kayıtlar (`est.gar` yok) bozulmadan çalışır.
- Klan komut listelerine `upgradeGarage` eklendi (klan garajı Aşama 7'de tamamlanacak).

## Testler
`mobile-app/tests/g01_garaj.test.ts` (8), `server/test/garage.test.ts` (2).

## Kalan
Satın alma modali ve toplu alım Aşama 2/4'te; klan garajı Aşama 7'de; gider yıllık dönüşümü Aşama 5'te.
