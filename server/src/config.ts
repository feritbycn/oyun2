// Tüm gizli değerler ortam değişkenlerinden gelir; kaynak koda yazılmaz.
function req(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === "") throw new Error(`Ortam değişkeni eksik: ${name}`);
  return v;
}
export const config = {
  port: Number(process.env.PORT ?? 8080),
  databaseUrl: process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/patronlar",
  get jwtSecret() { return req("JWT_SECRET"); },
  get adminPassword() { return req("ADMIN_PASSWORD"); },
};

// Sunucu tarafı varsayılan denge (yönetim panelinden değiştirilebilir; istemci /v1/balance ile çeker).
export const DEFAULT_BALANCE = {
  log_price: 12,
  tree_respawn_seconds: 28,
  cash_bundle_value: 10,
  start_capacity: 5,
  player_speed: 5.2,
  collect_radius: 2.2,
  customer: { interval: 2.4, max_buy: 3, stock_limit: 60 },
  // Aşama 1 istemcisinde makul bir oyuncunun üretebileceği en yüksek net kazanç (₺/sn). Üzeri şüpheli sayılır.
  max_income_per_second: 400,
  income_grace: 20000,
  // Yeni konsept: bir oyun günü (1 gerçek dk) içinde servetin en fazla bu oranı kadar büyüyebilir.
  max_daily_growth: 0.3,
  // Hesabın ilk senkronunda kabul edilen en yüksek net servet (üstü şüpheli sayılır, yönetici inceler).
  max_first_sync: 2_000_000,
};
