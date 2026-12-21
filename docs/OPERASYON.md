# Operasyon el kitabı (Aşama 15)

**Sağlık**: Admin → Sağlık. `weekly_unclosed` doluysa hafta kapanmamış: Haftalık sıralama sekmesinden kapat (kapanış tek seferliktir, tekrar ödül vermez). `clanwar_unsettled` için klan savaşı denetimine bak.
**Bakım**: Admin → Bakım/Sürüm; mesaj zorunlu. Açınca oyuncu yazma istekleri 503 döner, veri korunur. Bitince kapat.
**Zorunlu güncelleme**: asgari sürümü yükselt + gerekçe yaz; yalnız ciddi hata/güvenlik için.
**Yönetici ekleme**: yalnız super; parola ≥10 karakter; işi bitene devre dışı bırak. Önyükleme parolasını (`ADMIN_PASSWORD`) üretimde güçlü tut ve mümkünse yalnız ilk kurulumda kullan.
**Hediye kodu**: küçük kodları economy, büyükleri super açar; her kod denetim kaydındadır; yanlış kod → "Kapat".
**Hesap silme/dışa aktarma**: oyuncu kendisi yapar; destek talebinde kimlik doğrulaması olmadan başkası adına işlem yapma.
**Yedekleme**: `pg_dump` ile günlük yedek önerilir; **geri yükleme prosedürü bu projede test edilmedi** — canlıya çıkmadan önce bir kopya veritabanında dene.
**Olay anı**: önce bakım modu, sonra `admin_audit` + `game_ledger` ile inceleme; kimsenin servetini sessizce silme, şüpheliyi inceleme kuyruğuna al.
