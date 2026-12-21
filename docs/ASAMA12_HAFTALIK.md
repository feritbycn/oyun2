# Aşama 12 — Bireysel haftalık sıralama, podyum, ödüller (durum: DEVAM EDİYOR, kısmi)

Kod: `server/src/weekly.ts`, `migrations/012_weekly.sql`, motor `core` sayacı (`economy.ts`), `game.ts` (`advanceTo`/`weeklyEvents`); arayüz `ui/weeklyui.tsx` (İşletmeler → "Haftalık sıralama · Podyum").
Testler: `server/test/weekly.test.ts` (7).

## Yapıldı
- **Dönem:** pazartesi 00:00 UTC → sonraki pazartesi 00:00 UTC (gerçek takvim; oyun içi 5 dk'lık gün değil). Geri sayım ve TR saati bilgisi arayüzde. Sınır testi (pazar 23:59:59 / pazartesi 00:00:00).
- **Puan (sunucu, doğrulanmış):** gün başına `floor(100·min(1, baz net kâr / hedef))` (haftada ≤700) + talep edilen görev başına 10 (gün ≤40, hafta ≤280) + tamamlanan üretim sözleşmesi/ihale başına 10 (gün ≤20, hafta ≤140); gün tavanı 160, hafta tavanı 1120. Negatif kâr 0; ciro değil net. **Baz net kâr** motorda ayrı sayılır: boost/reklam ek kısmı, kredi, mevduat, satış/yeniden değerleme, temettü, kira, ödül sayılmaz. Kâr, **işlem anının UTC gününe** yazılır (sınırda geç gelen olay transaction zamanıyla doğru döneme). İstemci `core/coreD` alanlarını içe aktaramaz ve komut yürütücüsü değiştiremez.
- **Hedef:** haftalık dondurulan günlük hedef = net servetin %3'ü (en az 5.000 TL) (`weekly_targets`).
- **Sıralama:** sunucuda, test/işaretli/engelli/bekletmeli hesaplar hariç; eşitlikte (1) daha fazla farklı görev, (2) son puana daha erken ulaşma, (3) hesap kimliği (gizli kalır). Global, ülke (profil tercihi) ve lig filtreleri, ilk 100 + sayfalama, kendi sıran. "Genel Servet" ayrı mevcut sıra.
- **Kapanış/ödül:** hafta bitince tek sefer (birincil anahtar + tek işlem + `wk:hafta:kullanıcı` kimlik anahtarı, saatlik cron + her istekte geç kalmış haftaları kapatma). İlk 10'a 1000/750/500/200×3/100×4 TL ve 15/10/5/2/2/2/1/1/1/1 altın cüzdana atomik yatar, deftere `weekly_reward`, bildirim "Haftalık sıralama ödülün". En az 100 puan şartı (boş sıraya ödül yok). Filtreler ek ödül vermez. Podyum anlık görüntüsü değişmez; arşiv ve hafta podyumu API'si.
- **Efekt:** geçen haftanın ilk 3'ü yalnız içinde bulunulan hafta boyunca sıralama ve sohbette "🥇 1." / "🥈 2." / "🥉 3." arması (simge + yazı, erişilebilir etiket, `prefers-reduced-motion` desteği); sonraki hafta biter (testli).
- **Admin API:** ödül yapılandırması (yalnız GELECEK pazartesiden geçerli, TL ≤5000), rapor, zorla kapanış, hesap bekletme, puan düzeltme (kapanmış haftada arşive kayıt, ödeme değişmez), denetim logu.

## YAPILMADI / SINIRLI (dürüst durum)
- Hedef "haftanın başında" değil, hesabın o haftadaki **ilk görülüşünde** dondurulur (net servet o anki değer); lig bandına göre ayrı hedef tablosu yok, tek formül (%3). Admin dönem başlangıcı/süresi değiştiremez (yalnız ödül tablosu).
- Görev puanı: talep edilen görev kimliği/gün başına tek; "upgrade-kovma döngüsü" için ayrı anomali dedektörü yok. Üretim/ihale hedefi: tamamlanan NPC sözleşmesi ve ihale; başka hedef türü yok.
- Hesaplama O(oyuncu) tarama + 30 sn önbellek (küçük/orta ölçek); büyük ölçek için artımlı hesap gerekir. Çevrimdışı birikim işlem anındaki güne yazıldığından gün sınırında kayma olabilir.
- 24 saatlik itiraz bekleme süresi YOK: ödeme kapanışta yapılır; düzeltme arşive kaydedilir ama ödeme geri alınmaz. Lig bandıyla ödül sınırlaması yok. Ek ülke/lig etkinliği çakışma kontrolü yok.
- İsim efekti: klan üye listesi ve profil kartında henüz yok (sıralama + sohbette var); parıltı basit CSS. Admin HTML ekranı yok (API var). Ödül raporu API düzeyinde. Gerçek PostgreSQL/cron çoklu örnek testi yok (PGlite).

## Tamamlama turu: 24 saat itiraz penceresi
Kapanışta podyum yazılır, sonuç `pending` olur; ödül **hafta sonu + 24 saat** sonra `payDueWeeks` ile ödenir (idempotent ledger anahtarı). Pencerede oyuncu `POST /v1/weekly/appeal` ile itiraz edebilir (hafta başına 1); açık itirazı, bekletmesi, bayrağı veya yasağı olan satır `withheld` olur. Admin: itirazları listeler/karara bağlar (`/admin/weekly/appeals`), `/admin/weekly/release` ile engel kalkınca öder. Testli (`server/test/weekly.test.ts`). Eksik: itiraz kabul edilince puanı otomatik yeniden hesaplama yok (admin `adjust` + `release` elle); itiraz arayüzü `prompt` ile basit, cihazda denenmedi; admin HTML'de itiraz sekmesi yok (yalnız API).
