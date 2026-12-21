-- Aşama 13/20: profil gizlilik tercihleri (kategori başına görünürlük). Varsayılanlar kodda; satır yoksa varsayılan geçerlidir.
create table profile_privacy (
  user_id uuid not null references users(id) on delete cascade,
  category text not null check (category in ('vehicles','homes','collection','estates','businesses','investments','achievements','wealth')),
  level text not null check (level in ('public','friends','clan','me')),
  updated_at timestamptz not null default now(),
  primary key (user_id, category)
);
