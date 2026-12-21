-- Tamamlama 3 (Aşama 12 eksiği): kapanıştan sonra 24 saatlik itiraz penceresi; ödül bu süre dolunca ödenir.
alter table weekly_podium add column pay_status text not null default 'paid' check (pay_status in ('pending','paid','withheld'));
alter table weekly_podium add column paid_at timestamptz;
create table weekly_appeals (id bigserial primary key, week text not null, user_id uuid not null references users(id) on delete cascade, text text not null, status text not null default 'open' check (status in ('open','accepted','rejected')),
  admin_note text, created_at timestamptz not null default now(), unique (week, user_id));
