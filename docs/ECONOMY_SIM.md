# Ekonomi simülasyon raporu

Bu rapor `mobile-app/tests/econ_sim.test.ts` tarafından GERÇEK motor kodu çalıştırılarak otomatik üretilir (mock yok). Simülasyondaki oyuncu bir **kural-tabanlı bottur** (en iyi geri dönüşlü yatırımı seçer); gerçek oyuncu davranışını birebir temsil etmez. Zaman: 5 gerçek dakika = 1 oyun günü, çevrimdışı birikim sınırı 8 saat. "1 saat" ve "1 gün" kontrol noktaları aynı ilk gün sonunda ölçülür (simülasyon gün adımlıdır).

## Sektör geri dönüşleri (net kâra göre, seviye 1, tam kadro)

| Sektör | Açılış seviyesi | Geri dönüş (oyun günü) |
|---|---|---|
| Çay Ocağı | 1 | 24 |
| Sebze & Meyve Dükkânı | 3 | 43 |
| Küçük Bakkal | 1 | 42 |
| Telefon Aksesuar Dükkânı | 3 | 48 |
| Oto Yıkama | 5 | 52 |
| Küçük E-Ticaret | 6 | 54 |
| Kafe | 8 | 71 |
| Oto Tamir | 15 | 63 |
| Restoran | 12 | 79 |
| Süpermarket | 20 | 106 |
| Fast Food Zinciri Şubesi | 10 | 75 |
| Telefon Mağazası | 22 | 286 |
| Araç Galerisi | 25 | 286 |
| Araç Kiralama | 18 | 147 |
| Akaryakıt İstasyonu | 30 | 161 |
| Lüks Araç Galerisi | 40 | 363 |
| Otel | 50 | 200 |
| Alışveriş Merkezi | 60 | 390 |
| Otomobil Firması | 100 | 329 |

## 1. Günde 10 dk (1 giriş)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 4 | 42.460 | 293 | 1 |
| 1 gün | 4 | 42.460 | 293 | 1 |
| 3 gün | 9 | 341.535 | 2.272 | 8 |
| 7 gün | 15 | 1.649.267 | 4.905 | 15 |
| 30 gün | 27 | 15.499.545 | 7.044 | 24 |
| 90 gün | 43 | 68.905.267 | 8.811 | 37 |
| 180 gün | 59 | 176.765.889 | 12.050 | 50 |

## 2. Günde 2×10 dk

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 7 | 127.280 | 995 | 3 |
| 1 gün | 7 | 127.280 | 995 | 3 |
| 3 gün | 14 | 1.110.886 | 3.932 | 14 |
| 7 gün | 21 | 5.117.861 | 6.625 | 19 |
| 30 gün | 34 | 40.383.503 | 7.013 | 30 |
| 90 gün | 59 | 176.765.889 | 12.050 | 50 |
| 180 gün | 81 | 458.591.621 | 21.742 | 67 |

## 3. Günde 3×10 dk (normal)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 9 | 312.919 | 2.201 | 7 |
| 1 gün | 9 | 312.919 | 2.201 | 7 |
| 3 gün | 14 | 2.232.181 | 3.667 | 14 |
| 7 gün | 17 | 7.776.617 | 5.085 | 16 |
| 30 gün | 23 | 44.675.151 | 8.532 | 21 |
| 90 gün | 33 | 177.005.041 | 8.668 | 29 |
| 180 gün | 37 | 412.781.608 | 9.099 | 32 |

## 4. Günde 2 saat (yoğun)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 12 | 480.644 | 4.080 | 12 |
| 1 gün | 12 | 480.644 | 4.080 | 12 |
| 3 gün | 21 | 2.947.783 | 4.698 | 19 |
| 7 gün | 24 | 9.842.113 | 6.802 | 22 |
| 30 gün | 46 | 70.584.409 | 14.850 | 39 |
| 90 gün | 80 | 323.444.993 | 17.414 | 67 |
| 180 gün | 117 | 845.585.891 | 21.787 | 96 |

## 5. Hepsini yatıran (3×10 dk)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 9 | 312.919 | 2.201 | 7 |
| 1 gün | 9 | 312.919 | 2.201 | 7 |
| 3 gün | 14 | 2.232.181 | 3.667 | 14 |
| 7 gün | 17 | 7.776.617 | 5.085 | 16 |
| 30 gün | 23 | 44.675.151 | 8.532 | 21 |
| 90 gün | 33 | 177.005.041 | 8.668 | 29 |
| 180 gün | 37 | 412.781.608 | 9.099 | 32 |

## 6. Temkinli %40 yatıran

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 10 | 359.625 | 2.604 | 8 |
| 1 gün | 10 | 359.625 | 2.604 | 8 |
| 3 gün | 14 | 2.332.166 | 3.751 | 14 |
| 7 gün | 16 | 7.692.032 | 4.824 | 15 |
| 30 gün | 23 | 44.001.616 | 8.532 | 21 |
| 90 gün | 33 | 176.331.506 | 8.668 | 29 |
| 180 gün | 36 | 411.458.574 | 8.914 | 31 |

## 7. Kredi suistimalcisi

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 10 | 393.203 | 3.195 | 11 |
| 1 gün | 10 | 393.203 | 3.195 | 11 |
| 3 gün | 12 | 1.772.075 | 3.239 | 12 |
| 7 gün | 14 | 5.558.644 | 4.534 | 14 |
| 30 gün | 23 | 32.678.402 | 8.532 | 21 |
| 90 gün | 32 | 135.144.081 | 8.437 | 28 |
| 180 gün | 36 | 314.633.995 | 8.914 | 31 |

## 8. Reklam suistimalcisi

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 10 | 406.798 | 2.786 | 10 |
| 1 gün | 10 | 406.798 | 2.786 | 10 |
| 3 gün | 15 | 2.556.805 | 3.809 | 15 |
| 7 gün | 16 | 8.440.462 | 4.824 | 15 |
| 30 gün | 23 | 48.130.895 | 8.532 | 21 |
| 90 gün | 32 | 192.100.366 | 8.437 | 28 |
| 180 gün | 36 | 443.031.190 | 8.914 | 31 |

## 9. AFK (8 saatte bir 1 dk)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 6 | 314.512 | 2.148 | 7 |
| 1 gün | 6 | 314.512 | 2.148 | 7 |
| 3 gün | 7 | 1.604.905 | 1.950 | 8 |
| 7 gün | 7 | 5.054.236 | 3.516 | 8 |
| 30 gün | 7 | 25.075.490 | 3.597 | 8 |
| 90 gün | 7 | 77.739.522 | 3.491 | 8 |
| 180 gün | 7 | 157.185.129 | 2.161 | 8 |

## 10. Günde 1 kez, sadece toplar

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 3 | 41.533 | 261 | 1 |
| 1 gün | 3 | 41.533 | 261 | 1 |
| 3 gün | 6 | 331.006 | 2.128 | 7 |
| 7 gün | 7 | 1.203.705 | 3.117 | 8 |
| 30 gün | 7 | 7.677.525 | 3.297 | 8 |
| 90 gün | 7 | 24.838.366 | 3.341 | 8 |
| 180 gün | 7 | 50.572.071 | 3.635 | 8 |

