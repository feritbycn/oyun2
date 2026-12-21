# 20 aşama · Aşama 13/20 — Kişisel profil, servet, gizlilik, yatırımlar
Durum: **DEVAM EDİYOR** (profil API/ACL, gizlilik tercihleri, muhafazakâr net servet, varlık listeleri, prestij, ticari mülk yasağı testli; sıralamanın doğrulanmış servete geçişi, haftalık doğrulanmış ilerleme puanı, galeri/vitrin/rozet/tema ve yatırım ürün genişletmesi yapılmadı).

## Yapılan (testli)
- **Profil** (`server/src/profile.ts`, `GET /v1/players/:id/profile`): kimlik, lig bandı, seviye, klan, prestij; kategoriler: Araçlarım, Evlerim, Koleksiyonum, Gayrimenkullerim, İşletmelerim, Yatırımlarım, Başarılar, Net servet. Sıralama, klan üyesi ve (global) sohbet isimlerine tıklayınca açılır.
- **Gizlilik (sunucu ACL)**: kategori başına herkes / arkadaşlar / klan / yalnız ben (`PUT /v1/me/privacy`, migration 028). Varsayılanlar: servet yalnız ben; gayrimenkul ve yatırım arkadaşlar; araç/ev/işletme/başarı herkese. Gizli kategorilerin içeriği yanıta HİÇ girmez (yalnızca "gizli" listesi), yanıt `no-store`. Bakiye, banka borcu, kredi, ledger, elmas, kefil bilgisi hiçbir koşulda dönmez. Engelli taraf 404 görür.
- **Doğrulanmış net servet** (`engine/wealth.ts`): serbest nakit + emanet/proje fonu (ayrı satır) + donanım (defter, %60) + stok (%80) + evler/araçlar/koleksiyon (likidasyon) + gayrimenkul (harç düşülmüş) + sanal borsa (satış fiyatı) + depozito (%90) + holding nakdi − banka borcu − ödenmemiş yükümlülük. Kiralık bina, klan kasası, sponsor, marka değeri, uydurma değerleme HARİÇ; kiralık işletmede yalnız donanım ve stok. Negatif olabilir; sıralama puanı 0'a sabitlenir. Alış anında servet artmaz, al-sat kayıp (harç/makas) yazar.
- **Ticari mülk satın alma kapatıldı**: ofis/depo/dükkân alınamaz (eski kayıtlardaki silinmez, satılabilir). Kişisel konut ilk sürümde kiraya verilmez (prestij ve masraf).
- **Varlık listeleri**: lüks evler "Evlerim", araçlar "Araçlarım", sanat/saat koleksiyon, mülk kayıtları "Gayrimenkullerim" — aynı varlık iki listede çift sayılmaz.
- **Prestij** (`prestigeScore`): benzersiz sahip olunan varlık, rozetler, marka, holding, şehir sayısı. Altın etkilemez, aynı varlığı al-sat puan şişirmez. 
- **Hediye/transfer**: oyuncular arası hediye/bakiye/altın/araç/ev aktarımı komutu veya rotası yok (testle denetlendi). Sistem yeniden satışı yalnız harç/makas ile.
- Arayüz: `ui/player_profile.tsx` (profil sheet, gizlilik kartı Profil sekmesinde).
- Testler: `stage13_20.test.ts` (10), `server/test/profile.test.ts` (9).

## YAPILMADI / açık (dürüst)
1. **Sıralama hâlâ eski `validated_net_worth` ile**; doğrulanmış servet yalnız profilde ve sıralama puanı fonksiyonunda. **Haftalık "doğrulanmış net ilerleme" puanı** sunucu sıralamasına bağlanmadı.
2. **Net servette "kiralık olmayan eski işletme" %50** ve holding nakdi dahil; bu bir tasarım yaklaşımıdır, finans modeli değildir.
3. Profilde **önceki hafta efekti**, avatar görseli (yalnız ad tohumlu portre), seçili sergilenen ev/araç (vitrin) ve galeri yok; araç/ev/koleksiyon görselleri (79 sprite) Aşama 14'te bağlanacak. Kartlar tıklanınca yalnız metin detayı açılır.
4. **Rozet/tema/vitrin**, "owned prestige düşüşü ile earned achievement ayrımı" tam değil: prestij tek toplam.
5. **Yatırımlar**: mevcut sanal borsa (kurgusal şirketler, komisyon+makas, limit) kullanıldı; fon/varlık önerisi, gayrimenkul simülasyon varlığı, risk seviyeleri yok.
6. Profil sunucuda **saklı son durumdan** okunur (anlık ilerletilmez); sohbet (eski tek kanal) isimlerinde profil bağlantısı yok, yalnız sohbet2 ve klan listesi.
7. Arkadaşlıkta IP/özel bilgi ifşası yok (profil bunları içermiyor) ama tam gizlilik denetimi yapılmadı. Telefonda denenmedi.
