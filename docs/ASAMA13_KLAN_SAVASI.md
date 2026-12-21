# Aşama 13 — Klan savaşı: şehir hâkimiyeti (durum: DEVAM EDİYOR, kısmi)

Kod: `server/src/clanwar.ts`, `migrations/013_clanwar.sql`, motor (`economy.ts`: şehir bazlı baz kâr + hâkimiyet bonusu), `game.ts` (şehir/gün kâr kovaları, olay kaydı); arayüz `ui/cwui.tsx` (İşletmeler → "Klan savaşı · Şehir hâkimiyeti").
Testler: `server/test/clanwar.test.ts` (7).

## Yapıldı
- **Takvim (UTC):** Pazartesi = kayıt; Salı 00:00 → sonraki Pazartesi 00:00 = 6 günlük savaş. Kayıt yalnız lider/yardımcı, yalnız Pazartesi, hedef şehirde ≥5 uygun üye (üyelik ≥48 sa + o şehirde aktif/duraklatılmamış şube) şartıyla.
- **Kilit (savaş başlangıcı):** ≤10 kişilik kadro (en eski üyeler) ve üye başına kâr hedefi SABİTLENİR (yeni giren üye sonraki hafta); kadro boyutuna göre küçük (5–7) / büyük (8–10) grup; aynı şehir+grupta ≥2 klan yoksa savaş yok → "nötr/antrenman", sahte rakip yok. Tek sefer (kilit tablosu).
- **Puan:** üye/gün A hedef şehirde baz net kâr 0–60 + B hedef şehir sözleşme teslimatı 0–40 (teslimat başına 20, sözleşme-gün tekil) + C yeni ekipman seviyesi/istihdam 0–30 (tekil, (işletme, seviye/kadro) başına bir kez; kov-yeniden işe al döngüsü puan vermez) + D günlük görev 0–20; gün tavanı 150. Klan = (üye toplamı ÷ kadro) × 10 (kadro büyüklüğü normalize; tavan 9.000) + 4 ortak proje × 250 (teslimat, ekipman, istihdam, kâr hedefi; harcama değil üretim/teslimat doğrulanır). Kredi, hediye, reklam/boost, hâkimiyet bonusu, sıralama ödülü puan değildir (baz kâr sayacı bonusları hariç tutar). Ayrılan üyenin önceki katkısı kalır, yenisi yok.
- **Eşitlik:** daha fazla katkıda bulunan üye → proje sayısı → hedef puana erken ulaşma → klan kimliği.
- **Bitiş/ödül:** her (hafta, şehir, grup) TEK sefer; 1. klan kasasına 2.000 TL, 2. 1.000, 3. 500 (kasa defteri `war_reward`); katkı eşiğini (≥150 puan) geçen ve hâlâ kadroda olan üyeye 200 TL + 2 altın (2.: 100+1, 3.: 50) cüzdana atomik, kimlik anahtarlı; ≥3 katkıcısı olmayan (AFK) klana ödül yok. 4+ para ödülü yok.
- **Hâkimiyet:** kazanan klanın katkıcı üyeleri hedef şehirdeki işletmelerinde 1 hafta +%3 baz gelir (üst sınır %5, yığılmaz, süre bitince otomatik kapanır, puana/sıralamaya dahil edilmez).
- **Arayüz/API:** durum (zamanlayıcı, canlı skor, günlük katkı dökümü, kurallar), hâkimiyet listesi, geçmiş, klan kasasına bağış (100–50.000 TL/gün, defterli, idempotent). **Admin:** savaş/klan/sonuç görünümü, sonuçlanmamış savaşı gerekçeyle iptal, denetim logu; sonuçlanmış savaş salt okunur. Saatlik/10 dk cron + istek anında kilit/sonuçlandırma.

## YAPILMADI / SINIRLI (dürüst durum)
- Klan kasası harcaması (iki yetkili onayı), ortak klan işletmesi/tesisi, kasadan geri çekme YOK; kasa yalnız bağış ve savaş ödülü alıyor. Bağış limitleri sabit (yapılandırılamaz).
- Her klan tek hedef şehir (admin 1–3 şehir, ülke kademesi, ülke/sezon finalleri (4 hafta), bölge lideri/şehir bireysel lideri, klan başarıları YOK). Yalnız Türkiye illeri (1–81); yabancı ülke şehirleri yok.
- Harita: renkli sınırlı harita yok; hâkimiyet LİSTE olarak (klan etiketi + bitiş tarihi). Savaş UI'sinde klan rütbe listesi ve kazanma şartı metni sınırlı; skor 15 sn'de bir yenilenir (anlık değil).
- Kayıt teminatı/iade yok. Admin ayarları (kadro boyutu, tavanlar, ödül, test savaşı, refund, anlaşmazlık, anti-collusion) kodda sabit; yalnız iptal ve denetim logu var. B puanı yalnız NPC sözleşme teslimatı (oyuncular arası ticaret puanı yok → self-trade riski sıfır ama kapsam dar). Kadro otomatik (en eski üyeler), lider seçimi yok. Çoklu hesap/AFK tespiti yalnız "≥3 katkıcı" ve mevcut işaretli hesap hariç tutma.
- Gerçek PostgreSQL ve çoklu örnek cron testi yok (PGlite); cihaz testi yok.

## Tamamlama turu: kasa harcaması
`server/src/treasury.ts`, migration 017, `server/test/treasury.test.ts` (2 test). Lider 'üye desteği' önerir (≥1000 TL); lider dışındaki üyelerin en az %50'si 48 saat içinde onaylar; kasadan üyelere eşit pay (üye başı ≤5.000 TL) tek işlemde dağıtılır, kasa negatif olamaz; haftada 1; en az 5 üye; çoğunluk reddederse teklif düşer. Sıralamayı etkilemez (core sayacı değişmez). Eksik: kasa ile başka harcama türü yok, ortak klan işletmesi ve ülke finalleri yok, arayüz cihazda denenmedi.
