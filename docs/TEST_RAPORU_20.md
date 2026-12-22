# Test raporu (A20.4) — HEAD
| Kontrol | Sonuç |
|---|---|
| Mobil tsc / vitest / vite build | geçti (356 test) |
| Sunucu tsc / vitest (PGlite) | geçti (191 test) |
| `npm audit --omit=dev` (sunucu, mobil) | 0 açık |
| Sır taraması (git grep: özel anahtar/token kalıpları) | bulgu yok; `android/app/debug.keystore` Android varsayılan DEBUG anahtarıdır (gizli değil), release anahtarı repoda yok |
| CI (GitHub Actions) | her aşama commit'inde success (`ci.yml`) |
| Admin HTML | elle derleme/lint yok; yalnız API testleri |
| Migration | 001–031 PGlite'ta sıfırdan uygulanır (api.test migrasyon listesi); geri alma betiği yok (yalnız ileri yönlü, geriye uyumlu) |
| APK | CI `android.yml` ile üretilir; bu oturumda cihazda/emülatörde ÇALIŞTIRILMADI |
| Güvenlik incelemesi | rol/ACL, kilit/escrow, satın alma doğrulama, rate limit testlerle; yükleme/kaynak sınırları kısmi; bağımsız sızma testi yok |
