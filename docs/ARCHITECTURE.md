# Mimari

```
game/ (Godot 4.3, GDScript, GL Compatibility)
  autoload: Config (balance.json) · Loc (lang/*.json) · Models (GLB yükleme) · Sfx (üretilen sesler)
            Game (para, taşıma, geliştirme, bölge, servet/lig, kayıt, işlem defteri) · Net (sunucu istemcisi)
  main.gd  → World (arazi, ışık, gün/gece, yağmur, dekor) + Player + SellPoint(ler) + UnlockZone(lar) + Worker(lar) + HUD
server/ (Fastify + PostgreSQL)   admin/ (statik panel, /panel/)
```

- **Veri güdümlü:** fiyatlar, süreler, bölge maliyetleri, ligler `game/data/balance.json`; çevrimiçi iken sunucudan gelen değerlerle üzerine yazılır.
- **Yeni sektör eklemek:** `balance.json` → `zones` listesine yeni bölge; `main.gd` → `_apply_zone` içinde yeni `kind`; yeni üretim zinciri için `entities/` altında yeni bir işletme betiği.
- **Para akışı:** tek kapı `Game.add_money/spend`; her hareket `ledger` kaydı üretir (benzersiz kimlik), `Net.push_progress` ile sunucuya gider.
- **Performans:** dekor `MultiMesh` ile (çizim çağrısı azdır), para desteleri tek `MultiMesh`, gölgeler kaliteye göre kapanır, çözünürlük ölçeği ayarlanır.
