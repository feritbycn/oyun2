# Uygulama ilerlemesi — 20 aşamalı şartname (`docs/SARTNAME_20_ASAMA.txt`)
Dal: `feature/20-asama-gelistirme`. Durumlar: TAMAMLANDI / DEVAM EDİYOR / BLOKE / BEKLİYOR. Gerçekten tamamlanan sayı yalnız kabul ölçütleri sağlananlardır. Hiçbir aşama telefonda denenmedi.

| # | Aşama | Durum |
|---|---|---|
| 1 | Denetim, migrasyon planı, baseline | TAMAMLANDI (belge + ölçüm; 7/30/90 yenilemesi Aşama 20'de) |
| 2 | Sunucu otoritesi, çift taraflı ledger, zaman profili | DEVAM EDİYOR (para/takvim/ledger/lease altyapısı testli; akışlar henüz taşınmadı — `ASAMA20_02.md`) |
| 3 | Kiralık mekânlar, enflasyon, taşınma | DEVAM EDİYOR (kira motoru + sözleşme/tahsilat/zam/askı/kapatma testli; eski işletme dönüşümü, satın almanın kapatılması, taşınma komutu yok — `ASAMA20_03.md`) |
| 4 | %25 kesin marj, gelir/gider ekranı | DEVAM EDİYOR (marj sınırı motorda ve testli; detay ekranı, admin sürümlü ayar, ticaret/klan kapsamı eksik — `ASAMA20_04.md`) |
| 5 | Banka, kredi, kefil, teminat | DEVAM EDİYOR (uygunluk kuralları, proje fonu, kefil akışı testli; araç/ekipman teminatı, çoklu kefil, kefil değiştirme yok — `ASAMA20_05.md`) |
| 6 | Menü, onboarding, ülke/şehir, dil | DEVAM EDİYOR (5 sekme + Profil, Kanada, i18n raporu testli; metinlerin çoğu hâlâ sabit TR, ilerlemeli onboarding yok — `ASAMA20_06.md`) |
| 7 | Sektörler, stok, hammadde, ekipman | DEVAM EDİYOR (70 sektör, tedarikçi/kalite/otomatik sipariş/ekipman testli; perakendede stoksuz satış yasağı yok — `ASAMA20_07.md`) |
| 8 | Personel, ölçek, vardiya, hata, maaş | DEVAM EDİYOR (kohort, istasyon darboğazı, vardiya, deterministik hata testli; sigorta/sipariş bağlantısı yok — `ASAMA20_08.md`) |
| 9 | Online sipariş, kurye, teslimat | DEVAM EDİYOR (sipariş akışı, stok rezerve, ETA, filo, otomasyon testli; batch/B2B araç/V2 saat yok — `ASAMA20_09.md`) |
| 10 | Memnuniyet, yorum, talep | DEVAM EDİYOR (bileşenler, simüle yorum, Bayesian puan, talep çarpanı testli; oyuncular arası yorum/en iyiler listesi yok — `ASAMA20_10.md`) |
| 11 | Bayilik, marka, holding | DEVAM EDİYOR (kurgusal bayilik, royalty/indirim, kendi marka şartları, devir, muhafazakâr değerleme testli; oyuncular arası katalog/SLA, zincir tedariği, holding konsolidasyonu yok — `ASAMA20_11.md`) |
| 12 | Fabrika, hat, lojistik | DEVAM EDİYOR (hatlar, işgücü darboğazı, fire/lot/geri çağırma, kendi filo, rapor testli; oyuncular arası toptan pazar/escrow, tesis kira bağı, üretim planlayıcı yok — `ASAMA20_12.md`) |
| 13 | Profil, servet, gizlilik, yatırım | DEVAM EDİYOR (profil API/ACL, gizlilik, muhafazakâr servet, ticari mülk yasağı, prestij testli; sıralama eski servete bağlı, vitrin/galeri/rozet yok — `ASAMA20_13.md`) |
| 14 | Evler, araç koleksiyonu | DEVAM EDİYOR (10 ev + 40 araç sprite bağlı, konum/havuz katsayıları, yükseltme, giderler, değer kaybı/satış, kredi kapısı testli; seviye başına görsel ve profil vitrin yok — `ASAMA20_14.md`) |
| 15 | Klan ortak ekonomisi | DEVAM EDİYOR (ayrı klan kasası/sistem hesabı, kişisel ödeme kapalı, iki yetkili onaylı harcama/kira/mülk, rapor, prestij testli; klan kapatma/uyku, altın/reklam bağışı, admin ayarı, cihaz testi yok — `ASAMA20_15.md`) |
| 16 | Klan savaşı, bölgeler, haftalık sıralama | DEVAM EDİYOR (ödül tablosu şartnameye çekildi, marka/sektör/şehir/prestij tabloları, katkı dökümü testli; bölge avantajı/banner, klan arşivi, kozmetik efekt, saat dilimi simülasyonu yok — `ASAMA20_16.md`) |
| 17 | Sponsorluk, ödüllü reklam, Play altın | DEVAM EDİYOR (kira indirimli reklam, Play Billing sunucu doğrulama/iade/katalog testli; gerçek SDK/Play bağlantısı BLOKE, diğer indirim türleri ve sponsor marka/logo yok — `ASAMA20_17.md`) |
| 18 | Sohbet, arkadaşlık, bildirimler | DEVAM EDİYOR (sunucu bildirim merkezi: kategori/dedup/okundu/sayfalama, olay kancaları ve tarama işi testli; gerçek push BLOKE, derin bağlantı yönlendirmesi ve birçok kategori yok — `ASAMA20_18.md`) |
| 19 | Admin, görsel katalog, tutma, izleme | DEVAM EDİYOR (ayar gerekçesi+denetim, 79 görsel manifest doğrulaması, "Bugün ne yapayım", ekonomi sağlık metrikleri testli; dört göz onayı, cilalama, tutma genişlemesi, canlı alarm yok — `ASAMA20_19.md`) |
| 20 | Simülasyon, E2E, GitHub teslim | DEVAM EDİYOR (HEAD ekonomi ölçümü + V2 karşılaştırması, ölçek/eşzamanlılık testleri, belgeler, güvenlik taraması; ekonomi hedefi KARŞILANMADI, E2E yolculuklar A–F, kohort simülasyonu, cihaz testi yok — `ECONOMY_SIM_20.md`, `TEST_RAPORU_20.md`) |

Genel ilerleme: gerçekten tamamlanan 1/20 (%5).
