-- Aşama 15/20: klan ortak ekonomisi. Klan, kendi oyun durumuna (game_state) sahip bir SİSTEM hesabıyla çalışır (kiralık işletme, üretim, personel, ev/araç, aynı motor).
-- Sistem hesabı sıralamalardan hariçtir (is_test). Klan kasası kişisel bakiyeyle karışmaz; klandan kişisel hesaba para çekilemez.
alter table clans add column sys_user uuid references users(id) on delete set null;
create table clan_cfg (id int primary key default 1 check (id = 1), approval_threshold numeric(20,2) not null default 100000 check (approval_threshold >= 0), approvals_needed int not null default 2 check (approvals_needed between 1 and 5),
  expiry_hours int not null default 24 check (expiry_hours between 1 and 168), donate_weekly numeric(20,2) not null default 100000, gold_weekly int not null default 3000, updated_at timestamptz not null default now());
insert into clan_cfg(id) values (1);
-- Harcama/komut önerileri: eşik üstü işlemler iki yetkili onayı ister; yürütme tek transaction, benzersiz anahtar, çift harcama yok.
create table clan_proposals (
  id bigserial primary key, clan_id bigint not null references clans(id) on delete cascade, proposer uuid not null references users(id) on delete cascade,
  cmd text not null, args jsonb not null default '{}', est_cost numeric(30,2) not null default 0, note text not null default '',
  status text not null default 'pending' check (status in ('pending','executed','expired','rejected','failed')),
  key text not null, created_at timestamptz not null default now(), ends_at timestamptz not null, executed_at timestamptz, result text,
  unique (clan_id, key)
);
create table clan_proposal_votes (proposal_id bigint not null references clan_proposals(id) on delete cascade, user_id uuid not null references users(id) on delete cascade, approve boolean not null, at timestamptz not null default now(), primary key (proposal_id, user_id));
create index clan_proposals_open on clan_proposals(clan_id, status);
