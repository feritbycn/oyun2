# AŞAMA 16/20 — Klan ekonomi savaşları, bölgeler, haftalık sıralama

**Durum: DEVAM EDİYOR.** Savaş (`cw_*`) ve haftalık sıralama (`weekly_*`) sistemleri önceki fazlardan vardı; bu aşamada şartnameye karşı boşluklar kapatıldı.

## Yapılanlar
- Haftalık bireysel ödül TL değerleri şartnamedeki önerilen tabloya çekildi: 1500/900/500, 4–6: 200, 7–10: 100 (`DEFAULT_REWARDS`; admin sürümlü `weekly_config` ile aşağı/yukarı ayarlanır, kayıt başına 5000 üst sınır). Toplam hafta başı ≤ 4000 TL. Mevcut altın ödülleri değişmedi.
- Marka/sektör/şehir/prestij tabloları (`engine/boards.ts`, `GET /v1/rankings/boards`, 60 sn önbellek): ≥20 yorum örneklemi olmayan işletme/marka listelenmez; deterministik sıralama; en çok 20 satır; test/işaretli/bloke/bekletmeli hesaplar hariç. Prestij tablosu ekonomik sıralamadan ayrı.
- Klan üye katkı dökümü (`GET /v1/cw/contrib`, yalnız kendi klanı; olay sayısı olarak).
- UI: Sıralama → "Marka/Sektör" sekmesi (dört tablo).
- Testler: `stage16_20.test.ts` (2), `server/test/rankings16.test.ts` (3); `weekly.test.ts` yeni ödüllere göre güncellendi.

## Önceki fazdan var olan ve bu aşamada yeniden doğrulananlar
- Haftalık puan yalnız doğrulanmış çekirdek net kâr + görev/hedeften (günlük/haftalık tavanlı); bağış, kredi, ham bakiye, transfer puan girdisi değil. Ödüller hafta başına tek sefer, kimlik anahtarlı (`wk:hafta:kullanıcı`), ilk 3 efekti bir hafta.
- Klan savaşı ödülü yalnız klan gelen kutusuna, sabit ve sınırlı (2000/1000/500 TL; şartname üst sınırının altında), kişisel nakit yok.

## Açıklar
- Cihazda denenmedi. Tablolar tüm oyuncu durumlarını tarar (60 sn önbellek); büyük kullanıcı sayısında ayrı özet tablosu gerekir.
- Şehir tablosu yalnız yorum ortalaması; "aktif bayi sayısı / üretim / holding" tabloları yok. Marka tablosu yalnız oyuncunun kendi şubeleri.
- Klan haftalık/genel arşiv sıralaması ve üye katkısında puan dökümü yok (yalnız olay sayısı); podyumda üye katkı gösterimi eksik.
- Bölgeye bağlı zaman sınırlı kapasite/itibar avantajı ve banner uygulanmadı (yalnız mevcut `cw_control` hâkimiyeti ve %3 kontrol oranı).
- Savaş puanlarında normalize net kâr büyümesi/ağırlık 40/30/20/10 şartname biçimine göre mevcut A/B/C/D ağırlıklarına (60/40/30/20) dayalı; birebir eşleşmediği için bu madde kapalı sayılmaz.
- Gece yarısı/saat dilimi eşzamanlı kapanış testleri önceki fazdaki testlerle sınırlı; yeni simülasyon eklenmedi.
- Kozmetik "name glow" ve erişilebilirlik (azaltılmış hareket) alternatifi arayüzde yok.
