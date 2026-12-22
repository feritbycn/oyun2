# Ekonomi simülasyonu — 20 aşama HEAD ölçümü (A20.3)

Kaynak: `mobile-app/tests/econ_sim.ts` (GERÇEK motor, kural tabanlı bot, deterministik; her tam test koşusunda `docs/ECONOMY_SIM.md` yeniden üretilir). Bot **tek oyuncudur**; yüzlerce kohortluk (yeni/aktif/whale/klan) örneklem **yapılmadı**. Medyan/p95 hesaplanamaz (tek koşu); aşağıda tek bot sonuçları vardır.

## Ölçüm (HEAD, V1 saat: 300 sn = 1 oyun günü; "gün" = GERÇEK gün)
| Profil | 1 gün | 3 gün | 7 gün | 30 gün | 90 gün |
|---|---|---|---|---|---|
| Normal (3×10 dk) | 129.939 | 1,53 M | **8,06 M** | **64,9 M** | 367,7 M |
| AFK (8 saatte 1 dk) | 132.562 | 785 K | 2,49 M | 12,1 M | 37,2 M |
Önceki bulgu (eski kaynak): normal bot 7 günde 7,8 M, 30 günde 44,7 M. **HEAD'de bu değerler azalmadı, arttı**; hedef ("anlamlı azaltma") karşılanmadı.

## Neden
Bir gerçek gün = 288 oyun günü (V1). Günlük net gelir ~5 bin TL × 288 ≈ 1,4 M/gerçek gün. Simülasyon botu da işletmeleri hâlâ eski satın alma yolundan alır (kira sözleşmesi ve kredi kapıları bota bağlı değil: eski işletme→kira dönüşümü yazılmadı).

## Zaman profili karşılaştırması (yalnız ölçüm; HEAD'de DEĞİŞTİRİLMEDİ)
`CONFIG.dayRealSec` 300 → 1800 (V2: 30 gerçek dk = 1 oyun günü) ile aynı bot:
| Profil | 1 gün | 3 gün | 7 gün | 30 gün | 90 gün |
|---|---|---|---|---|---|
| Normal, V2 | 22.542 | 42.579 | **219.850** | **8,81 M** | 54,3 M |
| AFK, V2 | 22.829 | 41.720 | 242.108 | 1,95 M | 6,42 M |
V2, 7 günde ≈37×, 30 günde ≈7× azaltma sağlar ve ilk gün "ilk işletme" deneyimini korur (1 işletme, 22 bin). 90 günde 54 M hâlâ yüksektir; ek ayar (maaş/kira/lüks sinkleri) gerekir.

## Karar gerekli (kullanıcı)
Küresel saati V2'ye almak kayıtlı oyunları, görev/süre dengelerini ve çevrimdışı birikimi etkiler; bu yüzden **onay olmadan uygulanmadı**.

## Sınırlar
- 7/30/90 yalnız bot; kohort (whale/klan/ads/1000 işçi) yok. 1000/5000 işçi yükü motorda ölçüldü (`stage20_20.test.ts`: 30 gün <10 ms, durum ≈7 KB — kohort temsili); sunucu: 50 paralel komut + 100 okuma 0,5 s (PGlite tek süreç; gerçek PostgreSQL ve indeks planı ölçülmedi).
- %25 marj ihlali: bütün sektörlerde 0 (margin25 testleri). Cihaz FPS/emülatör testi yapılmadı.
