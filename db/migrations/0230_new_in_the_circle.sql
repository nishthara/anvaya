-- Each time somebody comes into a circle has an id of its own: joining, being added without an account, and coming back.
-- A yes to showing them a child is about that one time. `coming_before` is the one of the place that they took over, until
-- somebody has said "Yes, that's them".
alter table circle_member
  add column coming_id uuid not null default gen_random_uuid(),
  add column coming_before uuid;
create unique index on circle_member (coming_id);

-- To whom a parent shows their child in a circle. It goes with that parent's yes to the circle. Whoever has no row here for
-- the time they came last, from every parent, sees nothing of the child there. A "not now" is a row with `is_yes` false.
create table child_shown (
  child_id uuid not null,
  circle_id uuid not null,
  parent_id uuid not null,
  person_id uuid not null,
  coming_id uuid not null,
  is_yes boolean not null,
  primary key (child_id, circle_id, parent_id, person_id),
  foreign key (child_id, circle_id, parent_id) references child_circle (child_id, circle_id, person_id) on delete cascade,
  foreign key (circle_id, person_id) references circle_member on delete cascade
);
create index on child_shown (circle_id, person_id);

-- Every yes from before is good for whoever was there then, and for whoever has left with a letter in hand.
insert into child_shown (child_id, circle_id, parent_id, person_id, coming_id, is_yes)
  select said.child_id, said.circle_id, said.person_id, place.person_id, place.coming_id, true
    from child_circle said join circle_member place on place.circle_id = said.circle_id
   where said.has_answered;

-- What was still hidden from somebody when it stopped being for a child: a parent said no to the circle, stepped back, or
-- removed the profile. None of that may open it for them.
create table kept_from (
  coming_id uuid not null,
  post_id uuid references post on delete cascade,
  letter_id uuid references letter on delete cascade,
  thread_id uuid references thread on delete cascade,
  check (num_nonnulls(post_id, letter_id, thread_id) = 1),
  unique (post_id, coming_id),
  unique (letter_id, coming_id),
  unique (thread_id, coming_id)
);

alter table child_shown enable row level security;
alter table kept_from enable row level security;
do $$ begin
  if not exists (select from pg_roles where rolname = 'anvaya_app') then return; end if;
  grant select, insert, update, delete on public.child_shown to anvaya_app;
  create policy the_app on public.child_shown to anvaya_app using (true) with check (true);
  grant select, insert, update, delete on public.kept_from to anvaya_app;
  create policy the_app on public.kept_from to anvaya_app using (true) with check (true);
end $$;
