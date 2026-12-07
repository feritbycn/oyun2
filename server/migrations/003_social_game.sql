-- Hesap aktarma, bulut kayıt, dönemlik sıralama, klan görünümü, klan günlüğü, yönetici para yüklemesi.
alter table users add column display_name text;
alter table clans add column emblem text not null default 'shield';
alter table clans add column banner_color text not null default '#1d3a86';
alter table clans add column cover text not null default 'skyline';

-- Klan giriş/çıkış/atma/değişiklik kayıtları (klan silinse de kalır).
create table clan_log (
  id bigserial primary key,
  clan_id bigint,
  clan_name text,
  user_id uuid references users(id) on delete set null,
  actor_id uuid references users(id) on delete set null,
  kind text not null,
  detail jsonb,
  created_at timestamptz not null default now()
);
create index clan_log_user_idx on clan_log (user_id, id desc);
create index clan_log_clan_idx on clan_log (clan_id, id desc);

-- Dönem başı servet: günlük/aylık kazanç = güncel doğrulanmış servet - dönem başı servet.
create table score_snapshots (
  user_id uuid not null references users(id) on delete cascade,
  period text not null,          -- d:2026-12-07 / m:2026-12
  start_worth bigint not null,
  primary key (user_id, period)
);

create table transfer_codes (
  code text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);
create table cloud_saves (
  user_id uuid primary key references users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create table account_events (
  id bigserial primary key,
  user_id uuid references users(id) on delete cascade,
  kind text not null,
  detail jsonb,
  created_at timestamptz not null default now()
);
create index account_events_user_idx on account_events (user_id, id desc);

create table admin_grants (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  amount bigint not null check (amount > 0 and amount <= 1000000000000),
  note text,
  admin text not null,
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);
create index admin_grants_user_idx on admin_grants (user_id, claimed_at);
