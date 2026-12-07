# Patronlar Savaşı – Sıfırdan İmparatorluğa

**TOPLA. ÜRET. ZENGİNLEŞ. BİRLİK KUR. ZİRVEYE HÜKMET.**

Android için 3B bir ekonomi / işletme simülasyonu. Bu depo **Aşama 1'i** (oynanabilir 3B oyun çekirdeği) ve
sonraki aşamaların altyapısını (sunucu, veritabanı şeması, yönetim paneli, derleme hattı) içerir.

> **Önemli – dürüst durum:** Kod yazıldı ve statik olarak denetlendi, sunucu 12 otomatik testten geçti.
> Ancak oyunu üreten ortamda Godot çalıştırılamadığı için **APK'nın derlendiği ve oyunun telefonda çalıştığı henüz
> doğrulanmadı.** İlk derlemede küçük ayar/hata düzeltmeleri gerekebilir. Ayrıntı: [`docs/STATUS.md`](docs/STATUS.md).

## 1. Neden Godot 4 (Unity değil)?

Unity ile GitHub Actions'ta derlemek (GameCI) **Unity lisansı** gerektirir: Personal lisans için her derlemede
`UNITY_LICENSE` (veya `UNITY_EMAIL` + `UNITY_PASSWORD` + `UNITY_SERIAL`) gizli anahtarlarının hazırlanması ve
lisans dosyasının (`.ulf`) elle etkinleştirilmesi gerekir; bu adım sık bozulur. **Godot 4** ise ücretsiz, lisanssız ve
hesapsızdır; tek bir `.github/workflows/build.yml` ile derlenir. Gerçek 3B (iskeletli karakterler, gölge, gün/gece) ve
mobil uyumlu *GL Compatibility* görüntüleyici kullanır, böylece düşük/orta telefonlarda da çalışır.

Bilgisayarınıza **hiçbir şey kurmanız gerekmez.** Her şey GitHub üzerinde derlenir.

## 2. Depoyu GitHub'a yükleme

1. https://github.com/new adresinde boş bir depo oluşturun (ör. `patronlar-savasi`). **Private** önerilir.
2. Bu klasörün içeriğini (ZIP'i açtıktan sonra) depoya yükleyin:
   - Git biliyorsanız: `git init && git add . && git commit -m "ilk sürüm" && git branch -M main && git remote add origin <depo-adresi> && git push -u origin main`
   - Bilmiyorsanız: depo sayfasında **Add file → Upload files** ile klasörün **içindekileri** sürükleyin
     (`.github` klasörü gizlidir; Windows'ta "Gizli öğeler" açık olsun. `.github/workflows/build.yml` yüklenmelidir).

## 3. APK derleme (adım adım)

1. Depoda **Actions** sekmesine girin. İlk seferde "Workflows aren't being run" benzeri bir uyarı çıkarsa **I understand… enable** deyin.
2. Soldan **Android Derleme (APK / AAB)** iş akışını seçin.
3. Sağda **Run workflow** düğmesine basın → `build_type` olarak **apk-debug** seçin → **Run workflow**.
4. Yaklaşık 8-15 dakika bekleyin (ilk seferde Godot ve Android SDK indirilir; sonraki seferler önbellekle daha hızlıdır).
5. Çalışma bittiğinde (yeşil tik) sayfanın altındaki **Artifacts** bölümünden **patronlar-savasi-android** dosyasını indirin.
   ZIP içinde `PatronlarSavasi-debug.apk` bulunur.
6. APK'yı telefona atın, dosyaya dokunun, "bilinmeyen kaynaklardan yükleme" iznini verin ve kurun.
   Oyun **ARM64** Android cihazlar içindir (2017 sonrası neredeyse tüm telefonlar).

`main` dalına her gönderimde (`game/` klasörü değişirse) debug APK otomatik de derlenir.

**Derleme kırmızı olursa:** çalışmanın içindeki kırmızı adımı açın. "Betik duman testi" adımı oyunu başsız modda
birkaç saniye çalıştırır; sonucu **smoke.log** (Artifacts içinde) dosyasındadır. Hata metnini bana iletirseniz düzeltirim.

## 4. Release APK ve Google Play için AAB

Google Play için kendi imza anahtarınız (keystore) gerekir. **Bunu bir kez üretin ve çok iyi saklayın; kaybederseniz uygulamayı güncelleyemezsiniz.**

```bash
keytool -genkeypair -v -keystore patron-release.keystore -alias patron \
  -keyalg RSA -keysize 2048 -validity 10000
# Soruları yanıtlayın. Keystore parolası ile anahtar parolasına AYNI parolayı verin.
base64 -w0 patron-release.keystore      # macOS: base64 -i patron-release.keystore | tr -d '\n'
```

GitHub'da **Settings → Secrets and variables → Actions → New repository secret** ile üç gizli anahtar ekleyin:

| Secret adı | Değer |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Yukarıdaki `base64` komutunun çıktısı (tek satır) |
| `ANDROID_KEYSTORE_ALIAS` | `patron` (komuttaki `-alias` değeri) |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore/anahtar parolası |

Sonra **Run workflow** → `apk-release`, `aab-release` veya `hepsi` seçin. AAB dosyası `PatronlarSavasi-release.aab` olarak Artifacts içinde çıkar.
Secrets tanımlı değilse akış **geçici bir imzayla** derler ve uyarı verir; böyle bir dosya Google Play'e yüklenemez.
Keystore dosyası ve parolalar **asla** depoya eklenmez (`.gitignore` bunu engeller).

## 5. Sunucu adresi (çevrimiçi özellikler için)

Oyun, sunucu adresi yoksa tamamen çevrimdışı (yerel) çalışır. Adres vermek için:
**Settings → Secrets and variables → Actions → Variables → New repository variable**: ad `GAME_SERVER_URL`,
değer `https://sunucunuz.example.com`. Sonraki derlemede APK içine yazılır (`game/data/server.json`). Gizli bilgi değildir.

## 6. Sunucu ve yönetim paneli kurulumu

```bash
cp .env.example .env        # değerleri düzenleyin (parolalar, JWT_SECRET)
docker compose up -d --build
```
- API: `http://sunucu:8080` (sağlık: `/health`)
- Yönetim paneli: `http://sunucu:8080/panel/` (parola: `.env` içindeki `ADMIN_PASSWORD`). **Üretimde mutlaka HTTPS arkasına koyun** (Caddy/Nginx).
- Geliştirme: `cd server && npm install && npm test` (testler gömülü PostgreSQL ile çalışır, Docker gerekmez).
- Şema: `server/migrations/*.sql` (sunucu açılışta otomatik uygular). API: [`docs/API.md`](docs/API.md).

Denge ayarları (odun fiyatı, ağaç süresi, müşteri sıklığı, hile eşikleri…) panelde **Ekonomi / Denge** sekmesinden değişir;
oyun çevrimiçi açılışta bu değerleri çeker. Çevrimdışı değerler `game/data/balance.json` içindedir.

## 7. Oyunu bilgisayarda denemek (isteğe bağlı)

Godot 4.3'ü https://godotengine.org adresinden indirip `game/project.godot` dosyasını açın, F5'e basın.
Fare ile joystick çalışır; ok tuşları / WASD de yürütür.

## 8. Klasör yapısı

| Klasör | İçerik |
|---|---|
| `game/` | Godot 4 projesi (betikler, modeller, yazı tipi, diller, dışa aktarma ayarları) |
| `game/assets/models/` | 53 adet CC0 3B model (karakterler animasyonlu). Kaynaklar: [`ASSETS.md`](ASSETS.md) |
| `server/` | Node.js + TypeScript + PostgreSQL API, migration'lar, testler |
| `admin/` | Web yönetim paneli (statik, sunucu tarafından sunulur) |
| `tools/` | Model dönüştürme betiği (meshopt sıkıştırma açma) |
| `.github/workflows/build.yml` | APK/AAB derleme hattı |
| `docs/` | Durum raporu, mimari, API |

## 9. Kontroller ve oynanış (Aşama 1)

Ekrana dokunup sürükleyin (dinamik joystick). Ağacın yanında durunca otomatik kesilir; her vuruş bir odun verir ve sırtınıza yerleşir.
Satış tezgâhındaki sarı daireye gidince odunlar tezgâha uçar; müşteriler gelip satın alır ve yeşil **para destesi** oluşur;
yanına gidince paralar size akar. Kilitli alanların (gri daire) üzerinde durarak para yatırırsınız: oduncu, ekipman atölyesi,
orman genişletme, ikinci tezgâh. Atölyede hız, kapasite, kesme hızı ve para toplama alanını geliştirirsiniz.

## 10. Lisanslar

Kod: sizin projenizdir. Modeller CC0, yazı tipi SIL OFL 1.1: [`ASSETS.md`](ASSETS.md), `game/assets/licenses/`.

## 11. Web'de önizleme (tarayıcıda oyna)

`.github/workflows/pages.yml` oyunu tarayıcı sürümü olarak derleyip GitHub Pages'e yükler. Bir kez: depoda
**Settings → Pages → Build and deployment → Source: GitHub Actions** seçin. Sonra `main`'e her gönderimde (veya Actions'tan elle)
**Web Önizleme** çalışır; adres `https://<kullanıcı>.github.io/<depo>/` olur. Telefonda tarayıcıdan da açılır (dokunmatik joystick çalışır).
