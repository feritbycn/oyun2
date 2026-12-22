# Aşama 5/10 — Zorunlu giderler (ev, araç, garaj)

Durum: **DEVAM EDİYOR** (motor + sunucu + arayüz + testler hazır; cihazda denenmedi).

**Araç:** yıllık = trafik sigortası + kasko + taşıt vergisi; aylık = bakım + garaj/otopark payı. **Ev:** yıllık = emlak vergisi + konut sigortası; aylık = aidat, temizlik, elektrik/su/doğalgaz, bakım, güvenlik, havuz bakımı veya bahçe/ortak alan. **Garaj:** elektrik, güvenlik, bakım, otopark işletme (Aşama 1, aylık).
- Giderler değer, seviye, model (büyüklük/konum fiyatla gelir), lüks sınıfı ve enflasyonla (%3/oyun yılı) artar.
- Eski aylık sigorta/vergi kalemleri yıllığa çevrildi: toplam yıllık yük korunur (ay×12 + yıl = eski yıllık toplam, testle doğrulandı).
- **Çift tahsilat yok:** her varlığın yıl dönümü (`yp`) sunucu durumunda tutulur; yıllık kalem yıl dönümünde bir kez tahsil edilir, aylık gider yıllık kalemleri içermez. Eski kayıtlarda `yp` yoksa yıl dönümü göç anından başlar (geçmişe fatura yok, boşluk yok). Araç yükseltmesi yıl dönümünü sıfırlamaz.
- **Borç:** yetersiz serbest nakit → kalan tutar `arrears` ve `owed` listesine (FIFO) yazılır; ödeme geçmişi `log` (son 400 satır) kalıcıdır. Borçluyken ev/araç/garaj alımı ve yükseltme reddedilir. Kredi proje fonu ve teminat parası giderler için kullanılmaz (`freeCash`).
- **Al-sat istismarı:** satışta birikmiş yıllık gider (geçen süre/360 × yıllık) satış bedelinden düşülür; önizleme ve sunucu sonucu aynı fonksiyondan (`saleNet`) gelir.
- Ödeme takvimi motoru: `dueCalendar` (arayüz ekranı Aşama 6'da).
- Bildirim: gider borcu varsa günlük "Ev/araç gider borcu" bildirimi (sunucu tarama işi; dedup). Bildirime tıklayınca ilgili ekran Aşama 6'da.
- Arayüz: kartlarda aylık/yıllık ayrı, "Gider detayları", onay penceresinde aylık ve gerçek yıllık artış, borç bandı + "Borcu öde".

**Kalan / dürüst notlar:** "gerektiğinde onarım" şimdilik oyuncunun servis düğmesidir (otomatik onarım faturası yok). Çevrimdışı süre sınırı (8 sa) gider takvimini de kısıtlıyor → Aşama 9'da ayrılacak. Klan varlıklarının gider tahsili Aşama 7'de.
Testler: `tests/g05_giderler.test.ts` (10), `server/test/estatecosts.test.ts` (2).
