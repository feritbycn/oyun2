-- Aşama 2: sunucu otoriteli oyun durumu + append-only defter + idempotency + risk kuyruğu.
create table game_state (
  user_id uuid primary key references users(id) on delete cascade,
  state jsonb not null,
  version bigint not null default 1,
  imported boolean not null default false,
  updated_at timestamptz not null default now()
);
create table game_ledger (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  tx_id uuid not null default gen_random_uuid(),
  idem_key text,
  kind text not null,                 -- cmd | accrual | import | admin
  cmd text not null,
  money_before numeric(30,2) not null, money_after numeric(30,2) not null,
  gold_before bigint not null, gold_after bigint not null,
  xp_before numeric(30,2) not null, xp_after numeric(30,2) not null,
  state_version bigint not null,
  detail jsonb,
  created_at timestamptz not null default now()
);
create index game_ledger_user_idx on game_ledger(user_id, id desc);
create unique index game_ledger_idem on game_ledger(user_id, idem_key) where idem_key is not null;
-- append-only: güncelleme ve silme engellenir
create function game_ledger_immutable() returns trigger as $$ begin raise exception 'game_ledger append-only'; end; $$ language plpgsql;
create trigger game_ledger_no_update before update on game_ledger for each row execute function game_ledger_immutable();
create table game_idem (
  user_id uuid not null references users(id) on delete cascade,
  idem_key text not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, idem_key)
);
create table risk_events (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  kind text not null, detail jsonb, status text not null default 'open',
  created_at timestamptz not null default now()
);
