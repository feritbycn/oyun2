# AŞAMA 19/20 — Admin, görsel katalog, oyuncu tutma, izleme

**Durum: DEVAM EDİYOR.** Admin paneli (77 uç: RBAC, 2FA, denetim, sponsor, haftalık, klan savaşı, sohbet moderasyonu, pazar, ekonomi merkezi…) önceki fazlardan vardı. Bu aşamada şartnameye karşı şu boşluklar kapatıldı.

## Yapılanlar
- **Yüksek riskli ayar gerekçesi:** `PUT /admin/economy` ve `POST /admin/economy/defaults` artık `x-reason` (≥5 karakter) ister; gerekçe + önce/sonra `admin_audit`'e yazılır; admin HTML gerekçe sorar. %25 net marj tavanı ayar alanı değil (motor sabiti; `marginCap/maxMargin/netCap` alanları reddedilir — testli).
- **Görsel katalog (19.2):** `engine/assets.ts` — yollar manifestten türetilir. Kiralık mekân (8), üretim/lojistik (8), ekipman (8) görselleri `public/assets/{premises,production,equipment}` altına şeffaf PNG, ≤360 px, kuantize (toplam ≈650 KB; orijinaller APK'ya girmez). Doğrulanmış toplam **79**: 40 araç, 10 ev, 8 mekân, 5 kurye, 8 üretim/lojistik, 8 ekipman. Test manifest-dosya eşlemesini, PNG imzasını, boyut ve bütçeyi, eksik dosya listesini doğrular. Kira ekranında kademeye göre mekân görseli (lazy, alt metinli).
- **"Bugün ne yapayım" (19.4):** `engine/today.ts` — kredi gecikmesi > maaş/gider borcu > düşük puan > durmuş işletme > biten stok > marka; deterministik, kâr vaadi yok; Patron Asistanı'na bağlandı.
- **Görev ödülleri sınırlı:** test: sabit, ≤2000 TL/görev, toplam ≤10.000 TL; ciroya göre ölçeklenmez.
- **İzleme (19.5):** `/admin/analytics` → `economy_health`: kredi kullanımı/gecikme, kilitli proje fonu ve kefil teminatı, klan hesapları/öneri durumları, kira durumları, mağaza (verilen/iade/altın borcu), 7 günlük bildirim sayısı, marj tavanı.
- Testler: `stage19_20.test.ts` (6), `economy.test.ts` (+1), `ops.test.ts` genişletildi.

## Açıklar
- Admin: ekonomi dışı alanlarda (sektör/şehir/kira kademeleri, işçi rolü/maaş, tarifeler, bayi/marka, klan bağış/ödül ayarları) gerekçe zorunluluğu ve önce/sonra kaydı yok; `clan_cfg`, haftalık/savaş ödülü dışındaki yeni ayarlar için admin ekranı yok; yüksek riskli işlemde ikinci onay (dört göz) uygulanmadı; "bakiye ayarı" mevcut dengeli ledger yolunu kullanıyor mu ayrıca doğrulanmadı.
- Görsel: WebP önizleme/srcset/CDN yok (PNG, kuantize); karanlık/açık tema görsel testi cihazda yapılmadı; üretim/ekipman görselleri yalnız katalogda — tesis/ekipman ekranlarında henüz kullanılmıyor (yalnız mekân kira ekranında).
- Cilalama (19.3): ortak kart bileşeni, lüks kademe vurgusu, grafik eksen/birim, fabrika animasyonu, azaltılmış hareket yok.
- Tutma (19.4): öğretici/günlük/haftalık görev sistemi önceki fazdan; başarım/koleksiyon genişlemesi, simüle piyasa olayı sınırı ve "yeni oyuncu iflasını önleme" ayrı yapılmadı; çevrimdışı özet ana ekranda sınırlı.
- İzleme: marj ihlali canlı sayacı, enflasyon kayması, çevrimdışı çift işlem, sipariş hata oranı, fabrika kuyrukları, gelir yutakları, uyarı (alert) mekanizması ölçülmüyor; günlük 1/7/30 nakit dağılımı yok.
