-- Tamamlama 9 (Aşama 14 eksiği): sponsor gösterimi yerleşim bazlı raporlanır.
alter table sponsor_events add column placement text not null default 'home' check (placement in ('home','map','biz','rank'));
