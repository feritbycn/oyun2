# Aşama 10 — Dinamik ekonomi, sanal borsa, gayrimenkul, lüks, rozet (durum: DEVAM EDİYOR, kısmi)

Kod: `mobile-app/src/engine/life.ts` (motor; sunucu aynı kodu çalıştırır, komutlar beyaz listede), arayüz `ui/lifeui.tsx`
(İşletmeler → "Borsa · Emlak · Lüks · Olaylar · Rozet"). Testler: `tests/stage10.test.ts` (14), `server/test/life.test.ts`.

## Yapıldı
- **Olaylar:** 9 tür (turizm, bayram, trend, enerji, faiz kampanyası, arz sıkıntısı, lojistik, fuar, durgunluk). Oyun gününe bağlı DETERMİNİSTİK program (30 günlük dilim, 2 şerit), etki ±%5–15, sektöre göre (AFFINITY), turizm olayı için bölge filtresi, toplam etki ±%15 tavanlı (üst üste binme sınırlı). Gelire `advance` içinde uygulanır. Arayüzde "etkin" ve "yaklaşan (plan yap)" listesi, açıklama metni. Rastgele felaket yok.
- **Sanal borsa:** 8 kurgusal şirket; fiyat = temel × (dalga + olay etkisi), ±%35 sınırlı, herkes için şeffaf formül; komisyon %0,5 + makas %0,5, günlük işlem sınırı 200 adet, şirket başına 1000 hisse tavanı; portföy, 30 günlük grafik, al/sat, günlük temettü (banka faizinden düşük). Oyuncu işlemi fiyatı etkilemediği için manipülasyonla para üretilemez; al-sat tekrarı yalnız komisyon/makas kaybettirir (testli). Portföy net servette bir kez (satış fiyatıyla) sayılır.
- **Gayrimenkul:** konut/ofis/depo/dükkan/arsa, 81 il, bina seviyesi (yenileme maliyeti değere eklenir), %3 tapu harcı (alış+satış), değerleme ±%6 dalga, 90 günlük sabit kira sözleşmesi (doluluk sözleşme anında belirlenir), günlük bakım+vergi+sigorta (nakitle sınırlı, borç yok), net kira defteri. Krediyle alınan mülkte borç net servetten düşer.
- **Lüks:** 8 ürün (villa, malikane, yat, jet, otomobil, holding kulesi, sanat, saat); günlük aidat; nakit yetmezse PASİF (kaybolmaz, prestij durur); satışta %70–90 değer; savaş avantajı yok.
- **Rozet/prestij:** 10 rozet (81 il, milyon, milyar, fabrika, ihracat, franchise, holding, yatırımcı, mülk, kârlı dönem) TÜRETİLİR → hiçbir şey silinmez/sıfırlanmaz; prestij puanı rozet + aktif lüks. Reset yok.

## YAPILMADI / SINIRLI (dürüst durum)
- Olay programı **oyuncunun kendi oyun gününe** bağlı (sunucu UTC takvimi/admin başlangıç-bitiş ekranı ve admin tavan ayarı YOK; tavan koddaki sabit `EVENT_CAP`). Şehir/ülke/sektör filtresi: yalnız sektör eğilimi + turizm şehir eşiği.
- Borsa fiyatı gerçek işletme performansı veya oyuncular arası arz-talepten **türemiyor** (deterministik model); halka arz ve **oyuncu şirketi hissesi YOK**; temettü gerçek dağıtılabilir kârdan değil, kurgusal şirket modelinden (oyun içi para kaynağı, oran düşük ve tavanlı).
- Gayrimenkulde kiracı davranışı/gecikme, ipotek ve ayrı kredi ürünü yok (mevcut banka kredisi nakit sağlar). Yurtdışı mülk yok.
- Lüks: profil vitrini (görsel sergileme) yok; yalnız liste ve prestij puanı. "Yeni prestij katmanı" (isteğe bağlı) yok, sadece puan.
- Rozet görselleri emoji; "ihracat" sınır ötesi sevkiyatla, "kârlı dönem" son 30 gün defteriyle ölçülüyor.
- Haftalık puana/sıralamaya etkisi (Aşama 12) henüz bağlanmadı; net servete bağlı (varlıklar bir kez sayılır).
- Gerçek cihaz ve gerçek PostgreSQL testi yok.

## Tamamlama turu
Admin olay takvimi (`GET /admin/events?day=`), olay etkisi ölçeği `eventScale` (0 = kapalı) ve tek tek kapatma `eventOff` (Ekonomi ayarı üzerinden). Olaylar hâlâ deterministiktir; admin yeni olay ekleyemez (kasıtlı: takvim istemci/sunucuda aynı kalmalı). **Düzeltilen hata:** admin ekonomi ayarı (revMult, opexMult vb.) önceden yalnız istemcide uygulanıyordu; sunucunun otoriter hesabı varsayılanla çalışıyordu. Artık sunucu da uyguluyor ve 'varsayılana dön' eski değerleri gerçekten sıfırlıyor (testli). Eksik: halka arz/oyuncu hissesi, vitrin, prestij katmanı, takvim arayüzü admin HTML'de yok.
