# Aşama 7 — Üretim, stok, lojistik, sözleşme (durum: DEVAM EDİYOR, kısmi)

## Yapıldı (testli, sunucuda da çalışır)
- `engine/production.ts`: ürün veritabanı (13 ürün: ham/yarı mamul/mamul, birim, fiyat, raf ömrü, taşıma ağırlığı), 9 tarif (tarım→buğday, hayvancılık→süt, un, fırın→ekmek, gıda fabrikası→süt ürünü, tekstil→kumaş→hazır giyim, demir-çelik→çelik→araç parçası), deterministik piyasa fiyatı.
- Üretim işi: girdiler **atomik rezerve** (hepsi ya da hiçbiri), süreli tamamlanma, iptalde %90 iade (enerji iade edilmez), parti maliyeti stok partisine yazılır (FIFO + ortalama parti maliyeti), kayıt-yükle/çevrimdışı sonrası iş zamanında biter ve tek kez çıktı verir.
- Depo: işletme seviyesine bağlı kapasite, transit stok da sayılır; yuva (eşzamanlı parti) sınırı; raf ömrü dolunca bozulma.
- Lojistik: aynı şehir/bölge/şehirler arası/ülkeler arası rota, varış süresi, taşıma bedeli (ağırlık×rota), ülkeler arası gümrük %4, lojistik şirketi sahibine %30 indirim, transit envanter (yolda), hedef depo kapasitesi kontrolü.
- Tedarik zinciri etkisi: market, restoran, kafe, fast food, giyim, galeri, tamir, yedek parça şubeleri depodaki ürünü tüketir ve opex'ini düşürür (üst sınır opex'in %30'u; para yoktan yaratılmaz).
- NPC alıcıya satış (spot × %92, ürün/gün/işletme talep sınırı; "NPC" etiketli).
- Sözleşme: NPC toptan alıcı teklifleri (10 günde bir yenilenir, deterministik), %10 teminat, kısmi teslim, fazla teslim yok, gecikmede teminat yanar + %85 fiyat, kontrollü iptalde teminatın %50'si kaybı, en fazla 5 açık sözleşme.
- UI: işletme detayında "Üretim · depo · sevkiyat" paneli; İşletmeler sekmesinde "Sözleşmeler". Sunucu beyaz listesinde 8 yeni komut, zod doğrulamalı.
- Testler: tam zincir (buğday→un→ekmek→market), kapasite uyarıları, iptal, çevrimdışı/kapat-aç, rota maliyeti, sözleşmeler, sunucu çift satış koruması.

## YAPILMADI / SINIRLI (dürüst durum)
- Mevcut telefon/galeri/lüks galeri stok ticareti (`trade.ts`) **tek sisteme taşınmadı**; ayrı çalışıyor. Yeni model çıkışı/eskilerin kontrollü ucuzlaması, fiyat grafiği, kalite/kayıp yok.
- Ürün kalitesi, tedarikçi karşılaştırma, acil satın alma ayrımı, üretim otomasyonu, kereste/mobilya/elektronik/telefon/otomobil zincirleri yok (ilgili sektörler eksik).
- Sözleşmeler yalnız NPC alıcıyla; başka oyuncu işletmeleriyle sözleşme/escrow Aşama 9 pazar ile birlikte gelecek. Piyasa arz/talep oyuncu davranışından etkilenmez (deterministik dalga).
- Şehir/ülke arası rota mesafesi bölge ve ülke düzeyinde basit sınıf; gerçek coğrafi mesafe, yakıt fiyatı, teslimat bildirimi (push) yok.
- Sunucuda yüksek eşzamanlılık PostgreSQL üzerinde denenmedi (PGlite testleri); cihaz testi yok.

## Tamamlama turu: oyuncu–oyuncu tedarik sözleşmesi
`server/src/pcontract.ts`, migration 021, `server/test/pcontract.test.ts` (2 test). Alıcı belirli bir oyuncuya teklif verir ve TOPLAM bedeli peşin emanete koyar; satıcı kabulde %10 teminat yatırır; teslimat parça parça (stok satıcının işletmesinden düşer, alıcının işletme deposuna FIFO partisi olarak eklenir, depo kapasitesi denetlenir); her teslimde ödeme emanetten, pazar komisyonu kesilerek yapılır. Süre dolarsa (`sweepContracts`, 10 dk cron + her çağrıda) alıcıya kalan emanet + teminatın eksik teslim oranı iade edilir, kalan teminat satıcıya döner. Teklif 48 saatte kabul edilmezse iptal + iade. Fiyat pazar bandında olmalı; aynı çiftle ≤3, alıcı başına ≤10 açık sözleşme; idempotency anahtarı. İşlemler `market_trades` (kind 'sozlesme') kaydına düşer, yani ikili yoğunlaşma denetimi bunları da görür. **Eksik:** açık ilan panosu yok (yalnız kullanıcı adıyla doğrudan teklif), kalite/marka şartı yok, tekrarlayan (aboneli) teslimat yok, sözleşme arayüzü cihazda denenmedi; satıcının teminatı eksik teslimde %100 alıcıya geçer, kısmi af/uzlaşma yok.
