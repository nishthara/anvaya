-- Until somebody else in a circle has said that a child is really the child of whoever says so, only the parents see the
-- child there. This says that it is known, and how. Whoever says no is in `whose_child` alone.
create table child_known (
  child_id uuid not null references child on delete cascade,
  circle_id uuid not null references circle on delete cascade,
  -- `before`: the child was there before anybody was asked. `parent`: two parents were there together, and both said yes.
  how text not null check (how in ('before', 'parent', 'member', 'admin')),
  primary key (child_id, circle_id)
);
create index on child_known (circle_id);

-- Nothing is taken away from anybody. Also not where a parent's answer waits because an admin had closed the circle: others
-- have seen that child already. Where a yes is missing, nobody has.
insert into child_known (child_id, circle_id, how)
  select distinct child_id, circle_id, 'before' from child_circle here
   where not exists (
     select 1 from guardian missing where missing.child_id = here.child_id and missing.agreed_at is not null and not exists (
       select 1 from child_circle said where said.child_id = here.child_id and said.circle_id = here.circle_id
                                         and said.person_id = missing.person_id));

-- Who was asked. Being asked, they read the nickname.
create table whose_child (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references child on delete cascade,
  circle_id uuid not null references circle on delete cascade,
  person_id uuid not null references person on delete cascade,
  -- The parents who asked, in that order. It is about the first who still is one and in that circle, or else about the
  -- other one. They point at nobody: it stays the same question for one parent when the other closes their account.
  asked_by uuid[] not null check (cardinality(asked_by) > 0 and not person_id = any(asked_by)),
  is_theirs boolean,
  created_at timestamptz not null default now(),
  unique (child_id, circle_id, person_id)
);
create index on whose_child (circle_id);
create index on whose_child (person_id);

-- In which circle somebody was asked about a child. It outlives the profile, or a parent could make another one and begin
-- anew. Settled once others see the child there. Until then two parents are no longer enough there, for no child of theirs:
-- whether somebody said no or nobody answered looks the same that way.
create table child_asked (
  circle_id uuid not null references circle on delete cascade,
  -- As in `was_parent`.
  child_mark uuid not null,
  child_id uuid references child on delete set null,
  is_settled boolean not null,
  asked_at timestamptz not null default now(),
  primary key (circle_id, child_mark)
);
create index on child_asked (child_mark);
create index on child_asked (child_id);
create index on child_asked (asked_at) where not is_settled;

-- Somebody said no, or nobody said yes for seven days. An admin has to look, also when the profile is removed meanwhile. It holds neither the nickname nor
-- an id of the child that still leads anywhere then.
create table child_doubt (
  id uuid primary key default gen_random_uuid(),
  child_id uuid references child on delete set null,
  -- A no is about these people in this circle, so it goes with it. Deleted and still to be brought back, it is there.
  circle_id uuid not null references circle on delete cascade,
  -- As in `was_parent`.
  child_mark uuid not null,
  -- Those who say that they are the parent, and those who said no. They point at nobody, because it may outlive them.
  about uuid[] not null default '{}',
  said_no uuid[] not null default '{}',
  decision text not null default 'waiting' check (decision in ('waiting', 'open', 'closed')),
  -- Only the parents see the child there, whoever says yes. False while the child was there before the no.
  hides boolean not null,
  -- Whether the admins know of it. Of a child whom nobody sees yet they hear only after seven days, whatever was said.
  is_told boolean not null,
  version int not null default 1,
  opened_at timestamptz not null default now(),
  unique (child_id, circle_id)
);
create index on child_doubt (circle_id);
create index on child_doubt (child_mark);
create index on child_doubt (opened_at) where not is_told;

alter table child_known enable row level security;
alter table whose_child enable row level security;
alter table child_asked enable row level security;
alter table child_doubt enable row level security;

-- The login of the running app, where there is one already.
do $$ declare ours text; begin
  if not exists (select from pg_roles where rolname = 'anvaya_app') then return; end if;
  foreach ours in array array['child_known', 'whose_child', 'child_asked', 'child_doubt'] loop
    execute format('grant select, insert, update, delete on public.%I to anvaya_app', ours);
    if not exists (select from pg_policies where schemaname = 'public' and tablename = ours and policyname = 'the_app')
      then execute format('create policy the_app on public.%I to anvaya_app using (true) with check (true)', ours);
    end if;
  end loop;
end $$;
