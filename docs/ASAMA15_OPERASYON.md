# Aşama 15 — Uzun vadeli bağlılık, operasyon, admin (KISMİ)

Durum: **DEVAM EDİYOR (kısmi)**. Yapılanlar testli; eksikler aşağıda açık yazılı.

## Yapılanlar (sunucu testli: `server/test/ops.test.ts`, istemci: `tests/assistant.test.ts`)
- **Admin rolleri (RBAC)**: `admin_users` (scrypt hash), roller super / economy / adsponsor / moderator / support / readonly. Yol bazlı en az yetki `server/src/ops.ts::can`. Eski ortak parola = "önyükleme super" (korundu). Devre dışı yönetici bir sonraki istekte düşer. **Reddedilenler dahil tüm yazan /admin istekleri `admin_audit`'e** (kim:rol, yol, durum) yazılır.
- **Hassas işlem kuralı**: 20.000 TL / 30 altın üstü veya toplam >1M TL hediye kodunu yalnız super oluşturur (ikinci onaycı yok, rol eşiği).
- **Hediye kodları**: tek kullanım/hesap, kota, süre, pasifleştirme, üst sınır (≤100.000 TL, ≤100 altın), hız sınırı, defter + idempotency (`creditGameState`). Haftalık sıralamayı etkilemez (core sayacı değişmez).
- **Günlük giriş**: gün anahtarı **UTC**'ye alındı (eski İstanbul günü kaldırıldı; mevcut kayıtlar UTC'ye çevrildi). Adil geri dönüş: bir gün kaçırınca seri bozulmaz (14 günde bir; para/reklam gerekmez).
- **Patron Asistanı**: kural tabanlı, "Neden?" açıklamalı, durumu değiştirmez (`engine/assistant.ts`, Ana ekran kartı).
- **Destek**: SSS, hata/öneri bildirimi (günde ≤10), kendi bildirim durumları, admin yanıt paneli.
- **Veri hakları**: `GET /v1/me/export` (JSON), `DELETE /v1/me` (onay metni; FK sorununda kişisel veri silinip hesap anonimleştirilir).
- **Bakım / sürüm**: `app_config`; bakımda oyuncu yazma istekleri 503 + mesaj (okuma/config açık); asgari sürüm altı "güncelleme gerekli" + gerekçe. Sunucuya ulaşılamazsa istemci oyunu engellemez.
- **Analitik (admin)**: D1/D7/D30 elde tutma (`user_days`), huni, net değer yüzdelikleri, ülke dağılımı, reklam durumları, pazar/savaş katılımı. Test hesapları hariç; <30 kullanıcıda oran **gösterilmez** ("yetersiz örneklem"); otomatik karar yok.
- **Operasyon sağlığı** `/admin/health` + `docs/OPERASYON.md` runbook.
- Admin HTML sekmeleri: Analitik, Sağlık, Hediye kodları, Geri bildirim, Bakım/Sürüm, Yöneticiler.

## Dürüst eksikler
- **2FA yok.** Parola sızarsa tek savunma rol sınırı ve denetim kaydı.
- Analitikte **gerçek kullanıcı verisi yok**: testlerde yalnız mantık doğrulandı. Crash oranı, gecikme, sunucu maliyeti, reklam geliri ölçülmüyor (ekranda "ölçülmüyor" yazar).
- `tutorial_done` / `first_business` telemetri uç noktası var, **istemci henüz göndermiyor** → huni bu iki sayıda 0 görünür.
- **Yedekleme/geri yükleme test edilmedi**; gerçek PostgreSQL üzerinde çalıştırılmadı (yalnız PGlite). Çok örnekli (multi-instance) cron kilidi yok.
- Bakım önbelleği 5 sn; çok örnekli kurulumda örnekler arası yayılım gecikmesi olabilir.
- Push: FCM sağlayıcısı yok (Aşama 11 notu geçerli); günlük giriş/görev hatırlatıcısı bu yüzden gönderilmez.
- Görev/başarı sayısı: 10 türetilmiş rozet + mevcut görevler var; yeni görev/başarı **eklenmedi**. Seri kurtarma yalnız ücretsiz "1 gün af".
- Hesap silmede sohbet mesajları vb. CASCADE ile gider; defter append-only tetikleyicisi silmeyi engellerse hesap anonimleştirilir (hangi yolun işlediği testte ayrıştırılmadı).
- İstemci bakım/güncelleme ekranı cihazda denenmedi (yalnız tsc + build).

## Tamamlama turu
- **2FA (TOTP, RFC 6238)** rollü yönetici hesapları için eklendi (migration 016, test vektörüyle doğrulandı). Önyükleme parolası 2FA'sızdır; üretimde yalnız ilk kurulumda kullan. Kurtarma kodu yok: telefonu kaybeden için başka bir super 2FA'yı sıfırlamalı (henüz sıfırlama ucu yok — manuel SQL).
- **İstemci telemetrisi** (tutorial_done, first_business) bağlandı; cihazda denenmedi.
- Aşama 3: admin 'Sektör marjları' ekranı.
