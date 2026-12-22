# AŞAMA 17/20 — Sponsorluk, ödüllü reklam, Google Play altın

**Durum: DEVAM EDİYOR.** Gerçek reklam SDK'sı ve Google Play anahtarı olmadan uçtan uca doğrulanamaz; kod tarafı testli, dış bağlantılar BLOKE.

## Yapılanlar
- **Kira indirimi ödüllü reklamı:** `kind=rent` + fatura id. Açık, indirimsiz faturaya reklam başına %5 (1000 TL → 50 TL; şartname 5–10 aralığının alt ucu). Tek fatura tek indirim (kısmi benzersiz indeks), yığılmaz, başkasının faturası reddedilir. Günlük reklam hakkı/bekleme mevcut ortak sınırı kullanır. İndirim yalnız nakit kira tahsilatını azaltır (`lease_invoices.discount_minor`; defter indirimli tutarla yazılır); motorun %25 marj hesabındaki kira gideri değişmez → indirim ek kâr/cap aşımı yaratmaz ve "harcanabilir kâr" vaadi yoktur. Tamamlanmayan/doğrulanmayan oturum ödül vermez; claim tekrarı aynı fişi döner. `GET /v1/ads/rent-offers`; UI: reklam panelinde fatura satırları.
- **Google Play Billing sunucusu** (`billing.ts`, migration `030`): `store_catalog` (100/250/500/1000/2500/5000 altın; admin düzenler, **fiyat tutulmaz**, mağazadan gelir), `store_purchases` (benzersiz `purchase_token` ve `order_id`). `POST /v1/store/verify` Play Developer API ile token'ı doğrular, bekleyen/geçersizi reddeder, tek sefer altın verir (game_ledger, idempotent), acknowledge eder; başka hesap aynı token'ı kullanamaz. `POST /v1/store/rtdn` (ortak gizli belirteçli) iade/iptalde altını eldeki kadar geri alır, eksik kısım `gold_debt` olarak kayıtlı. Yapılandırma (`PLAY_PACKAGE`, `GOOGLE_PLAY_SA_JSON`) yoksa satın alma KAPALI: sahte tahsilat yok. Altın ekonomik sıralama alanlarını (money/core) değiştirmez.
- Önceki fazdan: sponsor kampanyaları (başlangıç/bitiş, ülke/dil/şehir, frekans sınırı, “Reklam/Sponsorlu” etiketi, yerleşim bazlı raporlama, admin önizleme, ortak izleyici yok), AdMob SSV imza doğrulaması ve tekrar koruması.
- Testler: `server/test/billing.test.ts` (5).

## Açıklar / BLOKE
- BLOKE: gerçek AdMob SDK ve ödül oturumu, Play Console ürünleri, servis hesabı, RTDN Pub/Sub kurulumu, istemcide Play Billing kütüphanesi ve satın alma ekranı yok. Gerçek Play doğrulayıcısı (`playVerifierFromEnv`) hiç gerçek Google'a karşı çalıştırılmadı.
- Kira dışındaki indirim türleri (enerji %5, bakım %5–10, faiz %2–5, yükseltme süresi %10, klan reklam bağışı) yapılmadı. Reklam başına tek tür: kira.
- Sponsor: marka adı değiştirme (sözleşme/izin işaretçisi ile jenerik ad geri dönüşü), logo/banner dosya yükleme ve moderasyon, sektör/rol bazlı hedefleme, bütçe, araç kaplaması ve plaza/HQ tabelası yerleşimleri yok; yerleşimler yalnız home/map/biz/rank.
- Altın mağazası ekranı ve “yakında” metni istemcide güncellenmedi; reşit olmayanlar/rıza için platform kuralları uygulamada doğrulanmadı.
- Üretimde `ADS_DEBUG` kapalı olmalı; debug-complete yalnız `ADS_DEBUG=1`.
- Altın borcu (`gold_debt`) sonraki alımdan mahsup edilmiyor, yalnız kayıtlı.
