# Patronlar Savaşı – Sıfırdan İmparatorluğa

Menü tabanlı, çevrimiçi hedefli işletme / ekonomi / holding yönetimi oyunu.
**Teknoloji:** React + TypeScript (oyun), Capacitor (Android), Vite (web), GitHub Actions (derleme). Unity veya ücretli araç gerekmez.

> **Durum: Aşama 1 tamamlandı, diğer aşamalar yapılmadı.** Ayrıntı için [docs/STATUS.md](docs/STATUS.md).

## 1. Tarayıcıda oyna (web önizleme)
1. Repo → **Settings → Pages → Source: GitHub Actions** seçin (tek seferlik).
2. **Actions → "Web Önizleme (GitHub Pages)" → Run workflow**.
3. Birkaç dakika sonra adres: `https://<kullanıcı>.github.io/<repo>/` (ör. `https://feritbycn.github.io/oyun2/`).

Web sürümü **yerel demo modudur**: sunucu yok, ilerleme tarayıcıda saklanır, reklam/satın alma gerçek değildir.

## 2. APK al (bilgisayara bir şey kurmadan)
1. **Actions → "Android (APK / AAB)" → Run workflow**.
2. Tür seç: `debug-apk` (hemen kurulabilir), `release-apk`, `release-aab` (Google Play).
3. İş bitince sayfanın altındaki **Artifacts** bölümünden indirin; telefona kopyalayıp kurun ("bilinmeyen kaynaklara izin").

### İmzalı release / AAB için (isteğe bağlı)
Release çıktıları imza olmadan **kurulamaz**. Bir kez anahtar üretin (kendi bilgisayarınızda veya herhangi bir Java ortamında):
```
keytool -genkeypair -v -keystore release.keystore -alias patron -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 release.keystore      # çıktıyı kopyalayın
```
Repo → Settings → Secrets and variables → Actions → **Secrets**: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEY_ALIAS`, `ANDROID_KEYSTORE_PASSWORD`. Anahtarı asla repoya koymayın (`.gitignore` engeller).

### Sunucu adresi
Run workflow ekranındaki **sunucu_adresi** alanı ya da repo değişkeni `GAME_SERVER_URL` (Settings → Variables). Boşsa oyun yerel demo modunda çalışır. (Sunucu bağlantısı Aşama 4'te yazılacak; şimdilik adres yalnızca derlemeye geçirilir.)

## 3. Yerelde geliştirme
```
cd mobile-app
npm ci
npm run dev      # tarayıcıda
npm test         # ekonomi testleri
npm run build    # web derlemesi (dist/)
```

## 4. Sunucu (sohbet, sıralama, klan, hesap aktarma, yönetim paneli)
Sohbet, sıralama ve klan gerçek oyunculardandır; sunucu yoksa sahte veri gösterilmez. Yönetim paneli sunucu adresinin kökünde (`/`) açılır: oyuncu ayrıntısı, kazanç defteri, klan giriş/çıkış günlüğü, **oyuncuya para yükleme**, şüpheli hesaplar.
```
cd server && npm ci && npm test       # sohbet testleri dahil
npm run dev                            # yerelde ws://localhost:3000/chat (env: bkz. .env.example)
```
Sunucuyu bir VPS/konteynerde çalıştırın (`docker-compose.yml`), HTTPS arkasına alın (Pages/https sayfası yalnızca `wss://` kabul eder). Sonra oyunda **Ayarlar → Sunucu adresi** alanına `https://sunucum.example.com` yazın ya da derlemede `GAME_SERVER_URL` değişkenini kullanın.
Özellikler: 3 kanal (Lobi, Ortak Arayış, Borsa Köşesi), oda başına 50 kişi (dolunca yeni oda), 120 karakter, küfür filtresi, hız ve tekrar sınırı, son 50 mesaj geçmişi. **Sınırlama:** oyuncu adı henüz doğrulanmıyor (hesap sistemi Aşama 4–5).

## 5. Klasörler
| Klasör | İçerik |
|---|---|
| `mobile-app/` | Oyun (React/TS), ekonomi motoru (`src/engine`), arayüz (`src/ui`), testler, `android/` (Capacitor projesi) |
| `server/` | Fastify + PostgreSQL sunucusu (**önceki konsepte göre yazıldı; Aşama 4'te yeni ekonomiye uyarlanacak**) |
| `admin/` | Yönetim paneli taslağı (aynı durum) |
| `.github/workflows/` | `pages.yml` (web), `android.yml` (APK/AAB) |

Not: Önceki Godot (karakterli) oyun bu konsept değişikliğinde kaldırıldı; git geçmişinde durur.

## 6. Güvenlik notu
Şu an tüm ekonomi cihazda hesaplanır; bu yüzden hile korumalı **değildir**. Sunucu doğrulaması Aşama 4'tür. Gerçek anahtar/şifreleri koda yazmayın; Secrets kullanın.


## Güncel durum
Son durum, doğrulananlar ve eksikler: `docs/FINAL_RAPOR.md`. İlerleme: `docs/DEVELOPMENT_PROGRESS.md`. API: `docs/API_REFERENCE.md`. Operasyon: `docs/OPERASYON.md`.
