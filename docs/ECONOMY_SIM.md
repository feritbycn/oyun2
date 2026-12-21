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

## 1. Günde 10 dk (1 giriş)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 4 | 42.422 | 291 | 1 |
| 1 gün | 4 | 42.422 | 291 | 1 |
| 3 gün | 9 | 333.617 | 2.187 | 7 |
| 7 gün | 14 | 1.628.934 | 4.679 | 14 |
| 30 gün | 27 | 16.297.068 | 7.471 | 24 |
| 90 gün | 43 | 72.952.938 | 9.314 | 37 |
| 180 gün | 59 | 188.214.271 | 12.795 | 50 |

## 2. Günde 2×10 dk

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 7 | 127.379 | 1.001 | 3 |
| 1 gün | 7 | 127.379 | 1.001 | 3 |
| 3 gün | 13 | 1.114.965 | 3.725 | 13 |
| 7 gün | 21 | 5.259.649 | 6.959 | 19 |
| 30 gün | 34 | 42.729.381 | 7.489 | 30 |
| 90 gün | 59 | 188.214.271 | 12.795 | 50 |
| 180 gün | 81 | 483.282.367 | 22.822 | 67 |

## 3. Günde 3×10 dk (normal)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 9 | 335.273 | 2.449 | 8 |
| 1 gün | 9 | 335.273 | 2.449 | 8 |
| 3 gün | 15 | 2.314.784 | 3.941 | 15 |
| 7 gün | 16 | 8.025.114 | 5.178 | 15 |
| 30 gün | 22 | 46.379.263 | 8.357 | 20 |
| 90 gün | 32 | 185.867.659 | 8.993 | 28 |
| 180 gün | 36 | 430.597.432 | 9.524 | 31 |

## 4. Günde 2 saat (yoğun)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 12 | 484.703 | 4.134 | 12 |
| 1 gün | 12 | 484.703 | 4.134 | 12 |
| 3 gün | 21 | 3.058.163 | 4.873 | 19 |
| 7 gün | 24 | 10.455.042 | 7.230 | 22 |
| 30 gün | 46 | 74.317.162 | 15.616 | 39 |
| 90 gün | 80 | 341.297.806 | 18.378 | 67 |
| 180 gün | 116 | 889.235.258 | 22.866 | 95 |

## 5. Hepsini yatıran (3×10 dk)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 9 | 306.527 | 2.129 | 7 |
| 1 gün | 9 | 306.527 | 2.129 | 7 |
| 3 gün | 15 | 2.281.493 | 3.941 | 15 |
| 7 gün | 16 | 7.991.823 | 5.178 | 15 |
| 30 gün | 22 | 46.345.972 | 8.357 | 20 |
| 90 gün | 32 | 185.834.368 | 8.993 | 28 |
| 180 gün | 36 | 430.564.141 | 9.524 | 31 |

## 6. Temkinli %40 yatıran

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 10 | 365.818 | 2.700 | 8 |
| 1 gün | 10 | 365.818 | 2.700 | 8 |
| 3 gün | 14 | 2.392.763 | 3.840 | 14 |
| 7 gün | 16 | 8.057.001 | 5.178 | 15 |
| 30 gün | 23 | 46.579.471 | 9.014 | 21 |
| 90 gün | 33 | 187.294.621 | 9.257 | 29 |
| 180 gün | 37 | 438.381.901 | 9.709 | 32 |

## 7. Kredi suistimalcisi

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 10 | 387.863 | 3.182 | 11 |
| 1 gün | 10 | 387.863 | 3.182 | 11 |
| 3 gün | 12 | 1.805.588 | 3.375 | 12 |
| 7 gün | 16 | 5.898.668 | 5.071 | 15 |
| 30 gün | 22 | 35.563.395 | 8.314 | 20 |
| 90 gün | 32 | 143.463.036 | 8.956 | 28 |
| 180 gün | 36 | 333.645.579 | 9.524 | 31 |

## 8. Reklam suistimalcisi

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 10 | 360.141 | 2.489 | 8 |
| 1 gün | 10 | 360.141 | 2.489 | 8 |
| 3 gün | 14 | 2.537.034 | 3.840 | 14 |
| 7 gün | 16 | 8.640.253 | 5.178 | 15 |
| 30 gün | 23 | 50.298.546 | 9.014 | 21 |
| 90 gün | 33 | 203.510.136 | 9.257 | 29 |
| 180 gün | 37 | 474.417.660 | 9.709 | 32 |

## 9. AFK (8 saatte bir 1 dk)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 6 | 316.784 | 2.176 | 7 |
| 1 gün | 6 | 316.784 | 2.176 | 7 |
| 3 gün | 7 | 1.638.104 | 2.023 | 8 |
| 7 gün | 7 | 5.249.855 | 3.708 | 8 |
| 30 gün | 7 | 26.312.233 | 3.794 | 8 |
| 90 gün | 7 | 81.063.235 | 3.630 | 8 |
| 180 gün | 7 | 163.372.619 | 2.238 | 8 |

## 10. Günde 1 kez, sadece toplar

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 3 | 41.497 | 259 | 1 |
| 1 gün | 3 | 41.497 | 259 | 1 |
| 3 gün | 6 | 324.946 | 2.060 | 7 |
| 7 gün | 7 | 1.221.054 | 3.244 | 8 |
| 30 gün | 7 | 7.879.704 | 3.386 | 8 |
| 90 gün | 7 | 25.726.534 | 3.531 | 8 |
| 180 gün | 7 | 52.856.613 | 3.841 | 8 |

