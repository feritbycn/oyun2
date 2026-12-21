# Aşama 1 denetimi (21 Aralık 2026)

## Ağaç
`mobile-app` (React+TS+Vite+Capacitor 7), `server` (Fastify 5, PostgreSQL/PGlite, migration 001–007), `admin/index.html`, `docs/`, `.github/workflows` (android.yml, pages.yml, ci.yml yeni).

## Doğrulanan komutlar (sandbox)
| Komut | Sonuç |
|---|---|
| mobile-app: `npm ci`, `tsc --noEmit`, `vitest run`, `vite build` | geçti — 102 test |
| server: `npm ci`, `tsc --noEmit`, `vitest run` | geçti — 38 test (PGlite; tüm migration'lar boş DB'de) |
| Gerçek PostgreSQL ile test | ÇALIŞTIRILMADI (sandbox'ta PostgreSQL yok; testler PGlite kullanıyor) |
| Android derleme | yalnız GitHub Actions'ta; fiziksel cihazda yalnız kullanıcı denedi |
| ESLint | projede lint yapılandırması YOK (tsc kullanılıyor) |

## Depo gerçekleri
- Ekonomi cihazda hesaplanır; sunucu yalnız servet artış hızını denetler ve ayrı ledger tutar. Sunucu-otoriteli ekonomi (Aşama 2) YAPILMADI.
- Gerçek reklam/ödeme/push/çeviri sağlayıcısı yok; reklamlar demo.
- Sohbet/klan/sıralama/günlük giriş/banka-ekonomi yapılandırması sunucuda gerçek; 61 benzersiz API yolu.
- Test hesabı bayrağı ve ekonomi sıfırlama mevcut.

## Güvenlik bağımlılıkları
`@fastify/jwt` 9→10.2.9 ve `@fastify/static` 8→11.0.0 (critical/high açıklar kapandı, tüm testler geçti). Kalan: `zod` 3→4 (major, kırıcı) — Aşama 2'de şema katmanıyla birlikte ele alınacak; üretim girdisinde zod yalnız doğrulama için.

## Bu aşamada eklenenler
`x-request-id` izleme kimliği (istemci değeri temizlenir), `/v1/version` (API sürümü), `ci.yml` (typecheck/test/build/audit), kullanıcının verdiği 20 görsel `mobile-app/public/brand/v2/` altına (şeffaf PNG; kullanıcı tarafından sağlanan konsept referansı, gerçek marka içermez).

## Yedek / geri yükleme
Kod: Git (dal `feature/16-asama-gelistirme`, `main` değişmedi). Veri: üretimde `pg_dump -Fc "$DATABASE_URL" > yedek.dump` ve `pg_restore -d yeni_db yedek.dump`. Bu komutlar bu sandbox'ta DENENMEDİ.

## Storage/save sürümü
İstemci kaydı `v:1`, `ev:2` (ekonomi sürümü); `migrate()` deterministik yükseltir, testlidir.
