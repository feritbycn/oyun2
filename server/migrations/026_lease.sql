-- 20 aşama / Aşama 3: kiralık mekânlar. Ticari mekân kiralıktır; sahiplik yok. Para kuruş (bigint). Geriye uyumlu: eski satın alınmış işletmelere dokunulmaz.
create table lease_cfg (id int primary key check (id = 1), infl_bp int not null default 800, raise_min_bp int not null default 0, raise_max_bp int not null default 2000, growth_share_bp int not null default 2500, grace_days int not null default 3, notice_days int not null default 7, max_open int not null default 3);
insert into lease_cfg(id) values (1);
create table leases (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  biz_uid text not null, sector text not null, city int not null, tier int not null, zone text not null,
  deposit_minor bigint not null check (deposit_minor >= 0),
  rents jsonb not null,                       -- yıl indeksine göre aylık kira (kuruş); dizi yıllık zamla uzar, geçmiş geriye dönük değişmez
  notice jsonb,                               -- son zam bildirimi: {year, bp, why, from, to, at}
  start_ms bigint not null, status text not null default 'active' check (status in ('active','suspended','closed')),
  paused_by_lease boolean not null default false, closed_at timestamptz, created_at timestamptz not null default now()
);
create unique index leases_active_biz on leases(user_id, biz_uid) where status <> 'closed';
create table lease_invoices (id bigserial primary key, lease_id bigint not null references leases(id), month int not null, amount_minor bigint not null check (amount_minor > 0), due_ms bigint not null, status text not null default 'open' check (status in ('open','paid','settled')), paid_ms bigint, unique (lease_id, month));
create table lease_rev (lease_id bigint not null references leases(id), month int not null, earned_minor bigint not null, primary key (lease_id, month));
