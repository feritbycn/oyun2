# 20 aşama · Aşama 2/20 — Sunucu otoritesi, merkezi ledger, zaman ve offline
Durum: **DEVAM EDİYOR** (altyapı hazır ve testli; mevcut akışlar yeni deftere henüz taşınmadı, yeni saat profili oyuna bağlanmadı).

## Yapılan (gerçek, testli)
- **Para politikası** `mobile-app/src/engine/money.ts`: kuruş tam sayı, tek yuvarlama kuralı (yarıdan yukarı, sıfırdan uzağa), baz puan ile tam sayı çarpım (BigInt), taşma reddi, `allocate` (toplam korunur, 2000 rastgele özellik testi).
- **Oyun takvimi** `calendar.ts`: `TIME_V1` (5 gerçek dk = 1 gün, mevcut kayıtlar için korunur) ve `TIME_V2` (30 gerçek dk = 1 gün; 30 gün = 1 ay = 15 gerçek saat; 360 gün = 1 yıl = 7,5 gerçek gün); dönem anahtarları; gerçek/oyun süre etiketleri; haftalık sınır Pazartesi 00:00 TR (sabit UTC+3); saat geri sarma koruması.
- **Çift taraflı finans defteri** (`server/migrations/025_fin_ledger.sql`, `server/src/fin.ts`): hesap tipleri (nakit, escrow, depozito, stok, ekipman, borç, alacak, kredi ana para, gelir, gider, özkaynak, sink), sahip tipleri (oyuncu/klan/satıcı/vergi/sistem), dengeli işlem zorunluluğu, pozitif/güvenli tam sayı tutar, idempotency anahtarı (eşzamanlı 4 çağrıda tek kayıt), `(kategori, kaynak, oyun dönemi)` benzersizliği (aynı kira/maaş iki kez tahsil edilmez), append-only (UPDATE/DELETE tetikleyici ile reddedilir), düzeltme yalnız ters kayıtla (tek sefer), reddedilen işlem log'u, mizan (`trialBalance`) bozulmayı yakalar.
- **Zamanlanmış iş kirası** `leased()` + `job_leases`: çok örnekli çalışmada iş tek örnekte koşar, çöken örnek kira dolunca devralınır, hata kaydedilir ve yeniden denenir; `index.ts` içindeki 4 zamanlanmış iş buna bağlandı.
- Testler: `mobile-app/tests/money_calendar.test.ts` (11), `server/test/fin.test.ts` (11). Sunucu 138/138, mobil 186/186.

## Zaten vardı (16 aşamalı turdan, yeniden doğrulandı)
Sunucu-otoriter komut kapısı, istemci toplamlarına güvenmeme, idempotency, offline 8 saat tavanı, `advanceTo`, iki cihaz/yinelenen komut testleri (`server/test/game.test.ts`).

## YAPILMADI / açık (Aşama 2 bu yüzden TAMAMLANDI değil)
1. Mevcut oyun akışları (satış, kira, maaş, kredi, pazar…) hâlâ eski `game_ledger` ve JS-double bakiyeyi kullanıyor; `fin_*` deftere **çift yazım/taşıma yapılmadı**. Bu, Aşama 3–5 ile birlikte kiracılığa geçişte yapılacak (dry-run + denge kapısıyla).
2. `TIME_V2` oyuna bağlanmadı (bayrak/migrasyon yok); tüm süre etiketleme UI'ı yapılmadı.
3. Accrual ↔ ödeme ayrımı yalnız defter şemasında hazır (`settlement_due`, kategori); motor tarafı Aşama 4'te.
4. Uzun yoklukta bildirim/dormancy, klan dormancy: yok.
5. Eşzamanlılık testleri PGlite (tek bağlantı) ile; gerçek PostgreSQL satır kilidi altında denenmedi.
6. `ALTER` ile hesap-bazlı satır kilidi yok; harcama yarışı eski `game_state.version` iyimser kilidiyle korunuyor.
