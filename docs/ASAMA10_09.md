# Aşama 9/10 — Ekonomi hızı ve kazanç dengesi (DEVAM EDİYOR — hedef KARŞILANMADI)

## Yapılanlar
- **TIME_V2:** `CONFIG.dayRealSec` 300 → 1800 (30 gerçek dk = 1 gün; 30 gün = 1 ay = 15 gerçek saat; 360 gün = 1 yıl = 7,5 gerçek gün). `HQ_GRACE_DAYS` ve `RESCUE.gapDays` saatten türetilir. Kira sunucusu zaten V2 takvimini kullanıyordu; artık motorla tutarlı.
- **Kontrollü geçiş (`timeV2`, `tv=2`):** bir kez çalışır (yükleme, `tick`, `applyOffline`, sunucu). Para, gün sayacı, kredi, kira ve vadeler AYNEN kalır (hepsi oyun günüyle saklanır → kimse birden gecikmeye düşmez). Yolda olan geri sayımlar (ev/garaj yükseltmesi, üretim işi, boost/malzeme paketi) kalan GERÇEK süreyi koruyacak biçimde 1/6 ölçeklenir. Testle doğrulandı, ikinci kez ölçeklenmez.
- **Çevrimdışı gelir ≠ gider takvimi:** gelir yine 8 saatle sınırlı. Ev/araç/garaj zorunlu giderleri (aylık + yıllık) geçen süre boyunca (en çok 30 gerçek gün) işlenir; para yetmezse borca yazılır, ödeme geçmişi korunur. İşletmesiz oyuncu için de çalışır. Aynı anda tekrar çalıştırmak çift tahsilat yapmaz (test).
- **Kadro sınırı:** `hireCap = max(staffCap, istasyonlar)`; istasyonlar makine + hat + vardiya ile büyür (yapay sabit tavan yok). Maaş işçi başına zaten artar.
- **Kira zorunluluğu:** sunucuda `buy` ve `loanBuy` komutları kapatıldı (422, "kiralanır"). Harita → işletme seç, sunucu bağlıyken `/v1/lease/sign` ile kiralar (depozito + ilk kira + kurulum; start paranın içinde). Kredi ile kurma düğmesi çevrimiçi modda gizli.
- **Al-sat:** araç/ev satışı birikmiş yıllık gideri düşer; döngü her turda net zarar (test).
- **Kişisel lüks giderleri** işletme kârından ayrıdır (Finans merkezi kategorileri; %25 üst sınırı değişmedi, `margin25` testleri geçer).

## Simülasyon (gerçek motor, tek bot; `docs/ECONOMY_SIM.md` yeniden üretildi)
| Profil | 7 gün | 30 gün | 90 gün |
|---|---|---|---|
| Normal, önceki sürüm (V1) | 8,06 M | 64,9 M | 367,7 M |
| Normal, V2 | 219,8 K | 8,78 M | 54,2 M |
| AFK, önceki sürüm | 2,49 M | 12,1 M | 37,2 M |
| AFK, V2 | 242 K | 1,95 M | 6,41 M |

## Neden TAMAMLANDI değil
- 90 günde normal profil hâlâ 54 M TL ve 29 işletme; bunun "hedef" olup olmadığı kullanıcı onayı olmadan belirlenemez ve ek para çıkışı (maaş/kira/lüks) ayarlanmadı.
- Simülasyon tek bot; kohort (whale/klan/reklam) yok. Offline yalnız ev/araç giderleri gider takvimine alındı; işletme kirası/maaşı hâlâ 8 saat sınırıyla işlenir.
- Fabrikada enerji/hammadde/bakım işçi sayısıyla ayrıca ölçeklenmez (yalnız maaş).
- Çevrimdışı/yerel modda eski doğrudan işletme kurulumu açık (kira sözleşmesi sunucu ister).
- Cihazda ve gerçek PostgreSQL'de denenmedi.

## Test
- `tests/g09_ekonomi_v2.test.ts` (5); `bank.test`/`exploits.test` V2'ye göre güncellendi; sunucuda `game/franchise/load20` testleri kapalı `buy` yoluna göre yeniden yazıldı.
