import type { GameState } from "../src/engine/types";
/** Test yardımcısı: 30 günlük doğrulanmış gelir geçmişi ve kazanılmış özkaynak olan "tecrübeli" oyuncu (kredi kuralları için). */
export function season(s: GameState, dailyNet = 4000, equity = 2_000_000): GameState {
  const day = Math.floor(s.day);
  s.ledger = Array.from({ length: 30 }, (_, i) => ({ day: day - 29 + i, income: dailyNet * 4, salary: dailyNet * 0.2, opex: dailyNet * 2.8, collected: dailyNet }));
  s.core = Math.max(s.core ?? 0, equity); return s;
}
