# Aşama 4/10 — Modern mağaza ve satın alma pencereleri

Durum: **DEVAM EDİYOR** (arayüz + testler hazır; Chrome'da 390 px koyu/açık tema ekran görüntüsüyle kontrol edildi; gerçek Android cihazda denenmedi).

- Evler ve Araçlar ekranındaki tüm yerel beyaz `<select>`/checkbox kaldırıldı. Yerine temalı bileşenler (`ui/kit.tsx`): **Picker** (ülke, şehir, fiyat sıralaması, marka, konum, koleksiyon filtreleri), **Switch** (havuz).
- Ülke seçicisi yalnız "Türkiye" içerir (oyunda başka ülke verisi yok); uydurma ülke eklenmedi.
- Yazı tipi: Inter (SIL OFL, `public/fonts/`, uygulamayla paketli, ağ gerekmez; Türkçe karakter aralığı latin-ext ile kapsanır).
- Kompakt kartlar: Fiyat · Seviye · Kapasite · Aylık gider ayrı alanlar; uzun gider kalemleri "Gider detayları" açılır bölümünde.
- **Gerçek ortalanmış onay penceresi** (`ConfirmModal`, portal + `position:fixed`): sayfa en altına kaydırılmışken de ekranın ortasında açılır (ekran görüntüsüyle doğrulandı). İçerik: görsel, ad/seviye, birim fiyat, adet, toplam, mevcut bakiye, işlem sonrası bakiye, aylık ve yıllık gider artışı, garaj kapasitesi, Onayla/Vazgeç. Bakiye yetmezse Onayla kapalı ve eksik tutar yazılı.
- Aynı pencere: araç/ev satın alma, ev ve araç yükseltme, satış, garaj genişletme.
- Çift dokunuş: Onayla bir kez çalışır (kilit + anında kapanma); sunucuda idempotency anahtarı ayrıca korur.
- Karşılaştırma ayrı pencere (`CompareModal`), liste altında değil.
- Güvenli alan: `.sheet`, seçici ve pencereler `env(safe-area-inset-*)` ve `100dvh` ile; Android çentik/gezinme çubuğu çakışmasına karşı. (Gerçek cihaz doğrulaması yok.)
- Yıllık gider artışı şimdilik aylık × 12'dir; yıllık sigorta/kasko/vergi ayrımı Aşama 5'te gelir.
- Testler: `tests/g04_magaza.test.ts` (6, kaynak denetimi + motor).

Kalan: gerçek cihaz testi; 320 px ve yatay ekran ayrı doğrulanmadı (Aşama 10); servis/borç-ödeme düğmeleri hâlâ doğrudan işlem (onay penceresi yok).
