# Aşama 2/10 — Çoklu araç alımı ve koleksiyon

Durum: **DEVAM EDİYOR** (motor+sunucu+arayüz+test hazır; cihazda denenmedi; modal onay Aşama 4'te).

- Aynı modelden 1–100 adet tek işlemde (`buyCars`): hepsi ya da hiçbiri; garaj yeri, serbest nakit, borç ve kredi fonu kontrolü toplam üzerinden. Adet seçici (−/+/5/10/20) mağazada.
- Her araç ayrı kayıt: benzersiz id, alım tarihi (`since`), seviye (`tier`), durum (`cond`), ödenen değer (`paid`), gider ve tahmini değer. Servis, yükseltme ve satış tek araca uygulanır.
- Koleksiyon: marka-model-seviye gruplama (`groupCars`), "tek tek göster"; filtre: marka, seviye, değer, durum, favori; sıralama: değer/durum/alım tarihi/ad.
- Favori araç (`setFavCar`): yükseltmede izlenir, satılınca temizlenir. Profilde vitrin gösterimi Aşama 3'te.
- Tekrarlı alım prestij vermez (prestij benzersiz modele göre), hediye/aktarım yok.
- Sunucu: `buyCars` (adet ≤100, zod), `setFavCar`; idempotency ile çift tıklama tek tahsilat. Klan komut listelerine `buyCars` eklendi.
- Testler: `tests/g02_koleksiyon.test.ts` (7), `server/test/collection.test.ts` (1).

Kalan: toplu satış yok (tek tek satış; satış bekleme süresi 1 gün/işlem geçerli); gerçek modal Aşama 4.
