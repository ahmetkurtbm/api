-- Kullanıcı tablosu yok: kullanıcılar auth'ta durur, burada yalnızca auth'taki kimlikleri (text) saklanır.

create table notes (
  id bigint generated always as identity primary key,
  owner_id text not null,
  title text not null,
  body text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Notlar her zaman sahibine göre, yeniden eskiye okunur.
create index notes_owner_idx on notes (owner_id, id desc);

create table announcements (
  id bigint generated always as identity primary key,
  title text not null,
  body text not null default '',
  created_by text not null,
  created_at timestamptz not null default now()
);
