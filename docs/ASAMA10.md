
## Tamamlama 11: halka arz ve oyuncu hissesi
- `server/migrations/024_ipo.sql`, `company.ts`: kurucu, ortak şirket kâr payını %1'lik lotlarla (en çok %49) satar. %1 fiyatı işletme değerinin %1'inin %60–160'ı bandında olmalı.
- Kişi başı en çok %10, en çok 20 pay sahibi, kurucu kendi arzından alamaz, idempotency anahtarı, %5 komisyon yok edilir; para yaratılmaz.
- İkincil devir: pay sahibi payını aynı bantta satar; satıcının biriken temettüsü önce ona ödenir. İşlem `market_trades` (kind 'hisse') içine yazılır, çift yönlü yoğunlaşma kontrolü bunu görür.
- Test: `server/test/company.test.ts` (127/127 sunucu testi). Arayüz: `IpoPanel` (Sosyal > Ortaklık), telefonda denenmedi.
- Hâlâ yok: vitrin, prestij kademesi, kargo ve araç/ekipman satışı, gerçek piyasa fiyatı oluşumu (fiyat bantlı).
