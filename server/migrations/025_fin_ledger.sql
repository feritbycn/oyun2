-- 20 aşama / Aşama 2: çift taraflı, dengeli finans defteri (yeni muhasebe; eski game_ledger yerinde kalır, ona dokunulmaz).
-- Para birimi: TL, en küçük birim kuruş (bigint, pozitif). Defter append-only; düzeltme yalnız ters kayıtla yapılır.
create table fin_accounts (
  id bigserial primary key,
  owner_type text not null check (owner_type in ('player','clan','vendor','tax','system')),
  owner_id text not null,
  kind text not null check (kind in ('cash','escrow','deposit','stock','equipment','payable','receivable','loan_principal','revenue','expense','equity','sink')),
  currency text not null default 'TRY',
  created_at timestamptz not null default now(),
  unique (owner_type, owner_id, kind, currency)
);
create table fin_txn (
  id bigserial primary key,
  idem_key text not null unique,
  category text not null,
  source_id text,
  game_period text,
  settlement_due timestamptz,
  state text not null default 'posted' check (state in ('posted','reversed')),
  total_minor bigint not null check (total_minor > 0),
  reverses bigint references fin_txn(id),
  occurred_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table fin_entry (
  id bigserial primary key,
  txn_id bigint not null references fin_txn(id),
  account_id bigint not null references fin_accounts(id),
  side text not null check (side in ('debit','credit')),
  amount_minor bigint not null check (amount_minor > 0)
);
create index fin_entry_txn on fin_entry(txn_id);
create index fin_entry_acc on fin_entry(account_id);
create unique index fin_txn_source_period on fin_txn(category, source_id, game_period) where source_id is not null and game_period is not null and reverses is null;   -- aynı kalem/dönem iki kez tahsil edilmez
create table fin_rejected (id bigserial primary key, idem_key text, category text, reason text not null, detail jsonb, created_at timestamptz not null default now());
create function fin_immutable() returns trigger as $$ begin
  if tg_table_name = 'fin_txn' and tg_op = 'UPDATE' then
    if old.state = 'posted' and new.state = 'reversed' and old.id = new.id and old.total_minor = new.total_minor and old.idem_key = new.idem_key then return new; end if;
  end if;
  raise exception 'fin defteri append-only';
end; $$ language plpgsql;
create trigger fin_txn_ro before update or delete on fin_txn for each row execute function fin_immutable();
create trigger fin_entry_ro before update or delete on fin_entry for each row execute function fin_immutable();
create trigger fin_rejected_ro before update or delete on fin_rejected for each row execute function fin_immutable();
-- Zamanlanmış işler için kira (lease) kilidi: çok örnekli çalışmada aynı iş iki kez koşmaz, çöken iş süre dolunca devralınır.
create table job_leases (name text primary key, holder text not null, leased_until timestamptz not null, runs bigint not null default 0, last_error text);
