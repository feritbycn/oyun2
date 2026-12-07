-- Aşama 4-9 için HAZIRLANMIŞ şema. Bu tabloları kullanan API'ler henüz YAZILMADI (bkz. docs/STATUS.md).

create table friendships (
  user_a uuid not null references users(id) on delete cascade,
  user_b uuid not null references users(id) on delete cascade,
  status text not null check (status in ('pending','accepted','blocked')),
  requested_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (user_a, user_b),
  check (user_a < user_b)
);

create table chat_channels (
  id bigserial primary key,
  kind text not null check (kind in ('world','clan','dm','trade','company')),
  ref_id text,
  created_at timestamptz not null default now(),
  unique (kind, ref_id)
);

create table messages (
  id bigserial primary key,
  channel_id bigint not null references chat_channels(id) on delete cascade,
  sender_id uuid references users(id) on delete set null,
  body text not null,
  reply_to bigint references messages(id) on delete set null,
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);
create index messages_channel_idx on messages (channel_id, id desc);

create table clans (
  id bigserial primary key,
  name text not null unique,
  tag text not null unique,
  description text not null default '',
  language text not null default 'tr',
  join_mode text not null default 'application' check (join_mode in ('open','application','invite','closed')),
  min_net_worth bigint not null default 0,
  min_level int not null default 0,
  min_league text,
  activity_days int,
  level int not null default 1,
  xp bigint not null default 0,
  alliance_gold bigint not null default 0 check (alliance_gold >= 0),
  treasury bigint not null default 0 check (treasury >= 0),
  trophies int not null default 0,
  war_league text not null default 'acemi',
  season_points bigint not null default 0,
  max_members int not null default 15,
  created_at timestamptz not null default now()
);

create table clan_members (
  clan_id bigint not null references clans(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role text not null check (role in ('leader','deputy','officer','member')),
  joined_at timestamptz not null default now(),
  contribution bigint not null default 0,
  primary key (clan_id, user_id),
  unique (user_id)
);
-- Her klanda en fazla 1 lider; yardımcı ve yetkili sayıları uygulama katmanında denetlenir.
create unique index one_leader_per_clan on clan_members (clan_id) where role = 'leader';

create table clan_applications (
  id bigserial primary key,
  clan_id bigint not null references clans(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  message text,
  status text not null default 'pending' check (status in ('pending','accepted','rejected','expired','cancelled')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '72 hours')
);
create table clan_invites (
  id bigserial primary key,
  clan_id bigint not null references clans(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  invited_by uuid references users(id) on delete set null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

-- Klan kasası ve İttifak Altını hareketleri (kişisel hesaba aktarım yoktur).
create table clan_ledger (
  id bigserial primary key,
  clan_id bigint not null references clans(id) on delete cascade,
  actor_id uuid references users(id) on delete set null,
  currency text not null check (currency in ('money','alliance_gold','item')),
  delta bigint not null,
  kind text not null,
  detail jsonb,
  client_tx_id text unique,
  created_at timestamptz not null default now()
);
create table clan_help_requests (
  id bigserial primary key,
  clan_id bigint not null references clans(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  kind text not null, item text, wanted int not null, collected int not null default 0,
  expires_at timestamptz not null, created_at timestamptz not null default now()
);
create table clan_upgrades (
  clan_id bigint not null references clans(id) on delete cascade,
  category text not null, level int not null default 0,
  primary key (clan_id, category)
);
create table clan_rentals (
  id bigserial primary key,
  clan_id bigint not null references clans(id) on delete cascade,
  item text not null, price bigint not null,
  starts_at timestamptz not null default now(), ends_at timestamptz not null
);
create table clan_votes (
  id bigserial primary key,
  clan_id bigint not null references clans(id) on delete cascade,
  topic text not null, payload jsonb not null,
  ends_at timestamptz not null, status text not null default 'open'
);
create table clan_vote_ballots (
  vote_id bigint not null references clan_votes(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  choice boolean not null, primary key (vote_id, user_id)
);
create table clan_wars (
  id bigserial primary key,
  kind text not null, clan_a bigint not null references clans(id), clan_b bigint not null references clans(id),
  starts_at timestamptz not null, ends_at timestamptz not null,
  score_a bigint not null default 0, score_b bigint not null default 0,
  winner bigint references clans(id), locked_roster boolean not null default false
);
create table clan_war_contributions (
  war_id bigint not null references clan_wars(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  points bigint not null default 0, primary key (war_id, user_id)
);

create table companies (
  id bigserial primary key, name text not null, created_at timestamptz not null default now()
);
create table company_partners (
  company_id bigint not null references companies(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  share_bp int not null check (share_bp between 1 and 10000),  -- baz puan: 10000 = %100
  primary key (company_id, user_id)
);

create table seasons (
  id serial primary key, starts_at timestamptz not null, ends_at timestamptz not null, name text
);
create table minigame_results (
  id bigserial primary key, user_id uuid not null references users(id) on delete cascade,
  game text not null, score int not null, mode text not null, created_at timestamptz not null default now()
);
create table ad_rewards (
  id bigserial primary key, user_id uuid not null references users(id) on delete cascade,
  placement text not null, reward_token text not null unique, granted_at timestamptz not null default now()
);
create table purchases (
  id bigserial primary key, user_id uuid not null references users(id) on delete cascade,
  product text not null, store_order_id text not null unique, verified boolean not null default false,
  created_at timestamptz not null default now()
);
create table notifications (
  id bigserial primary key, user_id uuid not null references users(id) on delete cascade,
  kind text not null, payload jsonb, read boolean not null default false, created_at timestamptz not null default now()
);
create table moderation_logs (
  id bigserial primary key, actor text not null, target_user uuid references users(id) on delete set null,
  action text not null, reason text, created_at timestamptz not null default now()
);
