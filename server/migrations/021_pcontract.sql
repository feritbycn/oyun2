-- Tamamlama 7 (Aşama 7 eksiği): oyuncu–oyuncu tedarik sözleşmesi (alıcı bedeli peşin emanete koyar, satıcı teminat yatırır, parça parça teslim).
create table p_contracts (
  id uuid primary key default gen_random_uuid(), buyer_id uuid not null references users(id) on delete cascade, seller_id uuid not null references users(id) on delete cascade, buyer_biz text not null,
  pid text not null, qty int not null check (qty > 0), delivered int not null default 0, unit_price numeric(30,2) not null check (unit_price > 0), escrow numeric(30,2) not null default 0, collateral numeric(30,2) not null default 0,
  status text not null default 'teklif' check (status in ('teklif','aktif','tamam','temerrut','iptal','reddedildi')), deadline_hours int not null, due_at timestamptz, created_at timestamptz not null default now(), closed_at timestamptz
);
create index p_contracts_party on p_contracts (buyer_id, seller_id, status);
