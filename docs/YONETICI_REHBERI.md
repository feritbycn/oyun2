# Yönetici (admin) rehberi
- Giriş: `/admin/` — ilk açılışta `ADMIN_PASSWORD`; sonra rol tabanlı yöneticiler (`/admin/admins`), isteğe bağlı 2FA (`/admin/2fa/*`). Her istek `admin_audit`'e yazılır.
- Ekonomi ayarı (`/admin/economy`): **gerekçe zorunlu** (`x-reason`, ≥5 karakter); önce/sonra kaydedilir. %25 net marj tavanı değiştirilemez.
- Klan ayarları (`clan_cfg`: onay eşiği, onay sayısı, süre, bağış sınırları) şimdilik veritabanından değişir; admin ekranı yok.
- Haftalık ödül sürümlü ayar: `/admin/weekly/config`. Mağaza kataloğu: `/admin/store`. Sponsor: `/admin/sponsors`, `/admin/campaigns`.
- Analitik: `/admin/analytics` (`economy_health`). Bakiye düzeltmesi yalnız `/admin/balance` (dengeli, kayıtlı) — doğrudan DB bakiyesi değiştirilmez.
- Üretimde `ADS_DEBUG` kapalı; `PLAY_*`, `GOOGLE_PLAY_SA_JSON` yalnız sunucu ortamında (repoya girmez).
