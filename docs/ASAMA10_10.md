# Aşama 10/10 — Testler, rapor, GitHub teslimi (DEVAM EDİYOR)

Dal: `feature/10-asama-garaj-ekonomi` (main'e birleştirilmedi; birleştirme/son-surum/Play yayını için yetki verilmedi).

## Senaryo matrisi
Durum: **MOTOR/SUNUCU TESTİ** = otomatik test geçiyor; **EKRAN** = Chrome (Playwright, 320×568 ve 430×932, koyu/açık) görsel kontrol; **CİHAZ YOK** = gerçek telefonda denenmedi.

| Senaryo | Kanıt | Durum |
|---|---|---|
| Aynı araçtan 10 adet | `g02_koleksiyon`, `g10_senaryo`, `server/collection` | MOTOR/SUNUCU TESTİ |
| Evsiz garaj genişletme | `g01_garaj`, `server/garage` | MOTOR/SUNUCU TESTİ |
| 100 araç üstü kapasite (paketler) | `g01_garaj`, `g10_senaryo` | MOTOR TESTİ |
| Yetersiz garajla satın alma reddi | `g01_garaj`, `g10_senaryo`, `server/garage` | MOTOR/SUNUCU TESTİ |
| Sayfa sonuna kaydırılmışken onay penceresi | Playwright: pencere 4 ekran/tema birleşiminde ekran içinde ve ortalı | EKRAN |
| Yıllık sigorta/kasko tahsilatı | `g05_giderler`, `server/estatecosts` | MOTOR/SUNUCU TESTİ |
| Aylık/yıllık çift tahsilat yok | `g05_giderler`, `server/estatecosts`, `g09` (tekrar okuma) | MOTOR/SUNUCU TESTİ |
| Yetersiz bakiye → gider borcu | `g05_giderler`, `server/estatecosts` | MOTOR/SUNUCU TESTİ |
| Klan garajı genişletme | `server/clanassets` | SUNUCU TESTİ |
| Klan varlık giderleri ortak kasadan | `server/clanassets` (üye parası değişmez) | SUNUCU TESTİ |
| Bildirime dokunma ilgili ekranı açar | `g06_finans`, `g10_senaryo` (`screenOf`); `server/fin_notify` | MOTOR TESTİ — dokunma cihazda denenmedi (CİHAZ YOK) |
| Çevrimdışı işlemler | `g09` (gelir 8 sa / gider takvimi), `server/estatecosts` | MOTOR/SUNUCU TESTİ |
| %25 net kâr sınırı | `margin25.test` (100 000 rastgele çift), sektör testleri | MOTOR TESTİ |
| Mevcut oyuncu kayıtlarının korunması | `g09` (geçiş), `g10_senaryo` (V1 kayıt) | MOTOR TESTİ |
| Küçük/büyük Android ekranı | Playwright 320×568 ve 430×932 (Android WebView değil, Chrome) | EKRAN (emülatör/cihaz YOK) |
| Açık/koyu tema | Playwright, her iki tema | EKRAN |

## Ekran kontrolünde bulunan ve düzeltilen
- Kaydırılan sayfada başlık çubuğunun üstünde içerik görünüyordu → başlık opak ve sayfa dolgusunu kapsayacak şekilde yapıldı.

## Test sonuçları (son tam koşu)
Mobil ve sunucu sonuçları commit mesajı ve ASAMA raporunda; CI sonucu GitHub Actions'tan okunur.

## APK/AAB
`android.yml` yalnız elle tetiklenir (`gh workflow run android.yml --ref feature/10-asama-garaj-ekonomi -f tip=debug-apk`). İmzalı sürüm/AAB için keystore gerekir ve eklenmedi; Play yayını yetkisi yok.
