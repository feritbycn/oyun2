-- Klan davet kodu ve oyuncu kodu (klan yetkilisi belirli oyuncuyu koduyla davet eder).
alter table clans add column invite_code text unique;
alter table users add column player_code text unique;
create unique index if not exists clan_invites_pending_idx on clan_invites (clan_id, user_id) where status = 'pending';
