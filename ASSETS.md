# Varlık Kaynakları ve Lisanslar

Bu projedeki **tüm 3B modeller** ücretsiz, açık ve ticari kullanıma uygun **CC0 1.0 (Kamu Malı)** lisanslı
Kenney ve Quaternius paketlerindendir. CC0 atıf zorunlu kılmaz; yine de teşekkür ederiz.

| Kaynak | Lisans | Adres |
|---|---|---|
| Kenney (Mini Characters, Car Kit, Nature Kit, City Kit Commercial, Food Kit, ...) | CC0 1.0 | https://kenney.nl |
| Quaternius (low-poly modeller) | CC0 1.0 | https://quaternius.com |
| Baloo 2 yazı tipi | SIL OFL 1.1 | https://github.com/EkType/Baloo2 |

## Nereden alındı?

Bu geliştirme ortamında kenney.nl / quaternius.com / poly.pizza sitelerine erişim yoktu. Bu nedenle modeller,
bu paketlerin CC0 kopyalarını derleyip sunan **`@netforge/asset-library-files` v0.2.0** (npm) paketinden alındı.
Paketin kendi `NOTICE` dosyası, her paketin yazarını ve CC0 doğrulamasını listeler. Bu dosya
`game/assets/licenses/NETFORGE-NOTICE.txt` olarak, CC0 yasal metni `game/assets/licenses/CC0-1.0.txt` olarak projeye eklendi.

**Doğrulama notu:** Tek tek modellerin hangi Kenney/Quaternius paketinden geldiği bu paketin dizininde dosya bazında
yazılı değil; yalnızca paket bazında CC0 doğrulaması var. Ticari yayından önce, kritik modelleri (özellikle karakterler)
kenney.nl / quaternius.com üzerindeki orijinal paket sayfalarındaki lisans metniyle bir kez karşılaştırmanızı öneririz.

## Dönüştürme

Kaynak GLB dosyaları `meshopt` ile sıkıştırılmıştı; Godot 4 bu uzantıyı okuyamadığı için
`tools/prepare_assets.mjs` betiği ile (glTF-Transform) sıkıştırma açıldı ve vertex nicemleme kaldırıldı.
Geometri, doku ve animasyonlar değiştirilmedi.

## Prosedürel (hazır model olmayan) öğeler

- **Para destesi:** Kodla üretilen yeşil deste (bkz. `game/scripts/core/fx.gd`). Hazır CC0 para destesi modeli bulunamadı.
- Zemin gölgelendiricisi, yollar, yağmur ve parçacıklar kodla üretilir.
- **Sesler:** `game/scripts/core/sfx.gd` içinde çalışma anında üretilir; ses dosyası yoktur.

## Kullanılan model dosyaları

`game/assets/models/` içindeki dosyalar (`orijinal-sha256` = paketin dizinindeki optimize dosyanın özeti):

| Model | KB (dönüştürülmüş) | orijinal-sha256 (ilk 16) |
|---|---|---|
| axe | 57 | 31fc17e216afbf42 |
| barrel | 4 | 98dc9342b229763a |
| barrels | 7 | 8d79e2200088abda |
| building_a | 67 | 8eeb41373632a5e1 |
| building_b | 68 | effdff1729c11308 |
| building_c | 62 | 43c5fb342706f006 |
| building_d | 59 | f6d9a66fe2073861 |
| building_e | 82 | 5a37dc710880c7e8 |
| building_f | 90 | 62cfca3789f285d5 |
| building_g | 102 | e63fdec09bdb2a7d |
| building_h | 78 | f77c97924daab494 |
| bush | 3 | 682a79f4df51bbf9 |
| bush_large | 4 | 3866b5d14340c378 |
| campfire | 11 | d5e2868856f2f96a |
| chest | 92 | 6aa463131c39f6b3 |
| coin | 21 | 445deaefd7ef2b4a |
| crate | 41 | 65ccc2829b6da1ca |
| delivery_van | 75 | 1a98a2c08bcad24d |
| digger | 116 | 5034418fa74fb137 |
| fence | 4 | 3ceb7f51e1f38431 |
| flower_red | 5 | ca591d7f367c205b |
| generator | 17 | 773d7547a6674552 |
| generator_large | 8 | 9a51c2b5bd1f69ec |
| log | 5 | 9fe589fdeb55383a |
| mini_female_a | 121 | 20624d1b19423ac8 |
| mini_female_b | 111 | d116f74b076892e1 |
| mini_female_c | 112 | 0bc906e4b8e93afd |
| mini_female_d | 115 | fb8369718489dc09 |
| mini_female_e | 112 | cd079f105adf221f |
| mini_female_f | 116 | 304be80045a74d71 |
| mini_male_a | 111 | d3ddd36feb5b27ce |
| mini_male_b | 111 | ca4c27f8e0803817 |
| mini_male_c | 117 | 1c2877e852de7330 |
| mini_male_d | 111 | eb75827cc40dc13d |
| mini_male_e | 112 | ebdb0bc18b47b4e0 |
| mini_male_f | 112 | 4e63771952913026 |
| mushroom_red | 3 | 9a02bde6eb5aecb2 |
| pumpkin | 18 | eb30478ba66696b6 |
| rock_large | 5 | 2c9d61bc3d1f4919 |
| rock_small | 2 | 44d67e6ae2dd8d46 |
| rock_tall | 8 | 1b7c06187c64ccbd |
| stump | 4 | 578837811cd269a4 |
| tent | 10 | 6645843458414744 |
| tractor | 91 | 9f2949b20b81a158 |
| tree_autumn | 12 | 0b788f62040b71c2 |
| tree_dark | 6 | 4e7cf3d344724190 |
| tree_fat | 4 | f360b11e4ca93fef |
| tree_oak | 10 | 874b530b24d92f9c |
| tree_palm | 11 | 2b2efb937beed9d4 |
| tree_pine | 10 | 29abd5450f000b0e |
| tree_pine_tall | 7 | af4a0ea29ad3463c |
| truck | 68 | cdf209ba55d80e52 |
| truck_flat | 73 | c1fbbd0461229c94 |
