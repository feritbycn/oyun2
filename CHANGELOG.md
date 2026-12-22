# Değişiklik günlüğü — feature/20-asama-gelistirme (20 aşamalı şartname; hiçbir aşama TAMAMLANDI değil, bkz. docs/IMPLEMENTATION_PROGRESS.md)
- A1 denetim/baseline · A2 sunucu otoritesi + çift taraflı ledger + zaman profili · A3 kiralık mekân (sözleşme, zam, askı) · A4 %25 kesin net marj tavanı
- A5 banka/kredi/kefil/teminat · A6 menü/onboarding/ülke/dil · A7 70 sektör, stok, ekipman · A8 personel/vardiya/darboğaz · A9 online sipariş/kurye
- A10 memnuniyet/yorum/talep · A11 kurgusal bayilik/marka · A12 fabrika/hat/lojistik · A13 profil/servet/gizlilik · A14 10 ev + 40 araç
- A15 klan ortak ekonomisi (ayrı kasa, iki onay, kişisel ödeme kapalı) · A16 ödül tablosu, marka/sektör/şehir tabloları · A17 kira indirimli reklam, Play Billing sunucusu
- A18 bildirim merkezi · A19 ayar gerekçesi/denetim, 79 görsel doğrulaması, Bugün ne yapayım, ekonomi sağlık metrikleri · A20 yük/eşzamanlılık testleri, belgeler

# Değişiklik günlüğü (feature/16-asama-gelistirme)
- Aşama 1: denetim, bağımlılık güvenliği, istek kimliği, `/v1/version`, CI.
- Aşama 2: sunucu otoriteli oyun durumu, emir API'si, append-only defter, idempotency.
- Aşama 3: gider dökümü, merkez aidatı, kurtarma desteği, marj dengesi.
- Aşama 4: 5 sekmeli arayüz, ilk açılış rehberi.
- Aşama 5: ülkeler, yurt dışı yatırım, sanal kur, 9 dilli ana akış.
- Aşama 6: 55 sektör, ekipman sistemi.
- Aşama 7: üretim zinciri, depo, lojistik, NPC sözleşmeleri.
- Aşama 8: marka, holding, oyuncular arası franchise.
- Aşama 9: oyuncu pazarı, açık artırma, ihale (escrow).
- Aşama 10: olaylar, sanal borsa, gayrimenkul, lüks, rozet/prestij.
- Aşama 11: kalıcı sohbet, moderasyon, çeviri katmanı, arkadaşlık, push kuyruğu.
- Aşama 12: haftalık bireysel sıralama, podyum, ödüller.
- Aşama 13: klan şehir savaşı, ortak projeler, hâkimiyet.
- Aşama 14: sunucu doğrulamalı ödüllü reklam, sponsor modülü.
- Aşama 15: admin RBAC, hediye kodu, asistan, destek, veri hakları, bakım/sürüm, analitik.
- Aşama 16: sunucu `zod` 4.6.7'ye yükseltildi (yüksek şiddetli `npm audit` bulgusu kapandı), API özeti, son durum raporu.
