# Aşama 7/10 — Klan garajı ve klan varlık yönetimi (DEVAM EDİYOR)

## Yapılanlar
- Klan durumu (gizli sistem kullanıcısı) kişisel garajdan bağımsızdır; `upgradeGarage`, `buyCar(s)` klan kasasından, iki yetkili onayıyla çalışır (mevcut `ALWAYS_APPROVE`).
- `GET /v1/clans/mine/econ`: `garage` (kapasite, kullanım, sonraki seviye, bakım), görselli `cars`/`homes`, aylık/yıllık giderler, klan finans kayıtları, `proposals` (başlatan adı, onaylayanlar, reddedenler).
- `setFavCar`/`setFavHome` klan komutu: yalnız lider (403 diğerleri), onay gerekmez.
- Herkese açık `GET /v1/clans/:id/econ`: bakiye yok; gruplanmış görselli araç/ev + vitrin aracı/evi.
- İstemci: `ClanAssetsPanel` — Garaj, Araçlar, Evler, İşletmeler, Yatırımlar, Finans, Prestij sekmeleri; çoklu araç alımı; garaj genişletme; harcama geçmişi.

## Test
- `server/test/clanassets.test.ts` (3), `mobile-app/tests/g07_klan_ui.test.ts` (2).

## Kalan eksikler
- Gerçek cihazda denenmedi; klan profil ekranında (oyuncu tarafı) vitrin görselleri istemcide ayrı sayfa olarak çizilmedi, yalnız API döner.
- Klan evi seviye/dekor yükseltmeleri Aşama 8'e bağlı.
