-- What each model said about the same words or picture, so that none is paid twice when only the next one failed. Only
-- numbers and words from our own lists, never a quote.
alter table safety_look
  add column said jsonb not null default '{}',
  -- Why, from the same list, for the admins.
  add column reasons text[] not null default '{}',
  -- All of it was looked at twice, because people had reported it.
  add column is_twice boolean not null default false;
alter table safety_check
  add column reasons text[] not null default '{}',
  -- Its author was told that it is still being checked, and hears how that ends.
  add column is_awaited boolean not null default false;
create index on safety_check (closed_since) where status = 'unsure';
-- When the second look may next say something about it for the admins. It never opens anything there.
alter table admin_case
  add column next_look_at timestamptz not null default now(),
  -- Answers that were paid for and no use.
  add column wasted_looks smallint not null default 0;
create index on admin_case (next_look_at) where decision = 'waiting' and reasons = '{}';
