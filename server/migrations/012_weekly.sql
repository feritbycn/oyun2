-- Aşama 12: bireysel haftalık sıralama (pazartesi 00:00 UTC), podyum, ödüller.
create table weekly_events (user_id uuid not null references users(id) on delete cascade, ref text not null, kind text not null check (kind in ('task','goal')), day text not null, created_at timestamptz not null default now(), primary key (user_id, ref));
create index weekly_events_day on weekly_events (day);
create table weekly_targets (week text not null, user_id uuid not null references users(id) on delete cascade, target numeric not null, net_worth numeric not null, primary key (week, user_id));
create table weekly_scores (week text not null, user_id uuid not null references users(id) on delete cascade, points int not null default 0, base int not null default 0, task_pts int not null default 0, goal_pts int not null default 0,
  core numeric not null default 0, variety int not null default 0, adj int not null default 0, net_worth numeric not null default 0, reached_at timestamptz not null default now(), primary key (week, user_id));
create index weekly_scores_rank on weekly_scores (week, points desc);
create table weekly_results (week text primary key, status text not null, closed_at timestamptz not null default now(), config jsonb, corrections jsonb not null default '[]'::jsonb);
create table weekly_podium (week text not null references weekly_results(week), rank int not null, user_id uuid not null references users(id) on delete cascade, name text not null, country text, points int not null, money numeric not null, gold int not null, primary key (week, rank));
create table weekly_config (from_week text primary key, rewards jsonb not null, created_at timestamptz not null default now());
create table weekly_holds (user_id uuid primary key references users(id) on delete cascade, reason text not null, created_at timestamptz not null default now());
create table weekly_audit (id bigserial primary key, actor text not null, action text not null, week text, target text, detail jsonb, created_at timestamptz not null default now());
