-- Aşama 3: hesap, ekonomi, işlem defteri, denge ayarları, yönetici kayıtları.

create table users (
  id uuid primary key default gen_random_uuid(),
  device_id text not null unique,
  username text unique,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  banned_until timestamptz,
  muted_until timestamptz,
  flagged boolean not null default false,
  flag_reason text
);

create table player_economy (
  user_id uuid primary key references users(id) on delete cascade,
  money bigint not null default 0 check (money >= 0),
  reported_net_worth bigint not null default 0,
  validated_net_worth bigint not null default 0,
  stats jsonb not null default '{}'::jsonb,
  last_sync timestamptz not null default now(),
  rev bigint not null default 0
);
create index player_economy_rank_idx on player_economy (validated_net_worth desc);

-- Her para hareketi benzersiz bir istemci işlem kimliği taşır; tekrar gönderim etkisizdir (idempotent).
create table money_ledger (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  client_tx_id text not null,
  delta bigint not null,
  reason text not null,
  balance_after bigint,
  client_time timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, client_tx_id)
);
create index money_ledger_user_idx on money_ledger (user_id, created_at desc);

create table balance_config (
  id int primary key default 1 check (id = 1),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);

create table admin_audit (
  id bigserial primary key,
  actor text not null,
  action text not null,
  target text,
  detail jsonb,
  created_at timestamptz not null default now()
);
