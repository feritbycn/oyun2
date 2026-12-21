-- 20 aşama / Aşama 5: kefil (isteğe bağlı, açık onaylı, nakit escrow). Kefilin özel bilançosu borçluya gösterilmez; kefil kabul etmeden tek kuruş bloke edilmez.
create table guarantees (
  id bigserial primary key,
  borrower_id uuid not null references users(id) on delete cascade,
  guarantor_id uuid not null references users(id) on delete cascade,
  terms jsonb not null,                                 -- teklif anlık görüntüsü: {type, principal, months, rate, total, inst, escrow, borrower}
  escrow_minor bigint not null check (escrow_minor > 0),
  status text not null default 'pending' check (status in ('pending','active','released','called','declined','cancelled','expired')),
  loan_id int,                                          -- kabul sonrası borçlunun kredi numarası
  late_since_ms bigint, paid_minor bigint not null default 0, recourse_minor bigint not null default 0, recovered_minor bigint not null default 0,
  consent_at timestamptz, expires_at timestamptz not null, created_at timestamptz not null default now(),
  check (borrower_id <> guarantor_id)
);
create unique index guarantee_one_per_loan on guarantees(borrower_id, loan_id) where loan_id is not null and status in ('active','called');
create table guarantee_consents (id bigserial primary key, guarantee_id bigint not null references guarantees(id), actor_id uuid not null, action text not null, detail jsonb, created_at timestamptz not null default now());
