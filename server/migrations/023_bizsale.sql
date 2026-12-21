-- Tamamlama 10 (Aşama 9 eksiği): işletme satışı (oyuncular arası). İşletme ilanla birlikte satıcının durumundan çıkıp emanete alınır; iptal/süre dolunca geri döner.
create table biz_sales (
  id uuid primary key default gen_random_uuid(), seller_id uuid not null references users(id) on delete cascade, snapshot jsonb not null, price numeric(30,2) not null check (price > 0),
  sector text not null, city int not null, status text not null default 'acik' check (status in ('acik','satildi','iptal','suresi_doldu')), buyer_id uuid references users(id) on delete set null,
  expires_at timestamptz not null, created_at timestamptz not null default now(), closed_at timestamptz
);
create index biz_sales_open on biz_sales (status, expires_at);
