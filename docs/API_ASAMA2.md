# Sunucu otoriteli oyun API'si (Aşama 2)

Motor (`mobile-app/src/engine`) istemci ve sunucuda AYNI koddur; sunucu paketi esbuild ile onu içine alır.

| Yol | Açıklama |
|---|---|
| `GET /v1/game/state` | Sunucu saatine kadar ilerletir (çevrimdışı ≤ 8 sa, saat geri alınırsa kazanç yok), durumu döner. Durum yoksa 404 `no_state`. |
| `POST /v1/game/import` `{save}` | Eski yerel kaydı BİR KEZ içe aktarır (ikinci kez 409). Doğrulanır; şüpheli yüksek servet engellenmez, `risk_events` denetim kuyruğuna yazılır. |
| `POST /v1/game/cmd` `{key,type,args}` | İzinli emirler: buy, upgrade, upgradeStar, hire, hireWorker, fire, sell, pause, setHq, claimTask, claimQuest, claimAll, rename, loan, loanBuy, payEarly, restructure, deposit, withdraw, buyStock, instantSell, listOnline, cancelListing, shop, adReward, adGold, adBoost, adDefer. `key` = idempotency anahtarı (8–64 karakter); aynı anahtar aynı yanıtı döner. |
| `GET /v1/game/ledger` | Oyuncunun son 100 defter satırı. |
| `GET /admin/risk`, `GET /admin/game-ledger/:id` | Yönetici: denetim kuyruğu, oyuncu defteri. |

Yanıt: `{state, version, money:"123.45", gold}`. Hata: 400 (geçersiz), 404, 422 (motor reddetti), 429.

Güvenlik: tüm emirler tek veritabanı işleminde `game_state` satır kilidiyle sıralanır; defter (`game_ledger`) UPDATE'e kapalıdır (tetikleyici); `/v1/progress` sunucu otoriteli hesapta istemci bildirimini yok sayar; günlük ödül ve yönetici yüklemesi sunucu durumuna yazılır.

## Bilinen sınırlar (dürüst)
- Para motor içinde JS `number` (double); defterde `numeric(30,2)`. Taşma koruması 9e15 sınırı. Aşama 3'te kesin tamsayı/decimal'e geçiş gerekir.
- Hesap: e-posta/Google girişi, token yenileme, tek kullanımlık kısa süreli aktarım kodu güçlendirmesi, hesap silme: YAPILMADI.
- Çoklu cihaz/çift hesap/self-trade tespiti: YAPILMADI (pazar yok henüz). Saat hilesi: sunucu saati kullanılıyor (kayıt/komut için), ama oyun içi "Sen yokken" raporu yerel tahmindir.
- İstemci iyimser uygular; sunucu reddederse durum sunucudakine döner. İnternet yokken emirler sırada bekler, yerel oyun sürer; bağlantı gelince sunucu sonucu geçerlidir (çevrimdışı yapılan harcamalar reddedilebilir).
- Reklam ödülleri hâlâ DEMO (gerçek doğrulama Aşama 14). Mağaza altın satın alma yok.
- Gerçek PostgreSQL'de çalıştırılmadı (PGlite testleri); `gen_random_uuid` ve tetikleyici standart PostgreSQL'dir.
