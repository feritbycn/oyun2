# 20 aşama · Aşama 11/20 — Bayilik, kendi marka, marka geliştirme, holding
Durum: **DEVAM EDİYOR** (kurgusal firma bayiliği, kendi marka şartları, devir, muhafazakâr değerleme testli; oyuncular arası katalog/SLA/asgari stok, tedarik zinciriyle kendi bayine satış ve holding konsolidasyonu bu aşamada yapılmadı).

## Yapılan (testli)
- **Bayilik kataloğu** (`engine/bayi.ts`): 8 KURGUSAL firma (gerçek marka/logo yok). Giriş ücreti, brüt ciro royalty'si (%3–6), tedarik indirimi, tanınırlık talep artışı, asgari kalite, süre, SLA bilgisi. Katalog sunucu/istemci aynı koddan gelir.
- **Sözleşme**: sektör eşleşmesi, işletme seviyesi sınırı (küçük işletme), markalı/franchise/ortak/holding işletmesi bayi olamaz, kadro tam olmalı, ücret yalnız serbest nakitten (kilitli proje fonu/kefil emaneti kullanılamaz). Zorunlu değil; bağımsız işletmeler zorla değiştirilmez.
- **Ekonomi**: royalty nakit gider olarak `economy.advance` içinde, %25 net marj yolundan geçer (çift sayım yok); tedarik indirimi `orderGoods`/otomatik siparişte; talep artışı `grossPerDay`'de.
- **Çıkış/yenileme**: erken çıkış cezası = giriş ücretinin %25'i × kalan süre oranı; süre sonu ücretsiz, sözleşme kendiliğinden biter, işletme ve stok oyuncuda kalır. Yenileme yalnız son 30 günde (%20 ücret).
- **Kalite standardı**: memnuniyet asgarinin altında geçen günler ihlal sayar (iyi günlerde azalır); 3 ihlalde tanınırlık yarıya iner, 10 ihlalde sözleşme feshedilir (ceza giriş ücretinin %20'si, nakitle sınırlı).
- **Bayilikten kendi markaya geçiş**: marka sahibi olma şartı, bedel = işletme değerinin %15'i + erken çıkış cezası, 30 gün sürer (bu sürede talep −%10), sonra şube markalı olur.
- **Kendi marka şartları** (`ownBrandBlockers`): seviye 15, ≥30 gündür kârlı işletme, ≥20 yorum ve ≥4.0★ puanlı işletme, 250.000 TL + 100.000 TL sermaye. Ad: benzersiz kod (sunucu), küfür/taklit (`admin`, `official` vb.) filtresi.
- **Marka profili**: sektör, ambalaj, ürün ailesi, kalite 1–5 (kalite bayilere uygulanan asgari memnuniyeti belirler).
- **Muhafazakâr marka değeri** (`valuation`): bağlı şubelerin güncel net kârı × 120 gün × puan çarpanı (0.5–1.1), işletme değerlerinin %10'u ile sınırlı. Nakit değil; net servete, krediye, sıralamaya GİRMEZ.
- **Sunucu**: yeni komutlar `signBayi/exitBayi/renewBayi/convertToOwnBrand/setBrandProfile` (şema yalnız kimlik/enum alır; tutar istemciden gelmez). UI: Marka sheet'inde "Bayilik" sekmesi (`ui/bayi_ui.tsx`). Eski kayıtlar bozulmaz (yeni alanlar opsiyonel); migration yok.
- Testler: `stage11_20.test.ts` (14), `server/test/bayi.test.ts` (3); `brand.test.ts` yeni marka şartlarına uyarlandı.

## YAPILMADI / açık (dürüst)
1. **Oyuncular arası bayi başvuru kataloğu** (genel katalog, toptan fiyat, kira/depozito, başvuru→onay/ret) yok; mevcut `franchise.ts` teklif akışı olduğu gibi duruyor, SLA/asgari stok/kalite şartı oraya eklenmedi.
2. **Marka sahibine tedarik zinciri** (üretim → kendi bayilerine satış, iç transferin çift sayılmaması) yok.
3. **Holding konsolidasyonu** (grup içi transferleri çift saymayan rapor) eklenmedi; mevcut holding kodu aynen duruyor.
4. Marka ortak (klan) markası yok.
5. SLA ve asgari stok bilgi amaçlı; zorunlu denetimi yalnız kalite puanı üzerinden yapılıyor.
6. Marka değeri kredi teminatı olarak kullanılmıyor (teminat kodu markayı hiç okumuyor); "haircut'lu teminat" tasarlanmadı.
7. Marka adı çakışma kontrolü sunucuda var (mevcut); gerçek marka adı benzerliği için yalnız kısa yasak listesi var, kapsamlı değil.
8. Telefonda/APK'da denenmedi.
