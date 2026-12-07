-- Banka ayarları (yönetim panelinden değiştirilir). Oyuncunun imzaladığı krediler kendi şartlarını istemcide saklar; bu ayar yalnızca YENİ teklifleri etkiler.
create table bank_config (
  id int primary key check (id = 1),
  config jsonb not null,
  updated_at timestamptz not null default now()
);
