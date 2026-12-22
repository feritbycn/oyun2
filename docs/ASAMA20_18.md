# AŞAMA 18/20 — Sohbet, arkadaşlık ve bildirimler

**Durum: DEVAM EDİYOR.** Sohbet (global/ülke/klan/arkadaş), engelleme, şikâyet, susturma+itiraz, çeviri, arkadaşlık ve push kuyruğu önceki fazlardan vardı. Bu aşamada eksik olan **sunucu bildirim merkezi** yazıldı.

## Yapılanlar
- `notify.ts` + migration `031`: bildirimler kategori/başlık/gövde/derin bağlantı (`patronlar://<ekran>[/<id>]`)/`dedup` ile saklanır; (kullanıcı, dedup) tekrarı eklenmez; kapalı kategori kutuya düşmez; işlemsel olaylar uygulama kapalıyken de birikir.
- API: `GET /v1/notifications` (kategori/okunmamış filtresi, sayfalama, okunmamış sayısı), `POST /v1/notifications/read` (yalnız kendi bildirimleri).
- Push: mevcut `enqueuePush` kullanılır (tercih, sessiz saat, dedup; token yoksa gönderilmez, FCM yoksa `no_provider`). Pazarlama bildirimi üretilmez.
- Olay kancaları: kira ödenemedi, kira zam bildirimi, kefillik isteği, klan harcama onayı (diğer yetkililere), haftalık sıralama ödülü, klan savaşı ödülü. Zamanlanmış `scanEvents` işi (15 dk): ödenmemiş yükümlülük, gecikmiş kredi taksiti, tükenen stok (günlük tekrar korumalı, test hesapları hariç).
- UI: Profil sekmesinde "Bildirimler" kartı (kategori çipleri, okundu, hedef ekran etiketi).
- Testler: `server/test/notify.test.ts` (4) + kefil ve klan onayı bildirimi doğrulamaları.

## Açıklar
- **Gerçek push yok:** FCM/APNs bağlı değil, cihaz token'ı alımı istemcide bağlanmadı; "uygulama kapalıyken gerçek bildirim" cihazda test edilmedi (BLOKE: Firebase hesabı).
- Derin bağlantı yalnız etiket olarak gösteriliyor; dokununca ilgili ekranı açan yönlendirme yok.
- Kapsanmayan olay kategorileri (üretim bitti, sipariş/teslimat, müşteri yorumu, işgücü darboğazı, yükseltme tamamlandı, sponsor başlangıç/bitiş, bağış, kefil vadesi/temerrüt/serbest bırakma, maaş vadesi) için sunucu kancası yok; bu olaylar istemci durumunda hesaplanıyor ve eski yerel (cihaz içi) bildirimlerle sınırlı.
- Sohbet için bu aşamada yeni iş yok: gerçek zamanlılık WebSocket ile var, çeviri istemci "çevir" düğmesi/önbellek/yedek önceki testlerle sınırlı; sohbet kısıtlayıcı filtreleri (dolandırıcılık/kişisel bilgi/taklit) basit kural tabanlı; çocuk/yaş denetimi yok; moderasyon saklama/silme süreleri yapılandırılabilir değil; geçen hafta rozeti sohbette gösterilmiyor.
- Arkadaş davet kodu ve "son görülme" gizliliği için ayrı bir uç yok (A13 profil gizliliği çalışıyor).
