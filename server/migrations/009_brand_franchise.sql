-- Aşama 8: marka kaydı (benzersiz kod/isim) ve oyuncular arası franchise sözleşmeleri (sanal oyun parası)
create table brands (
  code text primary key,
  user_id uuid not null unique references users(id) on delete cascade,
  name text not null,
  color text not null,
  logo text not null,
  created_at timestamptz not null default now()
);
create unique index brands_name_lower on brands (lower(name));

create table franchise_contracts (
  id uuid primary key default gen_random_uuid(),
  brand_code text not null references brands(code) on delete cascade,
  owner_id uuid not null references users(id) on delete cascade,
  franchisee_id uuid not null references users(id) on delete cascade,
  fee numeric(30,2) not null check (fee >= 0),
  pct numeric(5,4) not null check (pct >= 0 and pct <= 0.10),
  term_days int not null check (term_days between 7 and 90),
  status text not null default 'teklif' check (status in ('teklif','aktif','bitti','iptal','reddedildi')),
  biz_uid text,
  collected numeric(30,2) not null default 0,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  check (owner_id <> franchisee_id)
);
create index franchise_owner on franchise_contracts(owner_id);
create index franchise_franchisee on franchise_contracts(franchisee_id);
