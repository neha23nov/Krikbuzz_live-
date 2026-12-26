create table matches (
  id text primary key,
  title text not null,
  state jsonb,
  last_seq integer not null default 0
);

create table balls (
  match_id text not null references matches(id),
  seq integer not null,
  game integer not null,
  innings integer not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  primary key (match_id, seq)
);


alter table matches enable row level security;
alter table balls enable row level security;

insert into matches (id, title) values ('demo', 'Mumbai Mavericks vs Delhi Dynamos');

create table predictions (
  id bigint generated always as identity primary key,
  user_id bigint not null references users(id),
  match_id text not null references matches(id),
  game integer not null,
  innings integer not null,
  over_no integer not null,
  bucket text not null check (bucket in ('0-5','6-10','11+')),
  points integer,
  unique (user_id, match_id, game, innings, over_no)
);
alter table predictions enable row level security;


create table chat_messages (
  id bigint generated always as identity primary key,
  match_id text not null references matches(id),
  user_id bigint not null references users(id),
  text text not null,
  created_at timestamptz not null default now()
);
alter table chat_messages enable row level security;

