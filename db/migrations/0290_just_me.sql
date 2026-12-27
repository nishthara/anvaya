-- What somebody added to "Just me", the page that only they see. It opens nothing: at every look the rules of the thing
-- itself say whether they may see it. Nobody else is ever told. Whatever is deleted is gone from here in the same moment.
create table just_me (
  person_id uuid not null references person on delete cascade,
  post_id uuid references post on delete cascade,
  turn_id uuid references turn on delete cascade,
  letter_id uuid references letter on delete cascade,
  memory_id uuid references memory on delete cascade,
  added_at timestamptz not null default now(),
  check (num_nonnulls(post_id, turn_id, letter_id, memory_id) = 1),
  unique (post_id, person_id),
  unique (turn_id, person_id),
  unique (letter_id, person_id),
  unique (memory_id, person_id)
);
create index on just_me (person_id);
alter table just_me enable row level security;

do $$
begin
  if not exists (select from pg_roles where rolname = 'anvaya_app') then return; end if;
  grant select, insert, update, delete on public.just_me to anvaya_app;
  create policy the_app on public.just_me to anvaya_app using (true) with check (true);
end $$;
