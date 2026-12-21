# 20 aşama · Aşama 12/20 — Üretim tesisi, ölçeklenebilir fabrika, lojistik
Durum: **DEVAM EDİYOR** (hatlar, işgücü darboğazı, fire/lot/geri çağırma, kendi kamyon filosu, fabrika paneli testli; oyuncular arası toptan pazar/ihale/escrow, fabrika asset görselleri ve holding konsolidasyonu yapılmadı).

## Yapılan (testli)
- **Üretim hatları** (`engine/factory.ts`): üretim sektörlerinde hat kurulur (sermaye gideri, 7 gün kurulum). Hat = +4 eşzamanlı parti ve +100 işçi istasyonu. Hat sayısı ≤ seviye/5 (en çok 12). Tesis seviyesi hat sayısından: Atölye (1) → Orta fabrika (3) → Büyük fabrika (6) → Otomasyon mega fabrika (10). Hat başına enerji+bakım günlük nakit gider (`factoryStep`, ledger gideri).
- **İşgücü darboğazı**: üretim süresi `laborFactor` ile uzar (verimli işgücü / (20 × eşzamanlı parti), alt sınır 0.2). 1000 işçi için 10 hat ve vardiya amiri gerekir (koordinasyon, Aşama 8); işçi fazlası hızı artırmaz, yalnız maaş yükü olur. Hatsız işletmede eski davranış aynen sürer.
- **Fire/kalite**: temel %3; kalite kontrol çalışanı kapsamı fireyi %60'a kadar azaltır; hata oranı artırır. Fire stoğa girmez, fire kaydına yazılır.
- **Lot izlenebilirliği**: her üretim işi bir lot kodu (ref) alır; kod sevkiyatta ve hedef depoda korunur (kalite derecesi de artık sevkte korunuyor). **Geri çağırma** tüm işletmelerdeki ve yoldaki o lotu imha eder; satılmış/tüketilmiş miktar geri alınmaz.
- **İç transfer** maliyetle yapılır, gelir yazılmaz (çift ciro testi).
- **Kendi filosu**: panelvan/kamyon/tır; şoför rolü şart (yeni "Şoför" rolü, 18 rol), kapasite (kg), aynı araç gidiş-dönüş bitene kadar tek rotada, sefer başı yakıt, her seferde aşınma; bakım %40 altında sevk yok; araç satışı duruma göre. Taşıyıcı (carrier) tarifesi (`shipGoods`) ayrıca duruyor.
- **Fabrika raporu**: saat/gün/ay üretim, doluluk, işgücü/gereken, fire, hat/maaş gideri, "neden yavaş?" ve öneriler (işçi, amir, hat, kalite), 100/200/1000 işçi kapasite tablosu, toplu işçi/amir/kalite alımı. UI: `ui/factory_ui.tsx`.
- Sunucu komutları: addLine, recallLot, buyTruck, serviceTruck, sellTruck, dispatch (şema yalnız kimlik/adet; maliyet istemciden gelmez). Migration yok; yeni alanlar opsiyonel.
- Testler: `stage12_20.test.ts` (16), `server/test/factory.test.ts` (3). %25 net marj testi fabrikada ledger formülüyle doğrulandı.

## YAPILMADI / açık (dürüst)
1. **Oyuncular arası toptan pazar** (katalog, fiyat bandı, ihale, escrow/iade/uyuşmazlık, karşılıklı ticaret/fraud incelemesi) yok; yalnız NPC tedarikçi/alıcı ve mevcut teklif sistemi.
2. **Kira sistemiyle tesis seviyesi bağı yok**: hat sınırı işletme seviyesinden geliyor; fabrika kiralık premise katmanları (depozito/ruhsat/sigorta/çevre izni) ayrı modellenmedi, tesis kira bedeli Aşama 3'teki genel kiraya bağlı.
3. **Sipariş bazlı / stok bazlı otomatik üretim planı, vardiya/batch planlayıcı, hat kuyruğu** yok; üretim emri elle verilir. Makine bakım/QA ayrı bir hat bazlı model değil (Aşama 7 ekipmanı + fire oranı).
4. **Sigorta, çevre/ruhsat gideri**, fabrika asset görselleri (4 seviye + depo/lojistik sprite'ları) arayüze bağlanmadı.
5. **Taşıyıcı/rota seçimi ve toplu (bulk) tedarik yönlendirmesi** yalnız mevcut carrier tarifesi; rota optimizasyonu, aynı araçla çok duraklı sevk yok. B2B araç, Aşama 9 son-kilometre kuryesinden ayrı ama kurye ile entegre değil.
6. **Holding konsolide fabrika raporu** yok.
7. Offline kapağı (8 saat) aynen geçerli; hat kurulumu/kamyon dönüşü gerçek zamana değil oyun gününe (V1 saat) bağlı.
8. Telefonda/APK'da denenmedi.
