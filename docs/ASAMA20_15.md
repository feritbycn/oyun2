# AŞAMA 15/20 — Klan ortak ekonomisi

**Durum: DEVAM EDİYOR** (cihazda test edilmedi; aşağıdaki açıklar kapanmadan tamamlandı sayılmaz).

## Yapılanlar
- **Ayrı kasa:** her klanın gizli bir SİSTEM hesabı (`clans.sys_user`, `users.is_test=true` → haftalık/ops sıralamalardan hariç) ve kendi oyun durumu var. Klan kasası = bu durumun nakdi; kişisel bakiyeden tamamen ayrı. Bağış `clans.treasury` "gelen kutusuna" düşer, ilk klan işleminde atomik olarak kasaya süpürülür (game_ledger kaydıyla).
- **Kişisel ödeme yolu kapatıldı:** eski `POST /v1/clans/mine/spend` (kasadan üyelere eşit pay) artık 410. Klan parası kişisel bakiyeye geçemez (lider dahil). Eski `clan_spend` kayıtları arşiv olarak okunur.
- **Bağış sertleştirme:** günlük sınır (mevcut) + haftalık sınır (`clan_cfg.donate_weekly`=100.000 TL), kilitli proje/teminat fonları düşüldükten sonra serbest nakit kontrolü, gecikmiş kredi varken bağış yok. Bağışlar iade edilmez.
- **Klan komutları:** `POST /v1/clans/mine/econ/cmd` (yalnız lider/yardımcı/yetkili; beyaz liste `CLAN_CMDS`: personel, üretim, hat, online, bayi, ev/araç… kredi/banka/lüks/hisse/hediye YOK). Harcama kuru çalıştırmayla tahmin edilir; eşik (`approval_threshold`=100.000 TL) üstü ve mülk alım/satımı/yükseltme her zaman **iki yetkili onayı** ister (öneren ilk onayı verir), süre 24 sa, tek transaction'da yürütülür (`clan-prop-<id>` idempotensi), yürütme anında yeniden doğrulama (olmazsa `failed`, para çıkmaz). Çift oy ve çift yürütme engelli.
- **Klan kirası:** `GET …/econ/quote`, `POST …/econ/lease` (her zaman iki onay). Depozito+ilk kira+kurulum klan kasasından; üyelerden kesinti yok. Aynı `signLease` ve kira süpürmesi.
- **Rapor:** `GET /v1/clans/mine/econ` (gelir/gider/net, kira, maaş, mülk gideri, runway, iflas uyarısı, işletmeler, ev/araçlar, prestij, öneriler). Net işletme kârı raporda da %25 ile sınırlı. Dışarıdan `GET /v1/clans/:id/econ` yalnız prestij ve sayıları gösterir.
- **Prestij** (`engine/clanfin.ts`): HQ +250 (kira kademesi ≥7), benzersiz ev modeli +150, benzersiz araç model/kademe +100, nitelikli işletme +200 (≥4.2★, ≥20 yorum, en çok 5), bölge +500 (tavan 5), haftalık şampiyonluk +1000 (son 4 hafta). Bağış/altın savaş gücü veya sıralama puanı vermez; klan varlıkları kişisel servete girmez.
- **UI:** Klan savaşı sayfasındaki eski "üye desteği" paneli yerine `ClanEconPanel` (kasa, rapor, uyarılar, onay/ret, işletme kiralama).
- Migration `029_clan_econ.sql`; `signLease` dışa açıldı.
- **Testler:** `tests/stage15_20.test.ts` (4), `server/test/clanecon.test.ts` (6).

## Açıklar / yapılmayanlar (dürüst durum)
- Cihazda/APK'da denenmedi; UI yalnızca derleniyor.
- Klan kapatma/uykuya alma ve borç tasfiyesi akışı yazılmadı. Altın bağışı, ödüllü reklam bağışı (Aşama 17) ve klan ortak markası yok. Klan kredisi v1'de kapalı (bilerek).
- Admin ekranı `clan_cfg` değerlerini (eşik, onay sayısı, süre, bağış sınırları) henüz düzenlemiyor; değerler DB'de.
- Klan sistem hesabı için oyuncu "klandan ayrılma" bağış iadesi yapmaz (şartname gereği); ayrıldıktan sonra yetkisi düşer (rol üyelikten gelir).
- Klan sahibi işletme çalışanı/ev satışı sonrası gelirin kasada kalması testlerle sınırlı; uzun süreli (aylık) klan simülasyonu yok.
- Yetkili sayısı 2'den azsa onay verilemez (öneri süresi dolar); küçük klanlar için ek kural yok.
- Savaş ödülleri (Aşama 16) hâlâ `clans.treasury` gelen kutusuna eklenir; sınırsız kaynak testi Aşama 16'da.
