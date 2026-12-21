-- Tamamlama 6 (Aşama 8 eksiği): ortak şirket — kurucunun bir işletmesinin net kârından ortaklara sabit pay (kurucu ≥%51 kalır).
alter table companies add column owner_id uuid references users(id) on delete cascade;
alter table companies add column biz_uid text;
alter table companies add column status text not null default 'active' check (status in ('active','dissolved'));
alter table company_partners add column status text not null default 'invited' check (status in ('invited','active','declined','left'));
alter table company_partners add column buy_in numeric not null default 0 check (buy_in >= 0);
alter table company_partners add column taken numeric not null default 0;
alter table company_partners add column created_at timestamptz not null default now();
create unique index company_one_per_biz on companies (owner_id, biz_uid) where status = 'active';
