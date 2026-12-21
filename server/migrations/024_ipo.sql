-- Tamamlama 11 (Aşama 10 eksiği): kurgusal "halka arz" — işletme net kâr payı (%1'lik lotlar) satışı ve ikincil devir. Gerçek para/yatırım değildir; yalnız oyun parası.
alter table companies add column ipo_price_pct numeric;
alter table companies add column ipo_left_bp int not null default 0 check (ipo_left_bp >= 0);
alter table companies add column ipo_until timestamptz;
create table company_stakes (id bigserial primary key, company_id bigint not null references companies(id) on delete cascade, seller_id uuid not null references users(id) on delete cascade, bp int not null check (bp > 0),
  price numeric(30,2) not null check (price > 0), status text not null default 'acik' check (status in ('acik','satildi','iptal')), buyer_id uuid references users(id) on delete set null, expires_at timestamptz not null, created_at timestamptz not null default now(), closed_at timestamptz);
