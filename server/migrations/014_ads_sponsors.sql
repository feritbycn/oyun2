-- Aşama 14: sunucu doğrulamalı ödüllü reklam, sponsor/kampanya modülü.
create table ad_sessions (nonce text primary key, user_id uuid not null references users(id) on delete cascade, kind text not null check (kind in ('cash','gold','boost')), status text not null default 'started' check (status in ('started','verified','claimed','failed','cancelled')),
  mode text not null, transaction_id text unique, created_at timestamptz not null default now(), verified_at timestamptz, claimed_at timestamptz, reason text);
create index ad_sessions_user on ad_sessions (user_id, created_at desc);
create table sponsors (id bigserial primary key, company text not null, contact text, permit_note text, notes text, created_at timestamptz not null default now());   -- contact/permit_note/notes ÖZEL (yalnız admin)
create table sponsor_campaigns (id bigserial primary key, sponsor_id bigint not null references sponsors(id), title text not null, label text not null default 'Reklam / Sponsorlu', description text not null default '',
  image_url text, click_url text, countries text[] not null, cities int[] not null default '{}', langs text[] not null default '{}', starts_at timestamptz not null, ends_at timestamptz not null,
  priority int not null default 0, freq_cap int not null default 5, status text not null default 'draft' check (status in ('draft','approved','paused','archived')), is_demo boolean not null default false,
  budget_note text, created_at timestamptz not null default now(), check (ends_at > starts_at));
create table sponsor_events (id bigserial primary key, campaign_id bigint not null references sponsor_campaigns(id), user_id uuid not null references users(id) on delete cascade, kind text not null check (kind in ('view','click')),
  city int, day text not null, created_at timestamptz not null default now());
create index sponsor_events_c on sponsor_events (campaign_id, kind, day);
create index sponsor_events_u on sponsor_events (campaign_id, user_id, kind, day);
