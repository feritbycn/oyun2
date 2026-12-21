-- Aşama 9: oyuncu pazarı (escrow), pazarlık, açık artırma, ihale. Sanal oyun parası.
create table market_config (
  id int primary key check (id = 1),
  fee_pct numeric(5,4) not null default 0.04 check (fee_pct between 0.03 and 0.06),
  band_lo numeric(6,3) not null default 0.5,
  band_hi numeric(6,3) not null default 2.0,
  max_listings int not null default 30,
  updated_at timestamptz not null default now()
);
insert into market_config(id) values (1);

create table market_listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references users(id) on delete cascade,
  biz_uid text not null, pid text not null,
  qty int not null check (qty >= 0), unit_price numeric(30,2) not null check (unit_price > 0),
  cost_basis numeric(30,4) not null default 0,
  city int not null default 0, country text not null default 'TR',
  status text not null default 'acik' check (status in ('acik','satildi','iptal','bitti')),
  created_at timestamptz not null default now(), expires_at timestamptz not null
);
create index market_listings_open on market_listings(status, pid, unit_price);

create table market_trades (
  id bigserial primary key, listing_id uuid, buyer_id uuid not null, seller_id uuid not null, pid text not null,
  qty int not null, unit_price numeric(30,2) not null, fee numeric(30,2) not null, kind text not null default 'liste',
  created_at timestamptz not null default now()
);
create index market_trades_pid on market_trades(pid, created_at);

create table market_offers (
  id uuid primary key default gen_random_uuid(), listing_id uuid not null references market_listings(id) on delete cascade,
  buyer_id uuid not null references users(id) on delete cascade, biz_uid text not null,
  qty int not null check (qty > 0), unit_price numeric(30,2) not null check (unit_price > 0), escrow numeric(30,2) not null,
  status text not null default 'acik' check (status in ('acik','kabul','red','geri','bitti')),
  created_at timestamptz not null default now(), expires_at timestamptz not null
);

create table auctions (
  id uuid primary key default gen_random_uuid(), seller_id uuid not null references users(id) on delete cascade,
  biz_uid text not null, pid text not null, qty int not null check (qty > 0), cost_basis numeric(30,4) not null default 0,
  start_price numeric(30,2) not null, min_inc_pct numeric(5,4) not null default 0.02,
  current_bid numeric(30,2) not null default 0, bidder_id uuid references users(id), bidder_biz text,
  ends_at timestamptz not null, ext int not null default 0,
  status text not null default 'acik' check (status in ('acik','bitti','iptal')), created_at timestamptz not null default now()
);
create table auction_bids (id bigserial primary key, auction_id uuid not null references auctions(id) on delete cascade, bidder_id uuid not null, amount numeric(30,2) not null, created_at timestamptz not null default now());

create table tenders (
  id text primary key, kind text not null, tier text not null, title text not null, min_level int not null, sector text not null, min_staff int not null,
  budget numeric(30,2) not null, exec_pct numeric(5,4) not null, delivery_max int not null,
  closes_at timestamptz not null, status text not null default 'acik' check (status in ('acik','secildi','bos'))
);
create table tender_bids (
  id uuid primary key default gen_random_uuid(), tender_id text not null references tenders(id) on delete cascade, user_id uuid not null references users(id) on delete cascade,
  biz_uid text not null, price numeric(30,2) not null, delivery_days int not null, quality numeric(6,4) not null, score numeric(8,3) not null, deposit numeric(30,2) not null,
  status text not null default 'acik' check (status in ('acik','kazandi','kaybetti')), created_at timestamptz not null default now(), unique (tender_id, user_id)
);
create table tender_contracts (
  id uuid primary key default gen_random_uuid(), tender_id text not null references tenders(id), user_id uuid not null references users(id) on delete cascade, biz_uid text not null,
  price numeric(30,2) not null, exec_cost numeric(30,2) not null, deposit numeric(30,2) not null, delivery_days int not null, paid int not null default 0,
  starts_at timestamptz not null, status text not null default 'aktif' check (status in ('aktif','tamam','iptal'))
);
create table market_idem (user_id uuid not null, key text not null, response jsonb not null, primary key (user_id, key));
