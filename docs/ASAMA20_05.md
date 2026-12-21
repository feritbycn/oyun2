# 20 aşama · Aşama 5/20 — Banka, kredi, kefil ve teminat
Durum: **DEVAM EDİYOR** (kredi uygunluğu, proje fonu, kefil teklif/kabul/escrow/gecikme/rücu/serbest bırakma çalışıyor ve testli; kişisel araç/ekipman teminatı, çoklu kefil, kredi sözleşme anlık görüntüsü ve admin ekranı yok).

## Yapılan (gerçek, testli)
- **Yeni kredi uygunluğu** (`bankops.ts`): seviye 1–4 kapalı; en az 1 işletme; son 30 oyun günü doğrulanmış net kâr > 0 ve en az 3 gelirli gün; limit = min(seviye tavanı, kazanılmış özkaynak, net kâr kapasitesi). Tavanlar: sv5–9 10k, 10–19 25k, 20–29 50k, 30–49 100k, 50–74 250k, 75–99 500k, 100+ dinamik (+50k/sv). Servet, ödünç para, brüt işletme değeri ve nakit **girdi değil** (nakit 1e12 olan oyuncunun limiti değişmez). Toplam taksit ≤ doğrulanmış aylık net kârın %40'ı (eski %55). Seviye <10: tek aktif kredi. Yeni kredi için son açılış/kapanıştan **24 GERÇEK saat** (kalıcı; oyun günü beklemek atlatmaz).
- **Proje fonu** (`s.pf`): kredi anaparası kilitli fona girer. Sunucu komut kapısı (`game.ts`) kilitli tutarı yalnız kurulum, geliştirme, ekipman, personel, hammadde/stok, üretim ve kredili alım komutlarına açar; lüks, yatırım hissesi, mevduat, bağış, borç kapatma (kredi ile kredi kapatma döngüsü) reddedilir; proje harcaması fonu tüketir; gider fonu eritirse fon nakitle sınırlanır.
- **Kefil** (`migrations/027_guarantee.sql`, `server/src/guarantee.ts`): teklif yalnız arkadaş/klan üyesine; escrow = kredi anaparasının %5–%30'u; 48 saat geçerli; kabulden önce iptal ücretsiz; kefile yalnız borçlu adı, tutar/vade/taksit, azami sorumluluk ve tahsil koşulu gösterilir (borçlunun bakiyesi yok, kefilin yetersizliği genel hata); kabulde atomik: kredi açılır + kefil nakdi bloke (`gesc`, harcanamaz/bağışlanamaz) + onay kaydı + çift taraflı defter; aynı anahtar tek kabul.
  - **Gecikme**: borçlunun müsait parası zaten otomatik tahsil edilir; ödenmemiş tutar için 72 GERÇEK saat sonra, azami escrow kadar kefil escrow'u ödenir; ödenen kadar borçluya **rücu alacağı** yazılır ve borçlunun serbest nakdinden kefile döner (çift tahsil yok); kefil ödemesi XP/puan/ödül değildir; her iki tarafa banka bildirimi notu. Kredi kapanınca escrow serbest kalır. Tek taraflı çıkış yok.
- UI: Sosyal › Ortaklık içinde "Kefilli kredi teklifi", gelen/giden teklifler, kabul/reddet/iptal. **Telefonda denenmedi.**
- Testler: `mobile-app/tests/bank.test.ts` (yeni kurallar), `server/test/guarantee.test.ts` (6). Mobil 208/208, sunucu 151/151.

## YAPILMADI / açık
1. Sonraki aşama teminatı (kişisel araç/ekipman + haircut) ve **çoklu kefil** (tek kredi = en çok bir kefil); borçlunun uygun yeni kefille/kendi teminatıyla kefil **değiştirme**.
2. İade/iptal edilen proje harcamasının kredi anaparasına dönmesi, harcama ilerleme kapıları ve bankadan faturaya doğrudan ödeme (şu an kilitli fon + komut beyaz listesi yaklaşımı).
3. Kredi/teklif **sözleşme anlık görüntüsü versiyonlama**, banka ekranında risk gerekçesi/ödeme planı iyileştirmesi, çok hesaplı anti-collusion tespiti, kefil-borçlu çifti sınırı.
4. Kefilin escrow'dan ödemesi ve rücu tahsilatı `fin_*` deftere kısmen yazılıyor (ödeme yazılır, rücu iadesi yazılmaz).
5. Kefilin 24 saatlik "müsait para" kuralı: bankStep zaten sürekli tahsil ediyor; ayrıca 24 saat bekleyen ayrı bir adım yok.
6. İnaktif borçlu için sistem grace/yapılandırma, sınırsız faiz engeli: gecikme ceza üst sınırı mevcut (%15) ama yoklukta dormancy yok.
7. Offline (yerel demo) istemci motoru, proje fonu harcama kısıtını uygulamaz (yalnız erken ödeme kısıtı motorda); kısıt sunucu kapısındadır.
8. Kefil olmanın faiz/limit avantajı şartnamede tanımlı değil; **hiçbir avantaj eklenmedi** (kullanıcı kararı bekliyor).
