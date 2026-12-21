# Ekonomi simülasyon raporu

Bu rapor `mobile-app/tests/econ_sim.test.ts` tarafından GERÇEK motor kodu çalıştırılarak otomatik üretilir (mock yok). Simülasyondaki oyuncu bir **kural-tabanlı bottur** (en iyi geri dönüşlü yatırımı seçer); gerçek oyuncu davranışını birebir temsil etmez. Zaman: 5 gerçek dakika = 1 oyun günü, çevrimdışı birikim sınırı 8 saat. "1 saat" ve "1 gün" kontrol noktaları aynı ilk gün sonunda ölçülür (simülasyon gün adımlıdır).

## Sektör geri dönüşleri (net kâra göre, seviye 1, tam kadro)

| Sektör | Açılış seviyesi | Geri dönüş (oyun günü) |
|---|---|---|
| Çay Ocağı | 1 | 25 |
| Sebze & Meyve Dükkânı | 3 | 41 |
| Küçük Bakkal | 1 | 43 |
| Telefon Aksesuar Dükkânı | 3 | 48 |
| Oto Yıkama | 5 | 52 |
| Küçük E-Ticaret | 6 | 56 |
| Kafe | 8 | 70 |
| Oto Tamir | 15 | 63 |
| Restoran | 12 | 79 |
| Süpermarket | 20 | 105 |
| Fast Food Zinciri Şubesi | 10 | 75 |
| Telefon Mağazası | 22 | 285 |
| Araç Galerisi | 25 | 287 |
| Araç Kiralama | 18 | 148 |
| Akaryakıt İstasyonu | 30 | 161 |
| Lüks Araç Galerisi | 40 | 364 |
| Otel | 50 | 88 |
| Alışveriş Merkezi | 60 | 389 |
| Otomobil Firması | 100 | 329 |
| Fırın & Pastane | 5 | 34 |
| Kasap | 7 | 30 |
| Çiçekçi | 4 | 58 |
| Giyim Mağazası | 11 | 88 |
| Ayakkabı Mağazası | 10 | 75 |
| Mobilya Mağazası | 21 | 122 |
| Elektronik Mağazası | 24 | 95 |
| Eczane (oyun içi ruhsat) | 16 | 85 |
| Kuyumcu | 32 | 103 |
| Berber & Kuaför | 4 | 41 |
| Spor Salonu | 15 | 48 |
| Sinema | 35 | 106 |
| Oto Ekspertiz | 12 | 72 |
| Lastikçi | 13 | 21 |
| Yedek Parça | 19 | 110 |
| Elektrikli Araç Şarj İstasyonu | 38 | 321 |
| Diş Kliniği (kurgusal) | 17 | 101 |
| Veteriner (kurgusal) | 16 | 54 |
| Özel Klinik (kurgusal) | 36 | 232 |
| Optik Mağazası | 13 | 74 |
| Tarım Arazisi | 9 | 64 |
| Sera | 18 | 52 |
| Hayvancılık Çiftliği | 24 | 72 |
| Un Fabrikası | 42 | 114 |
| Gıda Fabrikası | 52 | 284 |
| Tekstil Fabrikası | 48 | 292 |
| Demir-Çelik Tesisi | 80 | 504 |
| Batarya Fabrikası | 85 | 607 |
| İnşaat Şirketi | 41 | 301 |
| Emlak Ofisi | 22 | 99 |
| Lojistik & Kargo | 43 | 280 |
| Turizm Acentesi | 26 | 139 |
| Reklam Ajansı | 28 | 171 |
| Yazılım Şirketi | 39 | 330 |
| Eğitim Merkezi | 29 | 128 |
| Güneş Enerjisi Santrali | 58 | 137 |
| Çiğ Köfte & Dürüm | 3 | 46 |
| Balıkçı | 6 | 62 |
| Dondurmacı | 5 | 56 |
| Lokanta | 9 | 79 |
| Butik | 12 | 90 |
| Beyaz Eşya Mağazası | 22 | 134 |
| Pansiyon | 20 | 59 |
| Mobilya Fabrikası | 46 | 272 |
| Otomotiv Parça Fabrikası | 62 | 432 |
| Ambalaj Fabrikası | 44 | 152 |
| Elektronik Üretim Tesisi | 70 | 592 |
| Depo İşletmesi | 36 | 126 |
| Kargo Şirketi | 45 | 271 |
| Ofis & B2B Hizmetleri | 30 | 122 |
| Holding | 90 | 349 |

## 1. Günde 10 dk (1 giriş)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 4 | 26.056 | 291 | 1 |
| 1 gün | 4 | 26.056 | 291 | 1 |
| 3 gün | 8 | 136.397 | 1.305 | 4 |
| 7 gün | 14 | 1.042.350 | 10.976 | 14 |
| 30 gün | 21 | 20.535.054 | 43.190 | 19 |
| 90 gün | 37 | 138.579.182 | 97.008 | 32 |
| 180 gün | 51 | 445.100.994 | 82.829 | 43 |

## 2. Günde 2×10 dk

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 7 | 68.508 | 1.000 | 3 |
| 1 gün | 7 | 68.508 | 1.000 | 3 |
| 3 gün | 13 | 612.091 | 4.436 | 13 |
| 7 gün | 16 | 4.989.925 | 11.430 | 15 |
| 30 gün | 30 | 72.048.790 | 72.754 | 27 |
| 90 gün | 51 | 445.100.994 | 82.829 | 43 |
| 180 gün | 70 | 1.321.043.638 | 10.412 | 59 |

## 3. Günde 3×10 dk (normal)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 8 | 129.939 | 1.357 | 4 |
| 1 gün | 8 | 129.939 | 1.357 | 4 |
| 3 gün | 13 | 1.529.343 | 5.999 | 13 |
| 7 gün | 15 | 8.057.844 | 5.353 | 15 |
| 30 gün | 22 | 64.863.499 | 5.141 | 20 |
| 90 gün | 31 | 367.666.566 | 67.104 | 27 |
| 180 gün | 36 | 970.502.963 | 103.887 | 31 |

## 4. Günde 2 saat (yoğun)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 11 | 156.821 | 2.615 | 7 |
| 1 gün | 11 | 156.821 | 2.615 | 7 |
| 3 gün | 20 | 3.029.209 | 18.849 | 19 |
| 7 gün | 22 | 14.555.347 | 7.523 | 20 |
| 30 gün | 42 | 154.030.523 | 3.964 | 36 |
| 90 gün | 69 | 911.099.539 | 176.004 | 58 |
| 180 gün | 102 | 2.675.088.267 | 336.423 | 84 |

## 5. Hepsini yatıran (3×10 dk)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 8 | 129.939 | 1.357 | 4 |
| 1 gün | 8 | 129.939 | 1.357 | 4 |
| 3 gün | 13 | 1.534.277 | 5.999 | 13 |
| 7 gün | 15 | 8.062.779 | 5.353 | 15 |
| 30 gün | 22 | 64.868.434 | 5.141 | 20 |
| 90 gün | 31 | 367.671.501 | 67.104 | 27 |
| 180 gün | 36 | 970.507.898 | 103.887 | 31 |

## 6. Temkinli %40 yatıran

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 8 | 95.454 | 1.378 | 3 |
| 1 gün | 8 | 95.454 | 1.378 | 3 |
| 3 gün | 15 | 1.519.572 | 6.724 | 15 |
| 7 gün | 15 | 6.006.884 | 4.777 | 15 |
| 30 gün | 22 | 51.563.384 | 5.603 | 20 |
| 90 gün | 32 | 328.222.544 | 64.268 | 28 |
| 180 gün | 36 | 910.737.724 | 96.763 | 31 |

## 7. Kredi suistimalcisi

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 8 | 140.122 | 1.605 | 5 |
| 1 gün | 8 | 140.122 | 1.605 | 5 |
| 3 gün | 13 | 1.541.040 | 5.999 | 13 |
| 7 gün | 15 | 8.030.535 | 5.353 | 15 |
| 30 gün | 22 | 64.619.502 | 5.141 | 20 |
| 90 gün | 31 | 366.221.924 | 67.104 | 27 |
| 180 gün | 36 | 979.076.905 | 104.805 | 31 |

## 8. Reklam suistimalcisi

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 8 | 134.066 | 1.357 | 4 |
| 1 gün | 8 | 134.066 | 1.357 | 4 |
| 3 gün | 13 | 1.582.309 | 5.999 | 13 |
| 7 gün | 15 | 8.319.348 | 5.353 | 15 |
| 30 gün | 22 | 66.875.992 | 5.141 | 20 |
| 90 gün | 31 | 378.701.781 | 67.104 | 27 |
| 180 gün | 36 | 999.408.468 | 103.887 | 31 |

## 9. AFK (8 saatte bir 1 dk)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 5 | 132.562 | 1.354 | 4 |
| 1 gün | 5 | 132.562 | 1.354 | 4 |
| 3 gün | 7 | 785.379 | 1.630 | 8 |
| 7 gün | 7 | 2.494.770 | 3.142 | 8 |
| 30 gün | 7 | 12.100.737 | 3.220 | 8 |
| 90 gün | 7 | 37.238.175 | 3.071 | 8 |
| 180 gün | 7 | 74.962.425 | 1.809 | 8 |

## 10. Günde 1 kez, sadece toplar

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 3 | 25.253 | 259 | 1 |
| 1 gün | 3 | 25.253 | 259 | 1 |
| 3 gün | 5 | 110.970 | 1.115 | 3 |
| 7 gün | 7 | 542.930 | 2.742 | 8 |
| 30 gün | 7 | 3.644.836 | 2.877 | 8 |
| 90 gün | 7 | 11.869.366 | 2.918 | 8 |
| 180 gün | 7 | 24.262.255 | 3.260 | 8 |

