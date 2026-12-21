-- Aşama 15: operasyon, yönetim rolleri, hediye kodları, geri bildirim, analitik, bakım/sürüm.
alter table daily_login add column grace_at text;
update daily_login set last_day = to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD');      -- günlük giriş gün anahtarı İstanbul'dan UTC'ye taşındı: dönem karışmasın
create table admin_users (id bigserial primary key, username text not null unique, role text not null check (role in ('super','economy','adsponsor','moderator','support','readonly')), pass_hash text not null, active boolean not null default true, created_at timestamptz not null default now());
create table gift_codes (code text primary key, money numeric not null default 0 check (money >= 0), gold int not null default 0 check (gold >= 0), max_uses int not null check (max_uses >= 1), used int not null default 0, expires_at timestamptz not null,
  active boolean not null default true, note text, created_by text not null, created_at timestamptz not null default now());
create table gift_redemptions (code text not null references gift_codes(code), user_id uuid not null references users(id) on delete cascade, at timestamptz not null default now(), primary key (code, user_id));
create table feedback (id bigserial primary key, user_id uuid references users(id) on delete set null, kind text not null check (kind in ('bug','idea','question')), text text not null, app_version text, status text not null default 'open' check (status in ('open','answered','closed')), admin_note text, created_at timestamptz not null default now());
create table user_days (user_id uuid not null references users(id) on delete cascade, day text not null, primary key (user_id, day));
create table user_events (user_id uuid not null references users(id) on delete cascade, kind text not null, at timestamptz not null default now(), primary key (user_id, kind));
create table app_config (id int primary key check (id = 1), maintenance boolean not null default false, message text not null default '', min_version text not null default '0.0.0', latest_version text not null default '0.0.0', update_reason text not null default '', updated_at timestamptz not null default now());
insert into app_config(id) values (1);
