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
| 1 saat | 4 | 26.372 | 291 | 1 |
| 1 gün | 4 | 26.372 | 291 | 1 |
| 3 gün | 8 | 141.084 | 1.364 | 4 |
| 7 gün | 15 | 1.114.968 | 12.710 | 15 |
| 30 gün | 22 | 24.141.182 | 49.596 | 20 |
| 90 gün | 39 | 152.441.058 | 106.163 | 34 |
| 180 gün | 52 | 471.359.045 | 83.683 | 44 |

## 2. Günde 2×10 dk

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 7 | 69.855 | 1.000 | 3 |
| 1 gün | 7 | 69.855 | 1.000 | 3 |
| 3 gün | 14 | 637.741 | 4.400 | 13 |
| 7 gün | 19 | 6.217.369 | 17.195 | 18 |
| 30 gün | 31 | 79.659.603 | 72.657 | 27 |
| 90 gün | 52 | 471.359.045 | 83.683 | 44 |
| 180 gün | 72 | 1.387.163.811 | 10.423 | 60 |

## 3. Günde 3×10 dk (normal)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 8 | 132.197 | 1.357 | 4 |
| 1 gün | 8 | 132.197 | 1.357 | 4 |
| 3 gün | 13 | 1.571.339 | 5.999 | 13 |
| 7 gün | 15 | 8.238.056 | 5.353 | 15 |
| 30 gün | 22 | 66.278.614 | 5.141 | 20 |
| 90 gün | 31 | 375.668.482 | 67.104 | 27 |
| 180 gün | 36 | 991.732.084 | 103.887 | 31 |

## 4. Günde 2 saat (yoğun)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 11 | 165.363 | 2.118 | 6 |
| 1 gün | 11 | 165.363 | 2.118 | 6 |
| 3 gün | 19 | 3.070.631 | 15.298 | 18 |
| 7 gün | 24 | 15.111.252 | 8.527 | 22 |
| 30 gün | 43 | 157.229.801 | 3.559 | 37 |
| 90 gün | 69 | 925.258.796 | 174.843 | 58 |
| 180 gün | 102 | 2.727.338.730 | 335.309 | 84 |

## 5. Hepsini yatıran (3×10 dk)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 8 | 132.197 | 1.357 | 4 |
| 1 gün | 8 | 132.197 | 1.357 | 4 |
| 3 gün | 13 | 1.570.044 | 5.999 | 13 |
| 7 gün | 15 | 8.236.761 | 5.353 | 15 |
| 30 gün | 22 | 66.277.320 | 5.141 | 20 |
| 90 gün | 31 | 375.667.187 | 67.104 | 27 |
| 180 gün | 36 | 991.730.789 | 103.887 | 31 |

## 6. Temkinli %40 yatıran

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 8 | 99.246 | 1.428 | 3 |
| 1 gün | 8 | 99.246 | 1.428 | 3 |
| 3 gün | 15 | 1.541.995 | 6.712 | 15 |
| 7 gün | 15 | 6.120.073 | 4.765 | 15 |
| 30 gün | 22 | 52.607.261 | 5.573 | 20 |
| 90 gün | 32 | 335.132.530 | 64.232 | 28 |
| 180 gün | 36 | 930.066.265 | 96.722 | 31 |

## 7. Kredi suistimalcisi

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 8 | 142.835 | 1.605 | 5 |
| 1 gün | 8 | 142.835 | 1.605 | 5 |
| 3 gün | 13 | 1.479.168 | 6.073 | 13 |
| 7 gün | 14 | 7.117.874 | 4.758 | 14 |
| 30 gün | 21 | 54.670.130 | 4.998 | 19 |
| 90 gün | 31 | 352.492.443 | 67.605 | 27 |
| 180 gün | 35 | 968.832.508 | 104.510 | 31 |

## 8. Reklam suistimalcisi

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 8 | 138.482 | 1.408 | 4 |
| 1 gün | 8 | 138.482 | 1.408 | 4 |
| 3 gün | 14 | 1.995.275 | 8.964 | 14 |
| 7 gün | 16 | 9.539.908 | 5.280 | 15 |
| 30 gün | 22 | 73.838.355 | 5.061 | 20 |
| 90 gün | 31 | 411.195.426 | 67.340 | 27 |
| 180 gün | 36 | 1.060.898.159 | 105.118 | 31 |

## 9. AFK (8 saatte bir 1 dk)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 5 | 134.832 | 1.354 | 4 |
| 1 gün | 5 | 134.832 | 1.354 | 4 |
| 3 gün | 7 | 801.934 | 1.630 | 8 |
| 7 gün | 7 | 2.545.617 | 3.142 | 8 |
| 30 gün | 7 | 12.353.605 | 3.220 | 8 |
| 90 gün | 7 | 38.008.749 | 3.071 | 8 |
| 180 gün | 7 | 76.511.770 | 1.809 | 8 |

## 10. Günde 1 kez, sadece toplar

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 3 | 25.560 | 259 | 1 |
| 1 gün | 3 | 25.560 | 259 | 1 |
| 3 gün | 5 | 112.787 | 1.115 | 3 |
| 7 gün | 7 | 555.097 | 2.742 | 8 |
| 30 gün | 7 | 3.721.132 | 2.877 | 8 |
| 90 gün | 7 | 12.116.845 | 2.918 | 8 |
| 180 gün | 7 | 24.762.846 | 3.260 | 8 |

