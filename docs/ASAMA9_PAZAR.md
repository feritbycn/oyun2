# Aşama 9 — Oyuncu pazarı, açık artırma, ihale (durum: DEVAM EDİYOR, kısmi)

## Yapıldı (sunucuda, PGlite ile iki gerçek test hesabıyla testli; migration 010)
- **Pazar**: ilan (stok anında escrow'a), kısmi/çoklu alım, ülke/şehir/global filtre, geçmiş işlem listesi, ilan süresi (1–72 sa) ve süre dolunca otomatik stok iadesi, iptal, pazarlık (teklif tutarı escrow, kabul/red/geri çekme/süre dolunca iade), komisyon %3–6 (yönetici ayarı), fiyat bandı (NPC fiyatının 0,5–2 katı; yönetici ayarı).
- Eşzamanlı alım: ilan satırı kilitli → iki alıcıdan yalnız biri 200 alır, diğeri 409; aynı idempotency anahtarı tek ödeme; başarısız işlem stoğu/parayı değiştirmez; depo kapasitesi ve nakit kontrolü; her ilişkili oyuncu satırı sıralı kilitlenir; hepsi defterde (game_ledger `market`).
- Hile: kendi ilanına alım/teklif engelli ve risk kaydı; aynı çiftle 24 saatte ≥10 işlem sınırı + risk kaydı; açık teklif/ilan limitleri; hız sınırı.
- **Açık artırma**: sunucu saati, %2 minimum artış, teklif tutarı escrow'a alınır, geçilen teklif sahibine anında otomatik iade, son 60 sn'de teklif gelirse +60 sn uzatma (en çok 3), bitişte mal alıcıya/ödeme (komisyon düşülmüş) satıcıya, teklifsizse stok iadesi, satıcı teklif veremez, teklif gelmişse iptal yok.
- **İhale** (oyun içi senaryo, gerçek kurum değil): günlük 8 ihale (yol, eğitim binası, hastane, filo, lojistik, fabrika, enerji, şehir hizmeti), küçük/orta/büyük lig (seviye 1/20/50), şart (sektör, personel, seviye), teminat %5 + uygulama maliyeti nakit şartı, puan = 50×fiyat + 30×kalite(sunucu hesaplar) + 20×teslim, kazanan sunucuda seçilir, kaybedenin teminatı iade, 3 aşamalı ödeme, kadro performans şartı, süre aşımında sözleşme iptali (teminat/kalan ödeme kaybı), en çok 3 açık teklif ve 2 aktif sözleşme. Kâr = fiyat − uygulama gideri (bütçenin %55–64'ü) − komisyon yok; para yoktan şişirilmez.
- UI: İşletmeler sekmesinde "Pazar · Açık artırma · İhale": NPC ve oyuncu **ayrı sekme/etiket**, satış, açık artırma, ihale.

## YAPILMADI / SINIRLI (dürüst durum)
- Satılabilir tür: yalnız üretim ürünleri (13 ürün). Araç/telefon/ekipman/**işletme satışı** (borç/stok/çalışan devri, devralınmayan borç kapatma) YOK.
- Kargo/teslim gecikmesi yok (anında devir); mobil fiyat grafiği yok (son 50 işlem listesi API'de, arayüzde grafik yok). Ülke/şehir filtresi API'de var, arayüzde seçici yok.
- Bağlantılı hesap/çoklu cihaz tespiti yok (guest hesaplarda device_id bire bir); yalnız çift-çift sıklık ve self-trade kontrolü. Fiyat manipülasyon incelemesi yalnız bant + sıklık; admin itiraz/bilet ekranı yok; admin yalnız komisyon/bant/limit ve işlem listesi.
- İhale teklif puanı arayüzde basit (tek "%85" teklif düğmesi); kalite/teslim ayarlı teklif formu yok. İhale sözleşme aşaması takibi ve performans ölçümü basit (kadro şartı).
- Gerçek PostgreSQL'de yük/eşzamanlılık denenmedi; ağ kaybı idempotency anahtarı ile test edildi, gerçek cihaz yok.

## Tamamlama turu
`POST /v1/market/dispute` (yalnız işlem tarafları, 14 gün, işlem başına 1), admin karar + isteğe bağlı `flagged` (yalnız inceleme kuyruğu; servet silinmez, ban yok), `GET /admin/market/suspicious` (7 günde aynı çift ≥5 işlem, tek yön oranı). Bu bir **şüphe işaretidir, kanıt değil**; cihaz/IP bazlı bağlantı tespiti yok (IP saklanmıyor). Admin HTML 'Pazar itirazları' sekmesi var. Oyuncu tarafı itiraz ekranı ve işletme/araç/ekipman satışı, kargo YAPILMADI.

## Tamamlama turu 2: işletme satışı
`server/src/bizsale.ts`, migration 023, `server/test/bizsale.test.ts`. İlan verilince işletme satıcının durumundan çıkıp emanete (anlık görüntü) alınır; satılana dek gelir üretmez. Fiyat değerin (%85 yatırım) %60–160'ı; alıcıda seviye/işletme sayısı/ülke girişi şartları aranır (yeni kuruluş XP ödülü verilmez); %5 komisyon yok edilir; iptal veya süre dolunca işletme satıcıya geri döner; marka/holding/franchise/ortak şirket bağlı veya açık pazar ilanlı işletme satılamaz; aynı çift 7 günde ≤2 satış; işlem `market_trades` (kind 'isletme') kaydında (ikili yoğunlaşma denetimi görür). **Bilinen sınırlar:** ilan süresince satıcının net değeri düşer (işletme emanette); işletme borcu/kredisi devredilmez (kredi oyuncuya bağlı); çalışanlar işletmeyle birlikte geçer; araç/ekipman ayrı satışı ve kargo YOK; arayüz cihazda denenmedi.
