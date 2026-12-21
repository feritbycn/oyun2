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

## 1. Günde 10 dk (1 giriş)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 4 | 42.422 | 291 | 1 |
| 1 gün | 4 | 42.422 | 291 | 1 |
| 3 gün | 9 | 333.617 | 2.187 | 7 |
| 7 gün | 14 | 1.766.515 | 11.258 | 14 |
| 30 gün | 22 | 49.848.188 | 49.787 | 20 |
| 90 gün | 41 | 334.126.102 | 112.262 | 35 |
| 180 gün | 57 | 1.063.796.782 | 94.369 | 48 |

## 2. Günde 2×10 dk

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 7 | 127.379 | 1.001 | 3 |
| 1 gün | 7 | 127.379 | 1.001 | 3 |
| 3 gün | 12 | 1.044.227 | 3.318 | 12 |
| 7 gün | 18 | 9.902.750 | 16.047 | 17 |
| 30 gün | 31 | 169.806.290 | 73.244 | 27 |
| 90 gün | 57 | 1.063.796.782 | 94.369 | 48 |
| 180 gün | 81 | 3.200.304.956 | 9.732 | 67 |

## 3. Günde 3×10 dk (normal)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 9 | 335.273 | 2.449 | 8 |
| 1 gün | 9 | 335.273 | 2.449 | 8 |
| 3 gün | 12 | 1.897.719 | 2.719 | 12 |
| 7 gün | 13 | 9.578.286 | 4.211 | 13 |
| 30 gün | 20 | 88.984.070 | 5.148 | 19 |
| 90 gün | 30 | 662.995.603 | 66.688 | 27 |
| 180 gün | 33 | 1.860.521.792 | 93.735 | 29 |

## 4. Günde 2 saat (yoğun)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 12 | 484.703 | 4.134 | 12 |
| 1 gün | 12 | 484.703 | 4.134 | 12 |
| 3 gün | 18 | 8.100.392 | 18.626 | 17 |
| 7 gün | 22 | 37.634.762 | 8.878 | 20 |
| 30 gün | 44 | 385.493.444 | 2.949 | 38 |
| 90 gün | 76 | 2.204.139.261 | 202.566 | 63 |
| 180 gün | 121 | 6.570.535.627 | 412.452 | 99 |

## 5. Hepsini yatıran (3×10 dk)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 9 | 306.527 | 2.129 | 7 |
| 1 gün | 9 | 306.527 | 2.129 | 7 |
| 3 gün | 13 | 2.851.948 | 6.104 | 13 |
| 7 gün | 14 | 13.201.159 | 4.832 | 14 |
| 30 gün | 21 | 113.018.016 | 5.039 | 19 |
| 90 gün | 31 | 705.353.808 | 66.327 | 27 |
| 180 gün | 35 | 1.964.632.859 | 101.301 | 31 |

## 6. Temkinli %40 yatıran

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 10 | 365.818 | 2.700 | 8 |
| 1 gün | 10 | 365.818 | 2.700 | 8 |
| 3 gün | 12 | 1.957.407 | 2.719 | 12 |
| 7 gün | 14 | 12.954.808 | 4.924 | 14 |
| 30 gün | 20 | 113.333.122 | 5.148 | 19 |
| 90 gün | 30 | 707.062.912 | 66.410 | 27 |
| 180 gün | 35 | 1.944.879.608 | 101.373 | 31 |

## 7. Kredi suistimalcisi

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 10 | 384.583 | 3.143 | 11 |
| 1 gün | 10 | 384.583 | 3.143 | 11 |
| 3 gün | 11 | 1.524.566 | 2.589 | 11 |
| 7 gün | 13 | 6.495.847 | 4.304 | 13 |
| 30 gün | 20 | 68.360.326 | 5.233 | 19 |
| 90 gün | 30 | 506.040.617 | 66.759 | 27 |
| 180 gün | 33 | 1.379.319.854 | 93.826 | 29 |

## 8. Reklam suistimalcisi

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 10 | 360.141 | 2.489 | 8 |
| 1 gün | 10 | 360.141 | 2.489 | 8 |
| 3 gün | 12 | 2.101.558 | 2.719 | 12 |
| 7 gün | 14 | 13.767.051 | 4.924 | 14 |
| 30 gün | 20 | 119.901.245 | 5.148 | 19 |
| 90 gün | 31 | 745.358.141 | 66.410 | 27 |
| 180 gün | 35 | 2.073.378.620 | 101.373 | 31 |

## 9. AFK (8 saatte bir 1 dk)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 6 | 316.784 | 2.176 | 7 |
| 1 gün | 6 | 316.784 | 2.176 | 7 |
| 3 gün | 7 | 1.451.016 | 1.630 | 8 |
| 7 gün | 7 | 4.472.538 | 3.142 | 8 |
| 30 gün | 7 | 22.108.420 | 3.220 | 8 |
| 90 gün | 7 | 67.943.697 | 3.071 | 8 |
| 180 gün | 7 | 136.865.829 | 1.809 | 8 |

## 10. Günde 1 kez, sadece toplar

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 3 | 41.497 | 259 | 1 |
| 1 gün | 3 | 41.497 | 259 | 1 |
| 3 gün | 6 | 324.946 | 2.060 | 7 |
| 7 gün | 7 | 1.123.871 | 2.742 | 8 |
| 30 gün | 7 | 6.687.174 | 2.877 | 8 |
| 90 gün | 7 | 21.478.747 | 2.918 | 8 |
| 180 gün | 7 | 43.822.064 | 3.260 | 8 |

