# Aşama 3/10 — Modern profil

Durum: **DEVAM EDİYOR** (motor+sunucu+arayüz+test hazır; tarayıcıda 390 px ekranda görsel kontrol yapıldı, gerçek Android cihazda denenmedi).

- Başlık kartı: avatar, kullanıcı adı, lig, seviye, klan adı + simgesi, toplam net servet, serbest nakit (kredi/teminat fonu hariç), prestij, haftalık sıra (sunucu bağlı değilse "sunucu yok").
- 12 ikonlu kart ve gerçek sayılar: İşletmelerim, Garajım (araç/kapasite), Evlerim, Gayrimenkullerim, Yatırımlarım, Koleksiyonum, Finans merkezim, Banka, Başarılarım, Bildirimler (sunucudaki okunmamış), Mağaza, Ayarlar. Her kart ilgili ekranı açar.
- **Dürüst not:** "Finans merkezim" şimdilik Banka ekranını açar; gerçek finans merkezi Aşama 6'dadır. Kart "—" gösterir, uydurma veri yok.
- Dil seçimi profil ana ekranından kaldırıldı; Ayarlar'daki Dil bölümünde duruyor.
- Vitrin: favori araç (Garajım ★) ve favori ev (Evlerim "Vitrine koy"; seçilmezse ikamet evi) görselli kart olarak. Yeni komut `setFavHome`.
- Diğer oyuncunun profili: sunucu, yalnız gizlilik izin verdiği kategoriden vitrin + araç/ev görsel kartlarını döndürür; gizli kategori yanıta hiç girmez; bakiye/borç yok. Klan adı/simgesi görünür.
- `GET /v1/me/header` (kimlik gerekir): klan simgesi + haftalık sıra (test/işaretli hesaplar sıralamada sayılmaz).
- Gizlilik sistemi (Herkes/Arkadaşlar/Klan/Yalnız ben) korunur; eski kayıtlar etkilenmez.
- Testler: `tests/g03_profil.test.ts` (5), `server/test/profile.test.ts` (+1).

Kalan: gerçek cihaz testi; koleksiyon (lüks eşya) görselleri yok (simge gösterilir); haftalık sıra yalnız sunucu bağlıyken.
