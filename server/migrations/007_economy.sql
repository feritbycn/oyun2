-- Ekonomi Denge Merkezi: tek satırlık yapılandırma + sürüm; test hesabı bayrağı ve bekleyen ekonomi sıfırlama.
create table econ_config (
  id int primary key check (id = 1),
  config jsonb not null,
  version int not null default 1,
  updated_at timestamptz not null default now()
);
alter table users add column is_test boolean not null default false;
alter table users add column econ_reset_pending boolean not null default false;
