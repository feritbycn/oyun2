# Aşama 6 — Sektör kataloğu, personel, ekipman (durum: DEVAM EDİYOR, kısmi)

## Yapıldı (testli)
- Aktif sektör: 19 eski + 36 yeni = **55** (eşik 45). Gruplar: Perakende, Oto, Sağlık (kurgusal), Üretim, Hizmet. Eski 19 sektörün değerleri değişmedi.
- Her yeni sektörde: özgün id, ad, seviye kapısı, kuruluş maliyeti, asgari kadro, uzman rol (ör. diş hekimi+asistan, fırıncı, şoför), ekipman listesi, bilet (müşteri başı), şehir/ilçe ağırlıkları (ticaret/turizm/sanayi/tarım), talep oynaklığı, mevsim, risk, büyüme, kurgusal ruhsat işareti.
- Ciro/gider kalibrasyonu motorla üretildi (`tools/gen_sectors.test.ts` → `sectors2.gen.ts`): tam kadroda ≈%22 net marj hedefi, asgari kadroda pozitif kâr, sihirbaz tahmini net>0, geri dönüş seviyeye göre (≈45–330 oyun günü).
- Stoklu ticaret (mevcut mekanik) giyim, ayakkabı, mobilya, elektronik, kuyumcu, lastik, yedek parça, optik sektörlerinde açık.
- **Ekipman sistemi** (yeni, gerçek etkili): 0–5 seviye; her seviye +%5 ciro, +%4 bakım gideri; bina seviyesi 3×(ekipman+1) ve asgari kadro şartı; maliyeti artan; sunucu komut listesinde (`upgradeEquip`).
- Sektör açma sihirbazı: arama + grup filtresi, rol/ruhsat bilgisi, tahmini ciro/gider/net kâr/geri dönüş (mevcut).

## YAPILMADI / SINIRLI (dürüst durum)
- Sektörlerin "benzersiz mekanik"i çoğunlukla **veri farkıdır** (bilet, mevsim, oynaklık, risk, rol, ağırlık). Yalnız stoklu ticaret ve ekipman ayrı mekanik. Fırında un/enerji/stok ömrü, galeride test sürüşü, diş kliniğinde randevu/koltuk kapasitesi gibi sektöre özel simülasyonlar YOK (Aşama 7'de üretim/stokla bir kısmı gelecek).
- Eklenmeyenler (PLANNED_SECTORS): kasap/giyim dışı bazı perakende (şarküteri, beyaz eşya, yapı market, kitabevi, kuru temizleme, kırtasiye, eğlence merkezi), kamyon galerisi, motosiklet, hastane, laboratuvar, süt/et işleme, kereste, mobilya/beton/plastik/elektronik fabrikası, makine, depo, temizlik, telekom, medya, finans, liman, deniz/hava/tren, rüzgâr, madencilik, ticaret, spor kulübü, uzay.
- Personel: yıldız/aday sistemi eski haliyle; uzman rol yalnız etiket (rol bazlı gelir etkisi, eğitim, terfi, moral, sözleşme, genel müdür/bölge müdürü, transfer YOK). Ekipman arızası/kiralama/otomasyon YOK; 10/20/30… seviye kapılarına ekipman şartı bağlanmadı.
- Sektöre özgü bina/ikon görseli yok (genel bina çizimi renkli tint ile). Kullanıcı moodboard görselleri henüz oyunda kullanılmadı.
- Kâr dengesi simülatörde bütün yeni sektörler için tek tek koşturulmadı; cihaz testi yok.

## Tamamlama turu: uzman personel ve eğitim
36 sektörün `role` alanı artık işlevsel: o sektörde ≥2★ adayların %40'ı **uzman** (`Worker.spec`, işi = sektörün rolü); uzman verimi ×1,10, maaşı/işe alma ücreti ×1,15. 19 rolsüz sektörde uzman çıkmaz. `trainWorker`: seviye +1, ücret = işe alım bedelinin %40'ı, tavan = min(60, 10 + 12×yıldız); sunucu komut listesine eklendi. Testli (`tests/stage6.test.ts`, `server/test/life.test.ts`). **Eksik:** uzmansız çalışmaya ceza/şart yok (denge riskinden bilerek yok: yalnız bonus); eğitim süresi/bekleme yok; ekipman arıza/kiralama ve sektöre özel mekanikler yok; ekonomi simülasyonu raporu uzman etkisiyle yeniden değerlendirilmedi (simülatör uzman işe almıyor); arayüz cihazda denenmedi.
