-- Tamamlama 5 (Aşama 9 eksiği): pazar işlemi itirazı ve bağlantılı hesap (ikili yoğunlaşma) tespiti için kayıt.
create table market_disputes (id bigserial primary key, trade_id bigint not null references market_trades(id) on delete cascade, reporter uuid not null references users(id) on delete cascade, text text not null,
  status text not null default 'open' check (status in ('open','resolved','dismissed')), admin_note text, created_at timestamptz not null default now(), unique (trade_id, reporter));
