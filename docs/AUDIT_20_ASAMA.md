# Aşama 1/20 — Mevcut kod denetimi, ekonomi açıkları, migrasyon planı ve baseline

Tarih: 21.12.2026 · Dal: `feature/20-asama-gelistirme` (başlangıç: `b91e92a`, 16 aşamalı turun sonu) · Şartname: `docs/SARTNAME_20_ASAMA.txt`
Bu belge kod değiştirmez; ölçüm `mobile-app/tests/audit20.test.ts` ile HEAD'deki gerçek motorda alınmıştır.

## 1. Envanter (var olanlar korunur)
- İstemci: React + TS + Vite + Capacitor 7, saf-TS motor `mobile-app/src/engine/` (sunucu ile paylaşılır). 55 sektör, 81 il, banka/kredi, klan, sohbet, haftalık sıralama, pazar, reklam/sponsor, üretim, marka/holding, franchise, admin HTML paneli.
- Sunucu: Fastify 5 + PostgreSQL/PGlite, 24 migration, sunucu-otoriter komut kapısı (`/v1/game/cmd`), idempotency anahtarlı, append-only `game_ledger`.
- Mevcut testler: sunucu 127, mobil 175 (bu belgenin testi dahil); CI yeşil.

## 2. Şartname 01.2 bulguları — güncel HEAD'de doğrulama
| Bulgu (eski kaynak) | Güncel HEAD sonucu | Kanıt |
|---|---|---|
| Kredi brüt varlıktan hızlı büyüyor | **Kısmen doğru.** `creditLimit` = max(başlangıç, `worthShare × (nakit+işletme değeri+mevduat)` + aylık net katkısı) × skor; seviye tavanı `5000×sv^2.2` altında. Borç/özkaynak ayrımı yok, ödünç para ve işletme değeri girdide. | `bankops.ts` `creditLimit` |
| Hesabın bir kısmı istemcide | **Düzeltildi (16 aşamalı tur).** Komutlar sunucuda doğrulanıyor; istemci yalnız komut yollar. Kalan: `tick` tahmini gösterim için istemcide, otorite sunucuda (`advanceTo`). | `server/src/game.ts` |
| Bonus/günlük ödüller işletme ölçeğine bağlı | **Doğrulanmadı / kısmen.** Günlük giriş ödülü sabit tablo; reklam boost'u net kârı katlar (ölçeğe bağlı). Şartname 04.4/19.4 ile çelişir → Aşama 4/19'da ele alınacak. | `economy.ts` `adBoost` |
| Kredi erken kapama cooldown'u kayboluyor | **Doğrulanmadı.** Cooldown var ama 7 OYUN günü (= 35 gerçek dk). Şartname: min 24 GERÇEK saat, kalıcı ledger. **Uyumsuz.** | `LOAN_COOLDOWN_DAYS=7`, `CONFIG.dayRealSec=300` |
| Ücret/ciro farklı zamanlarda işleniyor | **Kısmen.** Gider/ciro `expenseBreakdown` ile aynı çağrıda ayrışıyor; ancak accrual vs ödenen nakit ayrımı, fatura/dönem benzersizliği yok. Aşama 2/4. | `economy.ts` |

## 3. Yeni şartnameyle ÇELİŞEN mevcut davranışlar (ölçülmüş)
| Konu | Mevcut | Yeni şartname | Aşama |
|---|---|---|---|
| Net marj üst sınırı | Tam kadroda en yüksek sektör net marjı **%66,1** (16 aşamalı tur %15–70 aralığını hedefliyordu) | **Tam %25 sert üst sınır**, denge katkısı ile | 4 |
| İşletme edinme | Satın alma (örn. bakkal 4.628 TL, değer 3.934); mülk sahipliği var | Tüm ticari mekân **kiralık**; satın alma yok | 3 |
| Oyun saati | 5 gerçek dk = 1 oyun günü (`dayRealSec=300`) | 30 gerçek dk = 1 gün, 30 gün = 1 ay, 360 gün = 1 yıl | 2 |
| Yeni oyuncu kredisi | Seviye 1'de 5.000 TL limit | Seviye 1–4 kapalı; sv5 + işletme + gelir geçmişi, ilk 10k | 5 |
| Para tipi | JS double, 2 ondalık | integer en küçük birim / decimal | 2 |
| Defter | Tek taraflı append-only `game_ledger` | Çift taraflı, dengeli, hesap tipli ledger | 2 |
| Kefil/teminat | Yok | Onaylı kefil + nakit escrow | 5 |
| Sektör sayısı | 55 (hedef ≥45: **karşılandı**; ancak tarif/BOM, lot/FEFO, ekipman, işçi rolleri yok) | veri tabanlı recipe/BOM | 7 |
| Personel | Tek tek işçi, düşük tavanlar | Kohort toplulaştırma, tavan yok | 8 |
| Online sipariş / kurye / yorum | Yok | Aşama 9/10 | 9–10 |
| Ev/araç/koleksiyon | Mevcut `life.ts` basit lüks/mülk sistemi, 79 sprite yok | 10 ev, 10 araç ailesi×4, 79 PNG | 13–14 |
| Mevcut klan işletmesi | Yok (klan hazinesi, ortak şirket, harcama var) | Klan kiralık işletme/ortak mülk | 15 |

## 4. Migrasyon planı (sahiplik → kiracılık; gerçek özsermayeyi koru)
Prensip: **hiçbir oyuncu kaydı silinmez, hiçbir bakiye haksızca sıfırlanmaz, ceza/teminat geriye dönük dayatılmaz.**
1. `lease_migration_v1` tablosu (tek seferlik, şeffaf): her işletme için `eski_deger`, `eski_mulk_payi`, `yeni_depozito`, `yeni_kira`, `nakit_farki`, `uygulandi_mi`.
2. Dönüşüm denklemi (özsermaye korunur, çift nakit yok): eski işletme değeri `V = ekipman/stock değeri (E) + mülk payı (P)`. Yeni modelde E işletme hakkı olarak kalır; P kaldırılır ve **P kadar nakit iadesi** oyuncuya yapılır, bunun `D` kadarı kilitli depozito olarak ayrılır (ayrışan varlık/borç/depozito). Net özsermaye `Δ = 0` olmalıdır (testle).
3. Eski krediler: mevcut sözleşme koşulları aynen; yeni politika yalnız yeni sözleşmelere.
4. Staging raporu: dry-run modu her oyuncu için önce/sonra net servet farkını listeler; fark ≠ 0 ise uygulanmaz (kalite kapısı). Geri alma: migrasyon öncesi `game_state` anlık görüntüsü `game_state_backup_v1`.
5. Dalga: feature flag `lease_model` (admin ayarı), önce test hesaplar, sonra %5/%25/%100.
6. Saat profili değişimi (5 dk → 30 dk/gün): oyun içi tüm zamanlayıcılar (kira, maaş, borç, üretim) aynı saat eşlemesinden geçer; geçişte oyuncuya etki raporu gösterilir ve bir kez kontrollü uygulanır.

## 5. Baseline (HEAD, ölçüm)
`AUDIT20 {"baslangicNakit":10000,"dayRealSec":300,"sektorSayisi":55,"kredi_yeni":5000,"satinAlmaBedeli":4628,"isletmeDegeri":3934,"mulkSahipligi":true,"seviye":13,"kredi_seviye":26900,"krediCooldownOyunGunu":7,"enYuksekNetMarj":0.661}`
- 7/30/90 gerçek gün simülasyonu: `docs/ECONOMY_SIM.md` (16 aşamalı turun Aşama 3 dönemine ait). **Yeni HEAD için yeniden üretilmedi**; yeni ekonomi (kira/%25/saat) gelmeden anlamlı olmaz → Aşama 20'de.
- Offline: 8 gerçek saat tavanı `advanceTo` testli. 1000+ işçi: **ölçülmedi** (yok).

## 6. Varlık envanteri (zip, doğrulanmış)
79 şeffaf PNG, toplam ≈13 MB: 40 araç (10 aile × 4), 10 ev, 8 kiralık iş yeri, 5 kurye motoru, 8 üretim/depo/lojistik, 8 ekipman/malzeme. Katalog: `docs/assets20/asset_manifest.json` (kimlik, aile, seviye, örnek fiyat, piksel, alpha). **Henüz uygulamaya bağlanmadı**; APK şişmemesi için WebP önizleme + orijinal PNG'ler uygulama dışında tutulacak (Aşama 19.2).

## 7. Aşama 1 kararı
Kabul ölçütleri: repo denetimi ✔, migrasyon planı ✔, baseline raporu ✔ (7/30/90 yenilemesi bilinen eksik), çalışan test/build ✔, oyuncu kaydı silinmedi ✔.
