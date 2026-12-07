# API (Aşama 3 başlangıcı)

Tüm yollar JSON. Oyuncu uçları `Authorization: Bearer <token>` ister. Hız sınırı: dakikada 120 istek (giriş ve ilerleme daha sıkı).

| Yöntem ve yol | Açıklama |
|---|---|
| `POST /v1/auth/guest` `{device_id}` | Misafir hesap açar/getirir → `{token}` (7 gün) |
| `GET /v1/balance` | Güncel oyun dengesi (hile eşikleri hariç) |
| `PUT /v1/progress` `{net_worth, money, stats, ledger[≤200]}` | İlerleme + işlem defteri. Her kayıt `{id, d, r, t?, b?}`; aynı `id` ikinci kez etkisizdir. Dönüş: `{ok, inserted, flagged, validated_net_worth}` |
| `GET /v1/progress` | Sunucudaki kayıt |
| `GET /v1/leaderboard/global` | İlk 100 + kendi sıran. Yalnızca işaretsiz ve yasaksız hesaplar |
| `GET /health` | Sağlık |

Yönetim (`/admin/*`, `POST /admin/login {password}` ile alınan 8 saatlik token):
`GET players`, `GET suspicious`, `GET ledger/:id`, `POST players/:id/ban {hours}` (0 = kaldır), `POST players/:id/unflag`,
`GET|PUT balance`, `GET audit`, `GET stats`. Her değiştirici işlem `admin_audit` tablosuna yazılır.

**Hile denetimi:** İki senkron arasında yeni defter girişlerinin pozitif toplamı veya net servet artışı
`max_income_per_second × geçen_süre + income_grace` değerini aşarsa hesap işaretlenir, doğrulanmış servet bu üst sınırla kısılır,
sıralamadan çıkarılır. Yönetici panelden itirazı kabul edip işareti kaldırabilir.
