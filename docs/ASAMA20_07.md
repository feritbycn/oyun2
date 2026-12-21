# 20 aşama · Aşama 7/20 — Sektörler, stok, hammadde, ekipman
Durum: **DEVAM EDİYOR** (motor + sunucu komutları + temel ekran testli; şartnamenin "stok olmadan satış yok" kuralı perakende/hizmet sektörlerinde UYGULANMADI).

## Yapılan (testli; mobil 230/230, sunucu 152/152)
- **Sektörler**: 55 → **70**. Eklenen 15: çiğ köfte, balıkçı, dondurmacı, lokanta, butik, beyaz eşya, pansiyon, mobilya fabrikası, otomotiv parça fabrikası, ambalaj fabrikası, elektronik üretim, depo, kargo, ofis/B2B, holding. Ciro/gider motorla kalibre edildi (`tools/gen_sectors2.test.ts` → `sectors3.gen.ts`; asgari kadroda net > 0 testli). Mevcut sektörler silinmedi/değişmedi. Spesifikasyondaki 49 sektörün tamamı mevcut (test).
- **Tarifler**: +4 (mobilya, ambalaj, elektronik montaj, oto parça) ve 6 yeni ürün; tarif girdi/çıktı değer oranı testi (1.0–1.4) geçiyor.
- **Tedarik (`engine/supply.ts`)**: 3 NPC tedarikçi (standart / ucuz-gecikmeli-C kalite / premium-A kalite). Ödeme sipariş anında, depo girişi teslimde (lot + kalite derecesi). Yoldaki sipariş depo kapasitesini ayırır. Kalite derecesi üretim verimini etkiler (A>B>C testli). Gecikme deterministik.
- **Otomatik sipariş**: ürün başına eşik+miktar; yalnız serbest nakitle (proje fonu/kefil escrow hariç); yapılamazsa uyarı kaydı, stok negatife düşmez.
- **Uyarılar/ekran verisi**: eksik malzeme, otomatik sipariş hatası, arızalı ekipman, yarın bozulacak lot; stok görünümü (miktar, ağırlıklı birim maliyet, lot yaşı, rezerve, yolda).
- **Bozulma**: bozulan lot ayrı `waste` kaydına yazılır (adet + maliyet değeri), COGS/kâr hesabına karışmaz. Aynı ürünün raf ömrü sabit olduğundan FIFO = FEFO.
- **Ekipman**: 17 model (mutfak/perakende/sanayi; derece A/B/C, seviye, fiyat, enerji, bakım, hız, ek üretim yuvası, ömür). Alım tek sefer nakit capex. Günlük bakım+enerji nakit gider olarak gelir tablosuna (opex) yazılır. **Tek yöntem**: amortisman yalnız doğrusal defter değeri (nakit gideri değil) → çift sayım yok. Aşınma, bakım ödenmezse 3×; arıza olasılığı durum/ömürle artar; arıza = duruş (yuva/hız verilmez) + onarım ücreti; genel bakım, satış (%40 defter), ömür dolunca değiştirme.
- **Sunucu**: `orderGoods`, `setReorder`, `buyEquip`, `sellEquip`, `overhaulEquip` komutları (zod şeması, idempotent). Proje fonuyla harcanamaz (serbest nakit).
- **Arayüz**: işletme ekranında her sektör için "Tedarik · ekipman · depo" paneli (sipariş, eşik, uyarılar, ekipman kurma/bakım/satma).
- **Testler**: `tests/stage7_20.test.ts` (18, rastgele işlem dizisi değişmez testi dâhil), `server/test/supply.test.ts`.

## YAPILMADI / açık (dürüst)
1. **"Stok olmadan satış yok" yalnız üretim zincirinde geçerli.** Perakende/hizmet sektörleri hâlâ soyut ciro üretir; yeni sektörlerin (lokanta, butik vb.) tarifi/BOM'u yok, yalnız küçük "tüketim" girişleri (lokanta, köfte, butik, mobilya mağazası) opex tasarrufu verir. Bu, ekonomi simülasyonunu yeniden kurmayı gerektirir; Aşama 9–12 ile birlikte ele alınmalı.
2. Lot **son kullanma tarihi** ürün başına sabit raf ömrüdür; kaliteye/sevkiyata göre değişmez. Sevkiyatta lotun kalite derecesi kaybolur (B sayılır).
3. Tedarikçi **sözleşmesi** (kilitli fiyat/miktar), alternatif tedarikçi otomatik geçişi, oyuncu-üretici tedarikçi (toptancı oyuncu), fiyat dalgalanma ayarı admin'den yok.
4. Eski "ekipman seviyesi 0–5" sistemi (gelir +%5) **ayrı** kaldı; yeni ekipman modelleri onunla birleştirilmedi. Ekipman gelir (talep) etkisi yok; yalnız üretim yuvası/hız.
5. Ekipman giderleri %25 marj tavanının DIŞINDADIR (yalnız kârı azaltır, tavanı aşmaz). Ayrı gider kalemi olarak gelir/gider ekranında gösterilmiyor (opex içinde).
6. Fabrika hat/vardiya/personel rolleri (forklift/paketleme/depo görevlisi) yalnız ekipman olarak var; personel rolü tabanlı kapasite Aşama 8/12.
7. Sektör bazlı **ülke/şehir talebi** ve kapasite tabloları mevcut genel şehir çarpanlarıyla; yeni sektörlere özel yok. Yeni sektörlerin görsel/ikonu yok.
8. Telefonda denenmedi; yeni panel yalnız derlendi/ tip kontrolünden geçti.
