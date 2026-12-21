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
| 1 saat | 4 | 44.796 | 291 | 1 |
| 1 gün | 4 | 44.796 | 291 | 1 |
| 3 gün | 10 | 360.707 | 2.328 | 8 |
| 7 gün | 14 | 1.851.784 | 11.219 | 14 |
| 30 gün | 23 | 50.664.819 | 52.582 | 21 |
| 90 gün | 41 | 334.317.872 | 112.440 | 35 |
| 180 gün | 56 | 1.067.573.159 | 92.073 | 47 |

## 2. Günde 2×10 dk

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 7 | 135.300 | 1.001 | 3 |
| 1 gün | 7 | 135.300 | 1.001 | 3 |
| 3 gün | 12 | 1.110.791 | 3.271 | 12 |
| 7 gün | 18 | 10.262.419 | 15.997 | 17 |
| 30 gün | 32 | 168.752.226 | 76.433 | 28 |
| 90 gün | 56 | 1.067.573.159 | 92.073 | 47 |
| 180 gün | 78 | 3.132.532.525 | 10.073 | 65 |

## 3. Günde 3×10 dk (normal)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 9 | 341.826 | 2.388 | 8 |
| 1 gün | 9 | 341.826 | 2.388 | 8 |
| 3 gün | 12 | 1.987.871 | 2.719 | 12 |
| 7 gün | 13 | 9.872.078 | 4.211 | 13 |
| 30 gün | 20 | 90.002.167 | 5.148 | 19 |
| 90 gün | 30 | 669.772.457 | 66.688 | 27 |
| 180 gün | 33 | 1.875.653.003 | 93.735 | 29 |

## 4. Günde 2 saat (yoğun)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 12 | 485.007 | 3.790 | 12 |
| 1 gün | 12 | 485.007 | 3.790 | 12 |
| 3 gün | 18 | 7.712.215 | 17.795 | 17 |
| 7 gün | 22 | 36.462.063 | 8.419 | 20 |
| 30 gün | 44 | 374.067.684 | 2.642 | 38 |
| 90 gün | 76 | 2.180.300.397 | 200.796 | 63 |
| 180 gün | 121 | 6.527.023.073 | 408.447 | 99 |

## 5. Hepsini yatıran (3×10 dk)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 9 | 341.826 | 2.388 | 8 |
| 1 gün | 9 | 341.826 | 2.388 | 8 |
| 3 gün | 12 | 1.987.871 | 2.719 | 12 |
| 7 gün | 13 | 9.872.078 | 4.211 | 13 |
| 30 gün | 20 | 90.002.167 | 5.148 | 19 |
| 90 gün | 30 | 669.772.457 | 66.688 | 27 |
| 180 gün | 33 | 1.875.653.003 | 93.735 | 29 |

## 6. Temkinli %40 yatıran

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 10 | 384.363 | 2.740 | 8 |
| 1 gün | 10 | 384.363 | 2.740 | 8 |
| 3 gün | 12 | 2.061.275 | 2.719 | 12 |
| 7 gün | 14 | 13.280.329 | 4.924 | 14 |
| 30 gün | 20 | 114.357.382 | 5.148 | 19 |
| 90 gün | 30 | 714.093.548 | 66.410 | 27 |
| 180 gün | 35 | 1.960.564.707 | 101.373 | 31 |

## 7. Kredi suistimalcisi

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 10 | 406.854 | 3.143 | 11 |
| 1 gün | 10 | 406.854 | 3.143 | 11 |
| 3 gün | 11 | 1.632.565 | 2.589 | 11 |
| 7 gün | 13 | 7.791.914 | 4.211 | 13 |
| 30 gün | 19 | 69.098.013 | 4.813 | 18 |
| 90 gün | 30 | 523.344.391 | 67.074 | 27 |
| 180 gün | 34 | 1.433.940.827 | 97.832 | 30 |

## 8. Reklam suistimalcisi

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 10 | 445.216 | 3.085 | 11 |
| 1 gün | 10 | 445.216 | 3.085 | 11 |
| 3 gün | 12 | 2.278.817 | 2.719 | 12 |
| 7 gün | 13 | 10.680.078 | 4.211 | 13 |
| 30 gün | 20 | 96.223.244 | 5.148 | 19 |
| 90 gün | 30 | 707.068.484 | 66.688 | 27 |
| 180 gün | 34 | 1.996.171.736 | 97.331 | 30 |

## 9. AFK (8 saatte bir 1 dk)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 6 | 334.750 | 2.225 | 7 |
| 1 gün | 6 | 334.750 | 2.225 | 7 |
| 3 gün | 7 | 1.548.725 | 1.630 | 8 |
| 7 gün | 7 | 4.706.769 | 3.142 | 8 |
| 30 gün | 7 | 22.950.094 | 3.220 | 8 |
| 90 gün | 7 | 70.661.114 | 3.071 | 8 |
| 180 gün | 7 | 142.199.644 | 1.809 | 8 |

## 10. Günde 1 kez, sadece toplar

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 3 | 43.809 | 259 | 1 |
| 1 gün | 3 | 43.809 | 259 | 1 |
| 3 gün | 6 | 336.235 | 2.043 | 7 |
| 7 gün | 7 | 1.202.831 | 2.742 | 8 |
| 30 gün | 7 | 6.991.117 | 2.877 | 8 |
| 90 gün | 7 | 22.300.575 | 2.918 | 8 |
| 180 gün | 7 | 45.456.363 | 3.260 | 8 |

