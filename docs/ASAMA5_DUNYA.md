# Aşama 5 — Dünya, ülkeler, çoklu dil (durum: DEVAM EDİYOR, kısmi)

## Yapıldı (testli)
- `engine/world.ts`: 15 ülke yapılandırması (TR + DE, GB, US, AE, CN, JP, FR, NL, SA, IT, ES, AZ, KR, IN), her biri 4–7 şehir ve oyun-dengesi katsayıları (müşteri, vergi, maaş, kira, lojistik, turizm/tarım/sanayi). Gerçek ekonomik veri/tavsiye DEĞİLDİR.
- Şehir kimliği: Türkiye 1–81 (plaka, eski kayıtlar bozulmaz); yabancı = ülke sırası×1000 + sıra. Eski 81 il migration gerektirmez.
- Yurt dışı giriş şartı (`buyBusiness` içinde, sunucuda da aynı motor): seviye, ≥3 işletme, likidite (giriş bedelinin 2 katı nakit); ilk işletmede giriş bedeli, sonrakinde yok.
- Gösterim kuru: sabit, sanal; yalnız `fmtLocal` ile gösterim. Bakiye/sıralama TL baz; kur bakiyeyi değiştirmez.
- `ui/i18n.ts`: 9 dil (tr, en, de, ar[RTL], fr, es, ru, zh, ja), fallback seçili→en→tr, cihaz dili önerisi, Ayarlar'dan değişim (kayıtlı, anında), `dir=rtl`.
- UI: Harita sekmesinde Türkiye | Dünya; ülke listesi + arama + şehir listesi → mevcut satın alma sihirbazı.

## YAPILMADI / DOĞRULANMADI (dürüst durum)
- **Sınır haritası yok**: lisanslı vektör (ör. Natural Earth) eklenmedi; dünya/ülke seçimi liste ile. Zoom/pan/pinch yalnız Türkiye haritasında.
- i18n kapsamı **yalnız ana akış**: alt gezinme, sekme adları, rehber, kasa/net servet/gün, dil seçici, dünya paneli. Diğer ekranlar (işletme detayı, banka, borsa, görevler, mağaza, sektör adları, hata mesajları) hâlâ Türkçe.
- Çeviriler yapay zekâ üretimidir; anadil denetimi yapılmadı. Sayı/tarih/para ve çoğul biçimleri yerelleştirilmedi; sunucu bildirim/yerelleştirme anahtarı yok.
- Admin ülke aç/kapat paneli yok (`enabled` kodda sabit). Şube taşıma, birleşme, ülkeler arası lojistik, günlük fırsatlar, klan hâkimiyeti/şehir lideri haritası yok.
- RTL/uzun metin yalnız veri düzeyinde (uzunluk sınırı) test edildi; ekranda görsel test yok. Gerçek cihaz testi yok.
