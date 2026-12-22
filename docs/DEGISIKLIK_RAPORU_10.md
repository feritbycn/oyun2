# Değişiklik raporu — Garaj, Profil, Varlık Yönetimi ve Ekonomi (10 aşama)

**Genel durum:** 10 aşamanın hiçbiri "TAMAMLANDI" işaretlenmedi. Kod ve testler yazıldı; gerçek cihazda, gerçek PostgreSQL/FCM/AdMob/Play ile denenmedi. Ekonomi hedefi (Aşama 9) karşılanmadı.

| Aşama | Konu | Durum |
|---|---|---|
| 1 | Garaj sistemi (6 seviye + sınırsız paket, evsiz) | DEVAM EDİYOR |
| 2 | Çoklu araç alımı, koleksiyon, filtre/gruplama | DEVAM EDİYOR |
| 3 | Profil ve vitrin (görselli kartlar, 12 kutu) | DEVAM EDİYOR |
| 4 | Mağaza arayüzü (Picker/Switch, onay penceresi, Inter yazı tipi) | DEVAM EDİYOR |
| 5 | Aylık/yıllık zorunlu giderler, gider borcu | DEVAM EDİYOR |
| 6 | Finans merkezi, bildirimler, FCM (yalnız sunucu) | DEVAM EDİYOR |
| 7 | Klan garajı ve klan varlıkları | DEVAM EDİYOR |
| 8 | Ev/araç eksikleri (şehir endeksi, seviye görselleri, satış bekleme) | DEVAM EDİYOR (kısmi) |
| 9 | TIME_V2 saati, ekonomi dengesi | DEVAM EDİYOR (hedef karşılanmadı) |
| 10 | Testler, rapor, teslim | DEVAM EDİYOR |

Ayrıntılar: `docs/ASAMA10_01.md … ASAMA10_10.md`, `docs/IMPLEMENTATION_PROGRESS_10.md`.

## Bilinen eksikler (özet)
- Cihaz/emülatör testi yok; FCM istemcide bağlı değil; gerçek AdMob/Play Billing yok.
- Ülke bazlı ev fiyatı yok (oyun yalnız Türkiye). Ev yükseltmeleri 5 kademe.
- Çeviri: yalnız ev/araç ekranı ana metinleri 9 dilde (yapay zekâ çevirisi).
- Eski lüks sistem (`life.ts`) ayrı kayıt olarak duruyor; estate'e dönüştürülmedi.
- Ekonomi: 90 günde normal profil 54 M TL; ek para çıkışı ayarlanmadı. İşletme kirası/maaşı çevrimdışıyken 8 saatle sınırlı. Yerel modda eski doğrudan kurulum açık.
- Sıralama eski `validated_net_worth` kaynağını kullanıyor.
