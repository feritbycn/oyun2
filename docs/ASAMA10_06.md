# Aşama 6/10 — Finans merkezi ve bildirim merkezi

Durum: **DEVAM EDİYOR** (motor+sunucu+arayüz+test hazır; cihazda denenmedi; gerçek push BAĞLI DEĞİL).

## Finans Merkezim (`ui/finance_ui.tsx`, `engine/finance.ts`)
- Günlük / aylık (30 gün) / yıllık (360 gün) gelir ve gider özeti, kategori çubukları.
- Kategoriler: işletme geliri, işletme giderleri, maaşlar, kredi taksitleri, ev aylık giderleri, emlak vergisi, konut sigortası, araç aylık giderleri, trafik sigortası, kasko, taşıt vergisi, garaj işletme, gider borcu ödemesi.
- İşlem satırı: ad, tutar, oyun günü, ilgili varlık, önceki/sonraki bakiye, durum (ödendi / bekliyor / gecikti), işlem numarası (EV-n, BK-gün-sıra, IS-gün-G|M|O; oyuncu içinde benzersiz).
- Ödeme takvimi: sıradaki aylık ve yıllık vadeler (tutarlar gider fonksiyonlarından), gecikmiş borç uyarısı ve "Evler ve araçlar'da öde" bağlantısı.
- **Dürüstlük sınırları:** veri yalnız gerçekten kaydedilenlerden gelir. Önceki/sonraki bakiye yalnız ev/araç/garaj ödemelerinde kayıtlıdır (işletme satırları gün toplamıdır, bakiyesi "kayıtlı değil" yazar). İşletme defteri 400 oyun günüyle sınırlıdır (önceden 120); kredi günlüğü 80 kayıttır; kısmi dönem ekranda belirtilir. Kira ayrı kalem olarak kayıtlı değildir (işletme giderine dahildir).
- Ev/araç yıllık ödemeleri artık kalem kalem (kasko, trafik sigortası, MTV, emlak vergisi, konut sigortası) kayda geçer.

## Bildirim merkezi
- Üst menüde 🔔 zil + okunmamış sayısı. Sunucu bağlıysa sunucu sayısı (60 sn), değilse yerel sayı.
- Pencere: kategori filtresi, hepsini okundu yap, tek tek okundu, "Daha eski" (sayfalama = geçmiş). Bildirime dokununca ilgili ekran açılır: estate → Evler ve araçlar, finance → Finans merkezi, bank/guarantee → Banka, staff/rent/stock/... → ilgili sekme.
- Sunucu olayları (uygulama kapalıyken de birikir, 15 dk tarama, dedup): yıllık ödemeler ("Kasko ödendi", "Konut sigortası ödendi"), garaj genişletmesi tamamlandı, ev/araç gider borcu, maaşlar ödendi (N çalışan), mevcut kira/borç/stok olayları.
- Sunucu yoksa: **yerel bildirimler** (yalnız kayıtlı durumdan türetilir: borç, yaklaşan vade, son tahsilatlar, garaj süreci). Telefon kapalıyken birikmez; ekranda açıkça "yerel" yazar.
- **Firebase/FCM:** sunucu göndericisi yazıldı (`server/src/fcm.ts`, FCM HTTP v1, OAuth JWT, geçersiz token temizliği, 60 sn'lik iş). `FCM_ENABLED=1` + `FCM_SA_JSON` yoksa HİÇBİR ŞEY gönderilmez, kuyruk `no_provider` kalır (test edildi). **Gerçek FCM ile denenmedi** (hesap/anahtar yok). **İstemci tarafı bağlı değil**: Capacitor push eklentisi ve `google-services.json` eklenmedi; `GET /v1/push/status` `client_wired:false` döner.
- Eksik: "kira 3 oyun gününde" bildirimi mevcut kira sistemindeki bildirimlere dayanır (bu aşamada değiştirilmedi).

Testler: `tests/g06_finans.test.ts` (5), `server/test/fin_notify.test.ts` (2), g05/estatecosts güncellendi.
