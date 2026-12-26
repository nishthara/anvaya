-- What a parent took down in one circle, because their child is allowed there, or a core member took out. It is no report, and
-- its author can't tell which of the two it was. Nothing there that its author
-- made can be seen with one of the same files, or, when it had none, that thing and the same words again, until `lifted_at`.
create table taken_down (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references circle on delete cascade,
  author_id uuid not null references person on delete cascade,
  -- Gone with their account. What they took down stays down.
  by_id uuid references person on delete set null,
  -- Whoever did it, and every parent of a child that this was made for. For a parent also whoever else is one of theirs. They never decide as admins.
  guardian_ids uuid[] not null,
  is_for_child boolean not null,
  kind text not null check (kind in ('post', 'memory')),
  thing_id uuid not null,
  -- As it was then: what was looked at, where its files are, and what tells the same file when it comes anew.
  content text not null,
  paths text[] not null,
  prints text[] not null,
  taken_at timestamptz not null default clock_timestamp(),
  lifted_at timestamptz,
  lifted_by text check (lifted_by in ('whoever_did', 'admins')),
  check ((lifted_at is null) = (lifted_by is null)),
  -- When its author asked whoever did it.
  asked_at timestamptz,
  -- And the admins: when, and what they said. Always about `content`, or a yes to something harmless would bring it back.
  -- So it is `ended` once its author changes it, until they ask anew. The number goes up with every question and answer.
  admins_asked_at timestamptz,
  admins_said text check (admins_said in ('waiting', 'open', 'closed', 'ended')),
  version integer not null default 0,
  check ((admins_said is null) = (admins_asked_at is null))
);
create index on taken_down (circle_id, author_id) where lifted_at is null;
create index on taken_down (author_id);
create index on taken_down (by_id);
create index on taken_down (thing_id);

alter table taken_down enable row level security;
do $$ begin
  if not exists (select from pg_roles where rolname = 'anvaya_app') then return; end if;
  grant select, insert, update, delete on public.taken_down to anvaya_app;
  create policy the_app on public.taken_down to anvaya_app using (true) with check (true);
end $$;
