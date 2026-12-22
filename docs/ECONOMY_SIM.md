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
| 1 saat | 3 | 15.423 | 341 | 1 |
| 1 gün | 3 | 15.423 | 341 | 1 |
| 3 gün | 5 | 22.855 | 343 | 1 |
| 7 gün | 6 | 41.667 | 669 | 2 |
| 30 gün | 15 | 414.558 | 2.651 | 15 |
| 90 gün | 21 | 7.276.646 | 23.303 | 19 |
| 180 gün | 27 | 23.941.391 | 25.658 | 24 |

## 2. Günde 2×10 dk

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 5 | 17.277 | 361 | 1 |
| 1 gün | 5 | 17.277 | 361 | 1 |
| 3 gün | 6 | 31.070 | 649 | 2 |
| 7 gün | 10 | 107.080 | 2.189 | 6 |
| 30 gün | 20 | 2.734.029 | 12.034 | 19 |
| 90 gün | 27 | 23.941.391 | 25.658 | 24 |
| 180 gün | 36 | 81.998.554 | 29.832 | 31 |

## 3. Günde 3×10 dk (normal)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 5 | 22.542 | 323 | 1 |
| 1 gün | 5 | 22.542 | 323 | 1 |
| 3 gün | 8 | 42.579 | 819 | 2 |
| 7 gün | 12 | 219.785 | 2.826 | 10 |
| 30 gün | 22 | 8.778.057 | 35.574 | 20 |
| 90 gün | 33 | 54.234.982 | 52.073 | 29 |
| 180 gün | 45 | 170.046.301 | 19.752 | 39 |

## 4. Günde 2 saat (yoğun)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 5 | 22.484 | 384 | 1 |
| 1 gün | 5 | 22.484 | 384 | 1 |
| 3 gün | 8 | 40.677 | 900 | 2 |
| 7 gün | 13 | 222.265 | 3.122 | 11 |
| 30 gün | 21 | 7.280.093 | 30.880 | 19 |
| 90 gün | 33 | 47.751.284 | 51.214 | 29 |
| 180 gün | 45 | 161.900.832 | 20.403 | 39 |

## 5. Hepsini yatıran (3×10 dk)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 5 | 22.542 | 323 | 1 |
| 1 gün | 5 | 22.542 | 323 | 1 |
| 3 gün | 8 | 44.352 | 1.060 | 3 |
| 7 gün | 13 | 260.764 | 3.079 | 12 |
| 30 gün | 22 | 8.638.766 | 35.444 | 20 |
| 90 gün | 33 | 55.263.317 | 53.356 | 29 |
| 180 gün | 45 | 173.037.494 | 19.854 | 39 |

## 6. Temkinli %40 yatıran

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 5 | 21.427 | 287 | 1 |
| 1 gün | 5 | 21.427 | 287 | 1 |
| 3 gün | 7 | 37.291 | 540 | 1 |
| 7 gün | 11 | 127.133 | 2.208 | 5 |
| 30 gün | 21 | 6.229.239 | 21.753 | 19 |
| 90 gün | 33 | 44.077.552 | 48.709 | 29 |
| 180 gün | 45 | 153.117.459 | 19.906 | 39 |

## 7. Kredi suistimalcisi

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 6 | 26.748 | 541 | 2 |
| 1 gün | 6 | 26.748 | 541 | 2 |
| 3 gün | 9 | 51.347 | 1.309 | 4 |
| 7 gün | 14 | 309.776 | 3.538 | 14 |
| 30 gün | 21 | 8.769.588 | 33.538 | 19 |
| 90 gün | 33 | 53.103.202 | 52.562 | 29 |
| 180 gün | 45 | 168.906.214 | 19.843 | 39 |

## 8. Reklam suistimalcisi

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 5 | 22.813 | 323 | 1 |
| 1 gün | 5 | 22.813 | 323 | 1 |
| 3 gün | 8 | 45.748 | 1.060 | 3 |
| 7 gün | 13 | 273.376 | 2.984 | 12 |
| 30 gün | 21 | 9.485.432 | 35.345 | 19 |
| 90 gün | 33 | 56.427.409 | 56.206 | 29 |
| 180 gün | 45 | 181.902.892 | 19.885 | 39 |

## 9. AFK (8 saatte bir 1 dk)

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 4 | 22.829 | 346 | 1 |
| 1 gün | 4 | 22.829 | 346 | 1 |
| 3 gün | 5 | 41.720 | 980 | 3 |
| 7 gün | 7 | 241.993 | 2.504 | 8 |
| 30 gün | 7 | 1.945.071 | 2.018 | 8 |
| 90 gün | 7 | 6.413.867 | 2.708 | 8 |
| 180 gün | 7 | 13.203.509 | 2.335 | 8 |

## 10. Günde 1 kez, sadece toplar

| Nokta | Seviye | Net servet (TL) | Günlük net gelir (TL) | İşletme |
|---|---|---|---|---|
| 1 saat | 3 | 15.423 | 341 | 1 |
| 1 gün | 3 | 15.423 | 341 | 1 |
| 3 gün | 4 | 22.648 | 343 | 1 |
| 7 gün | 5 | 41.459 | 669 | 2 |
| 30 gün | 7 | 367.010 | 1.978 | 8 |
| 90 gün | 7 | 1.846.838 | 2.011 | 8 |
| 180 gün | 7 | 4.082.341 | 2.112 | 8 |

