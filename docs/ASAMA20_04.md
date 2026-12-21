# 20 aşama · Aşama 4/20 — %25 kesin marj, borç, gelir/gider
Durum: **DEVAM EDİYOR** (marj sınırı motorda ve testlerde kesin; gelir/gider detay ekranı, geç gider/iade düzeltmesi, admin sürümlü ayarlar ve ticaret/üretim gelirlerinin kapsamı eksik).

## Yapılan (gerçek, testli)
- `mobile-app/src/engine/margin.ts`: R = max(0, ciro), E = gerçek tahakkuk gider (≥0), `Kmax = floor(R·0,25)` (kuruşta aşağı yuvarlama), `Edenge = max(0, R−E−Kmax)`, `Knet = R−E−Edenge`. Şartname örnekleri (100k/70k→+5k katkı, net 25k; 90k→10k; 120k→−20k; R0/E10k→−10k) ve 100.000 rastgele çift özellik testi geçiyor. `MARGIN_CAP_BP = 2500` sabit; `ECON_LIMITS`/admin yapılandırmasında marj anahtarı yok (testle sabitlendi).
- **Motora bağlandı** (`economy.ts › advance`): her işletme, her adım için `E = işletme gideri + günlük maaş tahakkuku (+ kiralıksa kira tahakkuku)`; fazlası "işletme dengeleme katkısı" olarak kasadan düşülür ve `s.bal` + günlük deftere (`bal`) yazılır (para sink'i, gerçek vergi değil). Bu **tüm işletmeler** için geçerli (eski satın alınmışlar dahil, tek motor, online/offline aynı yol).
- Gelir artırıcı (reklam/altın boost), şehir hâkimiyeti, marka/CEO bonusu ve gider düşürücüler marjı %25 üstüne **çıkaramaz**: ciro büyür, marj büyümez. Boost artık kârı ×2 değil yaklaşık ×1,3–1,5 yapar; "malzeme paketi" gideri düşürür ama net artışı dengeleme katkısına gider.
- Sıralama (`core`) yalnız bonussuz, %25 sınırlı baz net kârı sayar.
- `expenseBreakdown`: kiralık işletmede **Kira (kiralık mekân)** kalemi, fazlalık varsa **İşletme dengeleme katkısı** ayrı kalem; net marj ≤ %25, tüm 55 sektörde testli (tam kadro, boost açık, 30 gün).
- Sunucu: kira, motorun gider tahakkukuna `b.lease.rent` ile yansıyor (imzada ve yıllık zamda senkronlanır).
- **Ölçülmüş etki** (`docs/ECONOMY_SIM.md` yeniden üretildi): kural-tabanlı botun 90. gün servet projeksiyonları yaklaşık yarıya indi (örn. 180. gün 1,07 mr → 0,47 mr; 7. günde 1,85 mn → 1,11 mn). Yani mevcut oyuncuların kazanç hızı **düşer**; bu şartnamenin açık hükmüdür ama oyuncu deneyimini değiştirir.
- Testler: `mobile-app/tests/margin25.test.ts` (8) + güncellenen eski testler (boost ×2 varsayımı kaldırıldı). Mobil 203/203, sunucu 145/145.

## YAPILMADI / açık
1. **Oyun içi ticaret/üretim satışları (`tradeStep`, pazar, üretim)** ve **klan/ortak şirket net payları** `advance` içindeki işletme marj hesabının DIŞINDA; %25 sınırı yalnız NPC işletme satış gelirine uygulanıyor. Bu yollar için ayrı sınır kanıtı yok.
2. Geç gelen gider/iade için ters kayıt+düzeltme, kapanmış dönemi yeniden uzlaştırmama kuralı yok; iade/indirim/KDV ayrımı yok.
3. Tahakkuk ↔ ödenen ayrımı: kira faturalı (Aşama 3) ✔; maaş/enerji/vergi hâlâ günlük akrual + dönemsel ödeme (`payroll`); tek tek fatura ve ödeme önceliği/kısmi ödeme planı yok.
4. **İşletme detay ekranı** (gün/ay/yıl ciro-net kâr, gider grafiği, tahakkuk vs ödendi, CSV) yapılmadı; mevcut sheet yalnız gider kalemlerini ve marjı gösteriyor.
5. Admin: enflasyon/kira/vergi/zam sınırı için **sürümlü, zamanlanmış ayar**, önce/sonra, geri alma, DB düzeyinde doğrulama yok (yalnız kodda sabit tavan).
6. Kefil/borç öncelik ve gecikme ceza üst sınırları Aşama 5'te.
7. Eski işletmelerin kiracılığa dönüşümü hâlâ yapılmadı (Aşama 3 açığı); dönüşüm gelene dek eski işletmelerde kira, eski gider karışımının içinde.
8. Ekonomi simülasyonu yalnız kural-tabanlı bot; 7/30/90 gerçek gün kohortları Aşama 20.
