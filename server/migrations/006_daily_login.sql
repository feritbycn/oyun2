-- Günlük giriş ödülü: gün ve saat SUNUCUDA (İstanbul saati) izlenir; telefon saati kullanılmaz.
create table daily_login (
  user_id uuid primary key references users(id) on delete cascade,
  last_day text not null,
  streak int not null default 1,
  total int not null default 1,
  updated_at timestamptz not null default now()
);
