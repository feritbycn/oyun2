# Aşama 11 — Sosyal, kanallar, çeviri, arkadaşlık, push (durum: DEVAM EDİYOR, kısmi)

Kod: `server/src/community.ts`, `moderation.ts`, `migrations/011_community.sql`; arayüz `mobile-app/src/ui/chat2.tsx` (İşletmeler → "Sohbet · Arkadaşlar · Çeviri").
Testler: `server/test/community.test.ts` (12; iki hesap farklı ülke/dil, PGlite).

## Yapıldı
- **Kalıcı, kimlik doğrulamalı sohbet (HTTP, 5 sn sorgulama):** kanallar Global, Ülke (okuma herkes, yazma yalnız profilde seçilen ülke; kesin konum toplanmaz), Ticaret, Klan (üyelik kontrolü), Özel mesaj (yalnız kabul edilmiş arkadaş, engel yok). Ad sunucuda kullanıcıdan alınır (istemci ad gönderemez). Sayfalama (`before`), klan etiketi, zaman.
- **Moderasyon:** 250 karakter, HTML/kontrol karakteri temizliği, bağlantı/reklam, telefon/e-posta/IBAN/@hesap, adres/yaş (çocuk güvenliği), 6 dilde küçük küfür listesi (maskelenir ve ihlal sayılır), flood (1,5 sn, 10 sn'de 5), tekrar; 5 ihlalde 10 dk otomatik susturma; rapor (3 farklı oyuncu → mesaj gizlenir, ceza vermez); engelle/engeli kaldır; itiraz; admin: susturma/kaldırma, mesaj gizleme, rapor/itiraz listesi, denetim logu. Saklama: kanal 30 gün, DM 90 gün (saatlik temizlik).
- **Çeviri katmanı:** sağlayıcı arayüzü + genel HTTP sağlayıcı (`TRANSLATE_URL`, LibreTranslate uyumlu, 4 sn zaman aşımı). **Yapılandırma yoksa "Çeviri geçici olarak kullanılamıyor" (503), sahte çeviri yok.** Kaynak metin saklanır, "çevrilmiş" ibaresi, orijinale dönüş, sonuç önbelleği (hash), kullanıcı başına 20/dk, çeviri çıktısı da moderasyondan geçer, özel mesaj yalnız açık onayla gönderilir, dış servise yalnız mesaj metni gider.
- **Arkadaşlık:** ad/kod arama, istek (30 bekleyen sınırı), karşılıklı istek otomatik kabul, kabul/ret/çıkar, engel arkadaşlığı siler, çevrimiçi/son görülme gizlilik anahtarı, DM.
- **Push kuyruğu:** token kaydı, tür tercihleri, pazarlama ayrı opt-in, sessiz saat (kullanıcı saat dilimi), tekrar engelleme (dedup), deep link alanı; arkadaş isteği bağlı. `FCM_ENABLED` yoksa durum `no_provider` — **hiçbir gerçek bildirim gönderilmez.**

## YAPILMADI / SINIRLI (dürüst durum)
- Aktarım WebSocket değil, sorgulama; eski anonim WebSocket odaları (lobi/ortak/borsa) HÂLÂ var ve ayrı. Çevrimdışı/demo modda sohbet kapalı.
- **Gerçek çeviri sağlayıcısı bağlı değil**; yalnız testte sahte sağlayıcıyla doğrulandı (gerçek servisle denenmedi). Dil algısı sezgisel.
- FCM entegrasyonu YOK (anahtar yok): istemci tarafında token alma/izin ekranı, bildirim tercih arayüzü, Android yerel hatırlatıcıyla çakışma testi yok; yalnız arkadaş isteği kuyruğa yazıyor (klan daveti, savaş, ihale, satış, kredi, görev, etkinlik bağlanmadı).
- Kontrollü hediye / klana-ortak şirkete davet bağlantısı / paylaşılabilir profil bağlantısı yok (yalnız arkadaş kodu). Haftalık ilk 3 efekti (Aşama 12) yok. Kanal başına moderatör/yardımcı rolü yok (yalnız admin). Admin arayüzünde (HTML) sohbet ekranı yok, uç noktalar var. Küfür listesi küçük; çok dilli kültür farkı sınırlı. Ülke kanalı ülke başına tek oda (shard yok). Gerçek PostgreSQL/yük ve cihaz testi yok.
