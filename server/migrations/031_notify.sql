-- Aşama 18/20: sunucu bildirim merkezi (kategori, derin bağlantı, tekrar koruması, okundu).
alter table notifications add column if not exists category text not null default 'system';
alter table notifications add column if not exists title text;
alter table notifications add column if not exists body text;
alter table notifications add column if not exists link text;
alter table notifications add column if not exists dedup text;
create unique index if not exists notifications_dedup on notifications (user_id, dedup) where dedup is not null;
create index if not exists notifications_user on notifications (user_id, id desc);
