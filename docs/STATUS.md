# Durum Raporu

Bu rapor, 64 maddelik şartnameye göre **neyin yazıldığını, neyin doğrulandığını ve neyin yapılmadığını** dürüstçe listeler.

## Doğrulama durumu

| Parça | Durum |
|---|---|
| Sunucu (`server/`) | **Test edildi:** 12 otomatik test geçti (gömülü PostgreSQL, gerçek migration'larla). TypeScript derlemesi temiz. |
| Veritabanı şeması | **Test edildi:** iki migration gerçek PostgreSQL motorunda çalıştı; klan tek-lider ve negatif kasa kısıtları denendi. |
| GDScript kodu | **Yalnızca statik denetim:** `gdtoolkit` ayrıştırıcısı ve GDScript statik çözümleyici hata bulmadı. **Godot'da hiç çalıştırılmadı.** |
| GitHub Actions hattı | YAML geçerli. **Hiç çalıştırılmadı** (bu ortamda GitHub Actions ve Godot indirme erişimi yok). |
| APK | **Derlenmedi, telefonda denenmedi.** |
| Görsel kalite | **Görülmedi.** Karakterin yönü, balta konumu, ölçekler tahminle ayarlandı; ilk denemede ince ayar gerekebilir. |

İlk derlemede muhtemel ayar noktaları: `models.gd` içinde `FORWARD_YAW` (karakter ters dönüyorsa `PI`),
`actor_rig.gd` içinde balta konumu/dönüşü, `main.gd` içinde `CAM_OFFSET` (kamera mesafesi).

## Aşama durumu

| Aşama | Durum |
|---|---|
| 1 – 3B çekirdek | **Yazıldı** (doğrulanmadı): karakter, joystick, orman, kesme, taşıma, satış, fiziksel para, alan açma, kayıt |
| 2 – İşçiler, araçlar, fabrikalar | **Kısmen:** oduncu işçi yapay zekâsı var. Kereste fabrikası, mobilya, forklift/kamyon sürüş, üretim bantları, işletme müdürü **yok** |
| 3 – Sunucu, hesap, ekonomi, liglere sıralama | **Kısmen:** sunucu API'si (misafir hesap, ilerleme, idempotent işlem defteri, hız tabanlı hile işareti, genel sıralama) ve istemci katmanı var. İstemci henüz sıralama ekranı göstermiyor; ekonomi sunucuda **simüle edilmiyor** (istemci raporuna güvenip makullük denetliyor) |
| 4 – Arkadaş, sohbet, transfer | **Yok** (yalnızca veritabanı şeması) |
| 5-7 – Klan, klan savaşları | **Yok** (yalnızca şema) |
| 8 – Ortak şirket, ortak harita, mini oyun, bölge, mega proje | **Yok** (yalnızca şema bir kısmı için) |
| 9 – Yeni sektörler, reklam, satın alma, gelişmiş panel, asistan | **Yok.** Panelde oyuncu, şüpheli hesap, denge, denetim kaydı var |
| 10 – Performans/güvenlik/cihaz testleri | **Yapılmadı** |

## Şartname maddeleri (özet)

**Tamam (kod yazıldı, çalıştırılmadı):** Android ARM64 / GitHub derleme, Türkçe varsayılan + İngilizce, grafik kalitesi (düşük-ultra), 30/60 FPS,
dikey düzen, dinamik joystick, çarpışma, otomatik kesme/taşıma/bırakma, fiziksel para desteleri (MultiMesh), para yatırarak alan açma
(kalıcı, parça parça, ön izleme), oduncu işçi, müşteriler, geliştirmeler, servet ve lig hesabı (15 lig, yerel), gün/gece, yağmur,
yerel kayıt, nesne havuzu benzeri toplu çizim, otomatik kullanıcı kimliği.

**Sunucuda tamam (testli):** misafir hesap, JWT, tekrar gönderim koruması, gelir hızı denetimi, yasaklama, denge yönetimi, denetim kaydı, genel sıralama (yalnızca doğrulanmış servet).

**Yapılmadı:** 30 sektör (yalnızca odunculuk), tedarik zinciri, arz-talep fiyatları, çevrimdışı kazanç, İttifak Altını / Elmas,
sıralama ekranları (genel/bireysel/klan), Google girişi, arkadaşlık, sohbet, para transferi, klanların tamamı, ortak şirket, mini oyunlar,
bölge savaşları, mega projeler, asistan, günlük/haftalık görevler, başarılar, haber merkezi, bildirimler, reklamlar (AdMob), uygulama içi satın alma,
iki aşamalı doğrulama ve rol bazlı yönetim yetkisi, kamyon/forklift gibi **sürülebilir** araçlar (yalnızca dekor amaçlı, tekerlekleri dönen teslimat aracı var).

## Bilinen sınırlar

- **Güvenlik:** İstemci tarafı kayıt dosyası yalnızca basit bir özetle korunur. Gerçek hile önleme sunucu tarafı ekonomiyle (Aşama 3 devamı) gelecek.
- **Yol bulma:** İşçiler düz hatta yürür, engele takılırsa yan yön dener; gerçek navigasyon ağı yok.
- **Para destesi:** Hazır CC0 model bulunamadığı için kodla üretilmiş yeşil deste.
- **Modeller:** Kenney/Quaternius CC0 stilize low-poly. "Ultra gerçekçi" değildir; mobil performans için tercih edildi.
- **Sunucu lisans/tutarlılık:** Redis henüz kullanılmıyor; WebSocket sohbet henüz yok.
