# Aşama 8 — Marka, franchise, holding, ortaklık (durum: DEVAM EDİYOR, kısmi)

## Yapıldı (testli)
- **Marka** (`engine/brand.ts`): ad moderasyonu (uzunluk, karakter, küfür/taklit listesi), hazır logo (12) ve renk (8) kütüphanesi (dosya yükleme YOK), kod üretimi, kurma şartı (Sv 8, ≥1 işletme, 50.000 TL). Sunucu kaydı `brands` tablosunda **benzersiz kod ve ad** (büyük/küçük harf duyarsız); çakışmada işlem reddedilir ve para düşmez.
- Şube bağlama/ayırma, zincir raporu, reklam bütçesi (günlük %3 söner, harcama gerçek gider), kalite standardı (memnuniyet ≥%60 + tam kadro). Gelir bonusu üst sınır: %6 + reklam en çok %2. **Marka değeri yalnız bilgi, net servete eklenmez.**
- **Holding**: şartlar (Sv 30, ≥5 işletme, ≥3 sektör, 20M nakit, 2M kuruluş), iştirak (net kazanç holding kasasına akar), kişisel↔holding aktarımı ledger'lı (çıkış: tek seferde kasanın %25'i, günde bir), CEO (+%3 iştirak geliri, günlük maaş), grup raporu. Net servette holding kasası **bir kez** sayılır, iştirak varlığı işletme listesinde zaten var (test var).
- **Franchise** (`server/src/franchise.ts`, migration 009): marka sahibi başka oyuncuya teklif verir (sabit ücret + net kâr komisyonu ≤%10 + süre 7–90 gün); alan şubesini seçip kabul eder; ücret iki oyuncunun durumunda **tek DB işleminde, iki satır kilitli** el değiştirir; ledger'a iki taraf için yazılır. Komisyon franchise alanın motorunda net kârdan düşer ve biriktirilir; marka sahibi tahsil ederken biriken sıfırlanır ve kredilenir (çift tahsilat yok). İptal/ret; ücret alanın net servetinin %10'unu aşamaz; kendine teklif yok; franchise şube markaya/holdinge bağlanamaz. Tek taraf başka varlığa el koyamaz.
- UI: İşletmeler sekmesinde "Marka · Holding · Franchise" paneli; şube kartında marka logosu/holding işareti.

## YAPILMADI / SINIRLI (dürüst durum)
- **Ortak şirket (2–5 gerçek oyuncu, pay, oylama, temettü, ayrılma, hisse geri alma, denetim)** YAPILMADI. Franchise ile karıştırılmamalı.
- Franchise'da escrow yok (ücret kabulde anında geçer, iade yok); birikmiş komisyon marka sahibi tahsil edene kadar alanın durumunda "ödenmiş borç" gibi durur; marka sahibi hesap silerse tahsilat kaybolur. Moderasyon yalnız kelime listesi; admin inceleme/itiraz ekranı yok.
- Marka itibar puanı sektöre göre ayrıştırılmadı; hizmet/ürün ağacı, franchise teklifleri vitrini (herkese açık liste), profil vitrini, oyun içi haberler, marka logosu işletme tabelası çiziminde (bina grafiğinde) yok; yalnız kartlarda emoji.
- Holding: şehir müdürü/bölge müdürü yok; yeni fabrika/AVM prestij görevleri yok.
- Hepsi PGlite ile test edildi; gerçek PostgreSQL ve iki cihazla gerçek zamanlı deneme yok.

## Tamamlama turu: ortak şirket
`server/src/company.ts`, migration 020, `server/test/company.test.ts`, motor `coCommission`. Kurucu BİR işletmesinin net kârından 1–4 ortağa sabit pay verir (toplam ≤%49, kurucu çoğunlukta). Ortak davetle girer ve giriş bedelini kurucuya öder (atomik, iki taraflı defter). Pay net kârdan ayrılıp ortak başına birikir (para yaratılmaz; testle doğrulandı); ortak payını tahsil eder (çift tahsilat yok). Ortak ayrılırsa/fesihte giriş bedeli iade edilmez, biriken pay tahsil edilebilir. Ortak şirket işletmesi satılamaz, markaya/holdinge/franchise'a bağlanamaz. **Eksik:** ortak kasa/ortak işletme alımı yok; pay sabit (oylama ile değişmez); giriş bedeli adil fiyat denetimi yok (iki taraf kendi ayarlar, bu yüzden hesap-hesap para aktarımı için kullanılabilir — pazar/franchise ile aynı limit yok; kötüye kullanım riski, `/admin/market/suspicious` benzeri denetim eklenmedi); arayüz cihazda denenmedi.
