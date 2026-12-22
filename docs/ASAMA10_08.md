# Aşama 8/10 — Ev/araç eksikleri (DEVAM EDİYOR)

## Yapılanlar
- **Ev fiyatı:** `homePrice` artık şehir fiyat endeksi (`cityM`: İstanbul=1,00, küçük şehirler 0,75'e kadar) içerir; konum ve havuz farkı bir kez uygulanır; kıyı modellerinde (H07/H09/H10) konum ikinci kez çarpılmaz. Önizleme ve sunucu aynı fonksiyonu kullanır. Ülke çarpanı: oyun yalnız Türkiye'dir (`COUNTRY_M.TR=1`); başka ülke yoktur, uydurulmadı.
- **Mevcut evler:** `paid` alanı korunur; eski kayıtların fiyatı değişmez.
- **Seviye görselleri:** 5 özgün şeffaf PNG (`public/assets/homelv/l1..l5`): temel, iç dekor, peyzaj/güvenlik, akıllı ev, premium. Ev kartında seviye şeridi ve seviyeye göre çerçeve parlaklığı.
- **Satış:** `saleWait` — kalan bekleme günü ve nedeni; araç/ev kartında "satış net" ve bekleme gösterilir (önizleme = sunucu, `saleNet`).
- **Eski lüks sistem:** `life.ts` lüks kalemleri silinmedi; ayrı kayıt olarak kalır, estate kayıtlarıyla toplanmaz (testle doğrulandı), profilde en yakın oyun içi görselle ve "Eski lüks sistem" etiketiyle görünür.
- **Çeviri:** `ui/i18n_estate.ts` — ev/araç ekranı 18 anahtar × 9 dil (yapay zekâ çevirisi, anadil denetimi gerekir).

## Test
- `tests/g08_ev_arac.test.ts` (5).

## Kalan eksikler
- Ev seviye kademeleri hâlâ 5 (dekor/peyzaj+güvenlik birleşik, akıllı ev, premium); ayrı ayrı bağımsız 5 yükseltme değil.
- Eski lüks yat/jet/koleksiyon için oyun içi görsel yok (emoji ikon).
- Çeviri yalnız ev/araç ekranı başlık ve ana düğmeleri; tüm metinler değil.
- Cihazda denenmedi.
