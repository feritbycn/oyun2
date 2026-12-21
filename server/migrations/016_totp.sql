-- Tamamlama turu: yönetici hesapları için TOTP (RFC 6238) iki aşamalı doğrulama.
alter table admin_users add column totp_secret text;
alter table admin_users add column totp_enabled boolean not null default false;
