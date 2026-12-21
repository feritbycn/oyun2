# 20 aşama · Aşama 6/20 — Menü, onboarding, ülke/şehir, dil
Durum: **DEVAM EDİYOR** (gezinme, ülke listesi ve dil altyapısı şartnameye yaklaştı; arayüz metinlerinin çoğu hâlâ Türkçe sabit kodlu, ilerlemeli onboarding ve masaüstü kenar çubuğu yok).

## Yapılan (testli)
- **5 ana sekme**: Ana Sayfa (+Görevler), İşletmeler (+Personel), Harita/Pazar, Klan (+Sıralama, Sohbet), **Profil** (yeni: hesap özeti, dil seçimi, profil kartı, banka, mağaza, ayarlar). Hiçbir mevcut ekran kaybolmadı (test: her sekme bir grupta; Görevler Ana Sayfa'ya, Sıralama/Sohbet Klan'a taşındı).
- **Ülkeler**: Kanada (CAD) eklendi; şartnamedeki ülkelerin hepsi var: Türkiye (81 il), Almanya, Birleşik Krallık, Fransa, İtalya, İspanya, ABD, Kanada, Japonya, BAE, Azerbaycan (+ Çin, Hollanda, Suudi Arabistan, Güney Kore, Hindistan). Her ülkede oyun içi sabit kur ve en az 4 şehir.
- **Dil**: 9 dil kayıtlı (TR, EN, DE, AR [RTL], FR, ES, RU, ZH, JA); eksik anahtar yok; otomatik kalite raporu `docs/I18N_QA.md` (EN ile aynı olan şüpheli anahtarlar listelenir).
- Testler: `mobile-app/tests/stage6_20.test.ts` (4), güncellenen `nav.test.ts`. Mobil 212/212, sunucu 151/151.

## YAPILMADI / açık (dürüst)
1. **i18n kapsamı dar**: çevrilmiş anahtar yalnız ~46 adet (gezinme, rehber, dünya sekmesi başlıkları). Oyun içi ekranların büyük çoğunluğu (banka, kira, kefil, klan, ayarlar…) **sabit Türkçe**. "Hardcoded TR metin bırakma" ölçütü KARŞILANMADI. Çeviriler yapay zekâ üretimi; anadil denetimi yok. Tarih/para/çoğul biçimleri, sunucu mesaj kodları ve admin çeviri ekranı yok.
2. **Ülke verisi lisanslı gerçek veri seti değil**: şehir ve katsayılar oyun içi özgün parametreler (kaynak/atıf yok); harita yalnız Türkiye için çizili, dünya sekmesi liste/kart. "Hazır" denilen ülke yok; hepsi `entryFee`/seviye kapılı oyun parametresi.
3. **Onboarding**: mevcut 6 adımlı rehber duruyor; şartnamedeki akış (ülke/şehir/dil → kiralık bayilik → stok/ilk satış → online sipariş → personel → rapor → üretim/marka) uygulanmadı; online sipariş sistemi henüz yok (Aşama 9). Sistemlerin ilerledikçe açılması, hedef/ilerleme göstergesi yok.
4. Masaüstü kenar çubuğu/arama/filtre, aktif işlem rozetleri, "gereksiz tekrar buton" temizliği, koyu lacivert/altın tema revizyonu, erişilebilir yazı tipi ölçüsü yapılmadı. Üstteki başlık simgeleri (görev, banka, mağaza, ayarlar) hâlâ duruyor.
5. Ülke değiştirme kuralları (sözleşme taşımama, ödeme/sıralama), ülke bazlı enflasyon/kira/talep tabloları kısmen mevcut (ülke katsayıları) ama Aşama 4.7 admin ayarları yok.
6. Tüm arayüz **telefonda denenmedi**.
