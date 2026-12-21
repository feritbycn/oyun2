# 20 aşama · Aşama 8/20 — Personel, sınırsız ölçek, vardiya, hata, maaş
Durum: **DEVAM EDİYOR** (motor, sunucu komutları ve toplu yönetim paneli testli; sigorta, bireysel yetenek/izin, sendika-dışı detaylar ve gerçek darboğaz zinciri eksik).

## Yapılan (testli; mobil 247+, sunucu 153)
- **Toplu personel (`engine/workforce.ts`)**: 17 rol (sektör grubuna göre listelenir), kohort = (rol, yıldız, seviye, adet). 5000 işçi birkaç satırdır (performans testi: 200 işletme × 5000 işçi, 1 gün < 150 ms).
- **Toplu işe alım/çıkarma/eğitim**: 1/10/50/100/200/1000/5000/özel. **Oyun içi tavan yok** (komut başına 100.000 = sunucu kaynak koruması). Ücret = işe alım bedeli × rol × adet, yalnız serbest nakitle (proje fonu harcanamaz).
- **Darboğaz modeli**: istasyon = (eski personel kapasitesi + makine başına 4) × vardiya çarpanı (1 / 1.6 / 2.1). İstasyonu aşan kişi çıktı üretmez (100, 200, 1000, 5000 işçide gelir aynı; maaş artar → kâr düşer). Yönetim kapsamı = max(12, kapasite) + amir×25 + yönetici×40; aşılınca verim √(kapsam/kadro). Fazla personel uyarısı + öneri (vardiya, makine/hat, amir). Boşta personel memnuniyeti artırmaz (exploit kapatıldı).
- **İş gücü birimi** = Σ kişi × yetkinlik(yıldız, seviye) × rol verimi × yorgunluk × moral × koordinasyon (ekranda gösterilir).
- **Maaş**: günlük tahakkuk (ciro düşse de ödenir; işe giriş/çıkışta gün bazlı orantı kendiliğinden); rol, yıldız, seviye ve vardiya (+%10 / +%25) çarpanları; aylık toplam ve sonraki ödeme günü önizlemesi.
- **Hata riski**: 1★ %10, 2★ %6, 3★ %3, 4★ %1, 5★ %0,2 (eğitimle azalır, vardiya yorgunluğu/aşırı yük/arızalı ekipman artırır). Günlük hata sayısı (işletme, gün) tohumuyla deterministik (yeniden açınca reroll yok), günde tek sefer işlenir (`errDay` ile idempotent; iki kez düşme yok). 5 tür (yanlış ürün/paket, eksik ücret, gecikme, hasar); kayıp bilet × tür × %8, tek kayıt olarak nakitten ve gelir tablosundan (opex) düşer, işletmenin `err` kaydına türüyle yazılır.
- **Sunucu**: `bulkHire`, `bulkFire`, `setShifts`, `trainCohort` (zod sınırları).
- **Arayüz**: Personel ekranında "Toplu yönetim" paneli (özet, uyarılar, vardiya, dağılım, toplu işlemler).
- **Testler**: `tests/stage8_20.test.ts` (17), `server/test/workforce.test.ts`; eski ekonomi testleri (marj/ilk gün kârı) korundu — normal oyuncuda etkin kadro = kadro.

## YAPILMADI / açık (dürüst)
1. **Sigorta/işveren payı**: modellenmedi (maaş + eğitim var, sigorta yok).
2. **Hata kaydı sipariş/yorum kaynağına bağlı değil**: sipariş sistemi Aşama 9, yorumlar Aşama 10'da. Şimdilik kaynak = işletme + gün; fırsat sayısı = günlük ciro / bilet. "100 TL ürün 50 TL tahsil" örneği için yetkili sipariş satırı yok; kayıp tek bir şeffaf gider kaydıdır.
3. **Çıktı formülü (min(labor, machine, stock, storage, quality, dispatch)) tam uygulanmadı**: yalnız iş gücü/istasyon/koordinasyon etkin kadro üzerinden gelire giriyor; stok ve depo darboğazı personel panelinde değil (Aşama 7 paneli ve fabrika Aşama 12).
4. İzin/yorgunluk **kişi bazında** yok (vardiya bazlı sabit yorgunluk); bireysel terfi/ücret farkı yalnız eski bireysel kadroda (eğitim seviyesi). Başlangıç aylık maaşları şartnamedeki 4.000…20.000 TL değil, mevcut katsayı (1★ 4.000 × şehir/sektör; 5★ ≈ 2,8×). 
5. Kohortta eğitim kohortun tamamını aynı anda yükseltir (kısmi eğitim yok). Terfi/yıldız yükseltme yok.
6. Otomasyon rolü (robot) ve ücretli otomasyon yok. Boşta personel için kira/maaş zaten tahakkuk eder.
7. Telefonda denenmedi.
