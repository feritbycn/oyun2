# 20 aşama · Aşama 3/20 — Kiralık mekânlar, enflasyon ve taşınma
Durum: **DEVAM EDİYOR** (kira motoru, sözleşme, tahsilat, zam, askıya alma, kapatma sunucuda çalışıyor ve testli; eski satın alınmış işletmelerin kiracılığa dönüşümü, taşınma ve genişletme komutları ve satın alma yolunun kapatılması YAPILMADI).

## Yapılan (gerçek, testli)
- `mobile-app/src/engine/lease.ts`: 8 mekân seviyesi (P01–P08 görsel kimlikleri), 6 bölge (uygunluk şehir özelliğine bağlı: AVM/sahil/prestij/kırsal), sektöre göre en büyük mekân (plaza 8 hiçbir sektörde zorunlu değil), kira = şehir × alan × sektör × bölge × talep, teklif (depozito + ilk ay + kurulum + ruhsat), yıllık zam `max(0, enflasyon + reel ciro katkısı)` sözleşme sınırında (ilk yıl yalnız enflasyon, negatif reel büyüme cezasız; örnek 10.000 → 11.000), kapatma uzlaşması, taşınma önizlemesi, taşınma süreleri (sv1–5: 5 dk … 51+: 120 dk, ödemeyle atlanmaz).
- `server/migrations/026_lease.sql`, `server/src/leasing.ts`: `leases`, `lease_invoices`, `lease_rev`, `lease_cfg`.
  - **İmza** atomik (tek transaction): teklif tutarı onayı, seviye/ülke/işletme sayısı kapıları, nakit düşümü, işletme oluşturma, depozito ve ilk ay faturası; aynı anahtar tek ödeme.
  - **Aylık tahsilat** (`sweepLeases`, 10 dakikada bir, iş kirası ile tek örnekte): her 30 oyun günü = 15 gerçek saat, `(sözleşme, ay)` benzersiz fatura, otomatik ödeme (nakit yetmezse açık kalır), aynı dönem iki kez tahsil edilmez.
  - **Zam bildirimi**: yıl dönümüne 7 oyun günü kala görünür (eski kira → yeni kira + gerekçe); yeni kira yalnız sonraki aylık faturalara uygulanır, geçmiş faturalar değişmez.
  - **Gecikme**: grace (3 oyun günü) sonrası faaliyet askıya alınır, işletme ve borç silinmez, ödenince yeniden başlar; açık fatura en çok 3 (kontrolsüz borç birikmez).
  - **Kapatma**: depozito − ödenmemiş fatura, tek sefer iade; stok/ilan/üretim işi/marka/holding/franchise/ortak şirket varken kapatılamaz.
  - Her işlem `fin_*` çift taraflı deftere de yazılır (depozito, gider, ekipman, nakit); mizan testlerde dengeli.
- `Business.lease` işareti: kiralık işletme oyuncular arası satışa konamaz; `invested` yalnız kurulum/ekipmandır (mülk bedeli yok → kiralık mekân mal varlığına eklenmez); eski gider paylarındaki kira kısmı kiralık işletmede düşülür (çift sayılmaz).
- UI: Sosyal › Ortaklık içinde "İşletme kirala" (teklif, onay, kira listesi, zam bildirimi, kapat). **Telefonda denenmedi.**
- Testler: `mobile-app/tests/lease.test.ts` (9), `server/test/lease.test.ts` (7). Sunucu 145/145, mobil 195/195, `vite build` temiz.

## YAPILMADI / açık
1. Eski **satın alma yolu** (`buyBusiness` komutu) hâlâ açık; şartname "satın alma yok" diyor. Kapatmak mevcut oyuncuların akışını değiştirir → önce eski işletmelerin kiracılığa dönüştürülmesi (AUDIT_20_ASAMA.md §4: dry-run, net özsermaye Δ=0 kapısı, yedek) gerekir. Bu dönüşüm **yazılmadı**.
2. **Taşınma/genişletme komutu** (yalnız önizleme `quoteMove` var), tek yükseltme kuyruğu, taşınma kesintisi ve eski depozito uzlaşması sunucuda yok.
3. Enflasyon tek global ayar (`lease_cfg.infl_bp`, %8); **ülke bazlı enflasyon, personel/enerji/hammadde endeksleri** ve admin ekranı Aşama 4.7'de.
4. Reel büyüme `totalEarned` anlık görüntülerinden hesaplanıyor (yaklaşık); doğrulanmış net satış cirosu Aşama 4'te devralınacak.
5. Kapatmada depozito yetmezse "önce öde" hatası; ayrıntılı hasar hesabı yok. Uzun yoklukta hibernation/kira feshi politikası ve bildirimler yok.
6. Ülke/şehir/ilçe/yaya trafiği/kat/teslimat alanı alanları teklifte gösterilmiyor (yalnız il, bölge, mekân seviyesi).
7. Kira rakamları başlangıç parametresi; ekonomi simülasyonuyla ayarlanmadı (Aşama 20).
8. Kiralık plaza prestij/varlık hesabına katılmıyor ✔ ama depozito net servette henüz sayılmıyor (muhafazakâr).
