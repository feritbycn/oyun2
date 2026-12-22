-- Aşama 17/20: kira indirimi ödüllü reklamı + Google Play Billing sunucu doğrulama altyapısı.
alter table ad_sessions drop constraint if exists ad_sessions_kind_check;
alter table ad_sessions add constraint ad_sessions_kind_check check (kind in ('cash','gold','boost','rent'));
alter table ad_sessions add column if not exists target text;                                   -- kira indirimi: fatura id
alter table lease_invoices add column discount_minor bigint not null default 0 check (discount_minor >= 0);
alter table lease_invoices add column discount_src text;
create unique index if not exists ad_sessions_rent_target on ad_sessions (target) where kind='rent' and status in ('started','verified','claimed');
create table store_catalog (sku text primary key, gold int not null check (gold > 0 and gold <= 100000), title text not null, active boolean not null default true, sort int not null default 0, updated_at timestamptz not null default now());
-- Fiyat/para birimi TUTULMAZ: mağazadan (Play) yerelleştirilmiş gelir.
insert into store_catalog(sku, gold, title, sort) values ('gold_100',100,'100 Altın',1),('gold_250',250,'250 Altın',2),('gold_500',500,'500 Altın',3),('gold_1000',1000,'1000 Altın',4),('gold_2500',2500,'2500 Altın',5),('gold_5000',5000,'5000 Altın',6);
create table store_purchases (id bigserial primary key, user_id uuid not null references users(id), sku text not null, purchase_token text not null unique, order_id text unique, gold int not null,
  status text not null default 'granted' check (status in ('granted','revoked')), env text not null default 'prod' check (env in ('prod','sandbox')), revoked_gold int not null default 0, gold_debt int not null default 0,
  created_at timestamptz not null default now(), revoked_at timestamptz, note text);
create index store_purchases_user on store_purchases (user_id, created_at desc);
