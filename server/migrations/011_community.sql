-- Aşama 11: kalıcı sohbet kanalları, moderasyon, çeviri önbelleği, arkadaşlık tercihleri, push altyapısı.
alter table users add column chat_country text;
alter table users add column ui_lang text;
alter table users add column show_online boolean not null default true;
alter table users add column chat_strikes int not null default 0;

create table cm_msgs (
  id bigserial primary key, channel text not null, user_id uuid not null references users(id) on delete cascade,
  name text not null, clan_tag text, text text not null, lang text, hidden boolean not null default false, created_at timestamptz not null default now()
);
create index cm_msgs_ch on cm_msgs (channel, id desc);
create index cm_msgs_time on cm_msgs (created_at);
create table cm_blocks (user_id uuid not null references users(id) on delete cascade, blocked_id uuid not null references users(id) on delete cascade, created_at timestamptz not null default now(), primary key (user_id, blocked_id));
create table cm_reports (id bigserial primary key, msg_id bigint not null references cm_msgs(id) on delete cascade, reporter uuid not null references users(id) on delete cascade,
  reason text not null, status text not null default 'open', created_at timestamptz not null default now(), unique (msg_id, reporter));
create table cm_mutes (user_id uuid primary key references users(id) on delete cascade, until timestamptz not null, reason text not null, by_actor text not null,
  appeal text, appeal_status text, created_at timestamptz not null default now());
create table cm_audit (id bigserial primary key, actor text not null, action text not null, target text, detail jsonb, created_at timestamptz not null default now());
create table cm_translations (hash text not null, lang text not null, out text not null, provider text not null, created_at timestamptz not null default now(), primary key (hash, lang));
create table push_tokens (token text primary key, user_id uuid not null references users(id) on delete cascade, platform text not null, created_at timestamptz not null default now());
create table push_prefs (user_id uuid primary key references users(id) on delete cascade, kinds jsonb not null default '{}'::jsonb, marketing boolean not null default false, quiet_start int, quiet_end int, tz_min int not null default 180);
create table push_outbox (id bigserial primary key, user_id uuid not null references users(id) on delete cascade, kind text not null, title text not null, body text not null, link text,
  dedup text not null, status text not null, created_at timestamptz not null default now(), unique (user_id, dedup));
