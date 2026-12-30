-- A reply is a row in `post` with the one circle it was sent to, and what it stands under. It never has a row in
-- `post_circle`. So the release before this one shows it to its writer alone, as a post of their own, and knows its files.
alter table post
  add column reply_in uuid references circle on delete cascade,
  add column under_post uuid references post on delete cascade,
  add column under_memory uuid references memory on delete cascade,
  add column under_letter uuid references letter on delete cascade,
  -- Since when others can see it there, or from when on.
  add column reply_opens_at timestamptz,
  -- When open screens heard of it.
  add column reply_told_at timestamptz,
  add constraint reply_stands_under_one check (
    num_nonnulls(under_post, under_memory, under_letter) = (reply_in is not null)::int
    and (reply_in is null) = (reply_opens_at is null)
    -- Whom it is for says what it stands under.
    and (reply_in is null or child_id is null));
create index on post (under_post, reply_in) where under_post is not null;
create index on post (under_memory, reply_in) where under_memory is not null;
create index on post (under_letter, reply_in) where under_letter is not null;
create index on post (reply_in) where reply_in is not null;
create index on post (reply_opens_at) where reply_in is not null and reply_told_at is null;

-- The release before this one finds a reply in no circle, and would end its look for good. It goes on waiting instead, and
-- this release takes it at its next turn.
create function reply_goes_on_waiting() returns trigger language plpgsql as $$ begin
  if exists (select 1 from post where id = new.post_id and reply_in is not null) then return old; end if;
  return new;
end $$;
create trigger reply_goes_on_waiting before update of status on safety_check
  for each row when (new.status = 'taken_back' and new.post_id is not null) execute function reply_goes_on_waiting();

-- To the release before this one a reply is a post of its writer's, who could change it or share it. This release has no
-- way to do either: what others see of a reply is what was looked at, and where it was sent.
create function reply_stays_as_it_is() returns trigger language plpgsql as $$ begin
  raise exception 'A reply can only be deleted';
end $$;
create trigger reply_stays_as_it_is before update of text on post
  for each row when (old.reply_in is not null and new.text is distinct from old.text) execute function reply_stays_as_it_is();
create function reply_stays_in_its_circle() returns trigger language plpgsql as $$ begin
  if exists (select 1 from post where id = new.post_id and reply_in is not null) then
    raise exception 'A reply stays in its circle';
  end if;
  return new;
end $$;
create trigger reply_stays_in_its_circle before insert on post_circle
  for each row execute function reply_stays_in_its_circle();

-- What a reply stood under when it was taken out. Null for anything else, and always from the release before this one.
alter table taken_down add column stood_under uuid;
-- As in 0300, and one thing more: people say "Lovely" often, so without a file a reply is only the same as another one
-- under the same thing, and never the same as a post, a memory or a letter.
create or replace function is_same_as(taken_down, text, uuid) returns boolean language plpgsql stable as $$
begin
  if cardinality($1.paths) = 0 then
    if $1.kind = $2 and $1.thing_id = $3 then return true; end if;
    if $1.stood_under is distinct from (
      select coalesce(under_post, under_memory, under_letter) from post where $2 = 'post' and id = $3) then return false; end if;
    return case $2
      when 'post' then exists (select 1 from safety_check where post_id = $3 and content = $1.content)
      when 'memory' then exists (select 1 from safety_check where memory_id = $3 and content = $1.content)
      when 'letter' then exists (select 1 from safety_check where letter_id = $3 and content = $1.content) end;
  end if;
  return exists (
    select 1 from media
     where (media.path = any($1.paths) or media.print = any($1.prints)) and media.id in (
       select media_id from post_media where $2 = 'post' and post_id = $3
       union all select media_id from memory_thing where $2 = 'memory' and memory_id = $3
       union all select media_id from letter_media where $2 = 'letter' and letter_id = $3));
end $$;

-- From the mark on a reply to a child that is still there. From the mark of one that has gone, nothing leads anywhere.
create index on child (mark_of(id));

-- Written by `npm run kept-questions` from the rules in api/src, which api/src/core/kept-question.ts explains. Postgres
-- keeps the plan of each of these questions, instead of planning it anew each time.

create function last_arrived_2(uuid, uuid[], timestamptz, date, timestamptz) returns setof json
  language plpgsql stable set plan_cache_mode = force_generic_plan set jit = off as $kept$
begin
  return query select row_to_json(kept) from (with clock as (select $3::timestamptz, $4::date, $5::timestamptz)
     select wanted.id, to_char(newest.at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as at from unnest($2::uuid[]) as wanted (id)
      cross join lateral (select max(arrived_at) as at from (
  select post.id, 'post' as kind, 
  case when wanted.id is null and post.author_id = $1 then post.created_at else (
    select min(shared.shared_at) from post_circle shared
      join circle_member mine on mine.circle_id = shared.circle_id and mine.person_id = $1 and mine.removed_at is null
     where shared.post_id = post.id and (post.author_id = $1 or (shared.shared_at <= now() and not (exists (
  select 1 from post made where made.id = shared.post_id and (is_unanswered(made.child_id::uuid, shared.circle_id::uuid) or (is_new_to(made.child_id::uuid, shared.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, shared.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = shared.post_id and kept.circle_id = shared.circle_id and kept.person_id = $1)) and not exists (
  select 1 from taken_down down join post brought on brought.id = shared.post_id
   where down.circle_id = shared.circle_id and down.lifted_at is null and down.author_id = brought.author_id
     and is_same_as(down, 'post', shared.post_id::uuid))))
       and (wanted.id is null or shared.circle_id = wanted.id)) end as arrived_at, case when post.happened_year is not null then json_strip_nulls(json_build_object(
    'year', post.happened_year, 'month', post.happened_month, 'day', post.happened_day)) end as happened,
         post.happened_year * 10000 + coalesce(post.happened_month, 0) * 100 + coalesce(post.happened_day, 0) as happened_on, post.author_id as from_id, null::uuid as circle_id
    from post
   where (post.reply_in is null and post.id in (
    select own.id from post own where own.author_id = $1
    union all
    select shared.post_id from post_circle shared
      join circle_member viewer on viewer.circle_id = shared.circle_id
     where viewer.person_id = $1 and viewer.removed_at is null and (shared.shared_at <= now() and not (exists (
  select 1 from post made where made.id = shared.post_id and (is_unanswered(made.child_id::uuid, shared.circle_id::uuid) or (is_new_to(made.child_id::uuid, shared.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, shared.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = shared.post_id and kept.circle_id = shared.circle_id and kept.person_id = $1)) and not exists (
  select 1 from taken_down down join post brought on brought.id = shared.post_id
   where down.circle_id = shared.circle_id and down.lifted_at is null and down.author_id = brought.author_id
     and is_same_as(down, 'post', shared.post_id::uuid)))
  ) and (post.author_id = $1 or (exists (select 1 from safety_check looked where looked.post_id = post.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.post_id = post.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = post.author_id)))))
     and (wanted.id is null or exists (
  select 1 from post_circle at
   where at.post_id = post.id and at.circle_id = wanted.id and (post.author_id = $1 or (at.shared_at <= now() and not (exists (
  select 1 from post made where made.id = at.post_id and (is_unanswered(made.child_id::uuid, at.circle_id::uuid) or (is_new_to(made.child_id::uuid, at.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, at.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = at.post_id and kept.circle_id = at.circle_id and kept.person_id = $1)) and not exists (
  select 1 from taken_down down join post brought on brought.id = at.post_id
   where down.circle_id = at.circle_id and down.lifted_at is null and down.author_id = brought.author_id
     and is_same_as(down, 'post', at.post_id::uuid)))))) union all 
  select memory.id, 'memory' as kind, 
  case when wanted.id is null and memory.owner_id = $1 then memory.created_at else (
    select min(shared.shared_at) from memory_circle shared
      join circle_member mine on mine.circle_id = shared.circle_id and mine.person_id = $1 and mine.removed_at is null
     where shared.memory_id = memory.id and (memory.owner_id = $1 or (shared.shared_at <= now() and not exists (
  select 1 from taken_down down join memory brought on brought.id = shared.memory_id
   where down.circle_id = shared.circle_id and down.lifted_at is null and down.author_id = brought.owner_id
     and is_same_as(down, 'memory', shared.memory_id::uuid))))
       and (wanted.id is null or shared.circle_id = wanted.id)) end as arrived_at, case when memory.happened_year is not null then json_strip_nulls(json_build_object(
    'year', memory.happened_year, 'month', memory.happened_month, 'day', memory.happened_day)) end as happened,
         memory.happened_year * 10000 + coalesce(memory.happened_month, 0) * 100 + coalesce(memory.happened_day, 0) as happened_on, memory.owner_id as from_id, null::uuid as circle_id
    from memory
   where (memory.id in (
    select own.id from memory own where own.owner_id = $1
    union all
    select shared.memory_id from memory_circle shared
      join circle_member viewer on viewer.circle_id = shared.circle_id
     where viewer.person_id = $1 and viewer.removed_at is null and (shared.shared_at <= now() and not exists (
  select 1 from taken_down down join memory brought on brought.id = shared.memory_id
   where down.circle_id = shared.circle_id and down.lifted_at is null and down.author_id = brought.owner_id
     and is_same_as(down, 'memory', shared.memory_id::uuid)))
  ) and (memory.owner_id = $1 or (exists (select 1 from safety_check looked where looked.memory_id = memory.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.memory_id = memory.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = memory.owner_id)))))
     and (wanted.id is null or exists (
  select 1 from memory_circle at
   where at.memory_id = memory.id and at.circle_id = wanted.id and (memory.owner_id = $1 or (at.shared_at <= now() and not exists (
  select 1 from taken_down down join memory brought on brought.id = at.memory_id
   where down.circle_id = at.circle_id and down.lifted_at is null and down.author_id = brought.owner_id
     and is_same_as(down, 'memory', at.memory_id::uuid)))))) union all 
  select gathering_id, 'gathering', max(arrived_at), null::json, null::integer, asked_by, circle_id
    from (select thread.gathering_id, thread.asked_by, thread.circle_id, case
    when (thread.asked_by = $1 and turn.author_id = $1) or ($1 in (thread.asked_by, thread.teller_id)
    and ($1 = (case when thread.asked_by = $1 then thread.teller_id else thread.asked_by end) or not exists (
    select 1 from circle_member place
     where place.circle_id = thread.circle_id and place.person_id = $1 and place.was_here_before
       and not exists (
         select 1 from member_confirmation said
          where said.circle_id = place.circle_id and said.person_id = place.person_id
            and said.said_by = (case when thread.asked_by = $1 then thread.teller_id else thread.asked_by end) and said.is_them)))) then greatest(turn.created_at, turn.opens_at)
    else coalesce(case when turn.speaker_confirmed_at is not null
  then greatest(turn.speaker_confirmed_at, turn.created_at) end, (
      select min(case when story.speaker_confirmed_at is not null
  then greatest(story.speaker_confirmed_at, story.created_at) end) from turn story where story.thread_id = thread.id
    ) - interval '1 microsecond', turn.created_at)
  end as arrived_at
            from turn join thread on thread.id = turn.thread_id
           where (
    exists (select 1 from circle_member viewer
             where viewer.circle_id = thread.circle_id and viewer.person_id = $1 and viewer.removed_at is null)
    and (
      (thread.asked_by = $1 and turn.author_id = $1)
      or ($1 in (thread.asked_by, thread.teller_id)
    and ($1 = (case when thread.asked_by = $1 then thread.teller_id else thread.asked_by end) or not exists (
    select 1 from circle_member place
     where place.circle_id = thread.circle_id and place.person_id = $1 and place.was_here_before
       and not exists (
         select 1 from member_confirmation said
          where said.circle_id = place.circle_id and said.person_id = place.person_id
            and said.said_by = (case when thread.asked_by = $1 then thread.teller_id else thread.asked_by end) and said.is_them))))
      or (((turn.speaker_confirmed_by is not null and not exists (
  select 1 from taken_out join safety_check story_check on story_check.id = taken_out.check_id
   where story_check.turn_id = turn.id and taken_out.circle_id = thread.circle_id))
          or (turn.kind = 'question' and exists (
  select 1 from turn story where (story.speaker_confirmed_by is not null and not exists (
  select 1 from taken_out join safety_check story_check on story_check.id = taken_out.check_id
   where story_check.turn_id = story.id and taken_out.circle_id = thread.circle_id)
  and exists (select 1 from safety_check looked where looked.turn_id = story.id and looked.status = 'fine')) and story.thread_id in (
    select thread.id union all select side.id from thread side where side.told_under = thread.id))))
        and not exists (
  select 1 from (select near.id from thread near where near.gathering_id = thread.gathering_id
                 union all select thread.told_under) about
   where exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.thread_id = about.id and kept.circle_id = thread.circle_id and kept.person_id = $1) or exists (
     select 1 from turn asked where asked.thread_id = about.id and asked.child_id is not null and not asked.is_kept_back
        and (is_new_to(asked.child_id::uuid, thread.circle_id::uuid, $1::uuid) or is_unconfirmed(asked.child_id::uuid, thread.circle_id::uuid, $1::uuid)))))
    )
    and ((thread.asked_by = $1 and turn.author_id = $1) or not (turn.is_kept_back or (turn.opens_at is not null and turn.opens_at > now())
      or (is_unanswered(turn.child_id::uuid, thread.circle_id::uuid) or (is_new_to(turn.child_id::uuid, thread.circle_id::uuid, $1::uuid) or is_unconfirmed(turn.child_id::uuid, thread.circle_id::uuid, $1::uuid)))))
    and (turn.author_id = $1 or not exists (
  select 1 from turn asked where asked.thread_id = thread.id and ((asked.opens_at is not null and asked.opens_at > now())
    or ((asked.is_kept_back or (is_unanswered(asked.child_id::uuid, thread.circle_id::uuid) or (is_new_to(asked.child_id::uuid, thread.circle_id::uuid, $1::uuid) or is_unconfirmed(asked.child_id::uuid, thread.circle_id::uuid, $1::uuid))))
      and not exists (
  select 1 from guardian mine where mine.child_id = asked.child_id and mine.person_id = $1 and mine.agreed_at is not null)
      and not exists (select 1 from turn told where told.thread_id = thread.id and told.kind = 'story')))))
    and (turn.author_id = $1 or (exists (select 1 from safety_check looked where looked.turn_id = turn.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.turn_id = turn.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = turn.author_id))))
  ) and true and (wanted.id is null or thread.circle_id = wanted.id)) heard
   where ($5::timestamptz is null or arrived_at <= $5) and ($4::date is null or arrived_at < ($4::date + 1)::timestamp at time zone coalesce((select time_zone from person where id = $1), 'UTC'))
   group by gathering_id, asked_by, circle_id union all 
  select letter.id, 'letter' as kind, case when letter.from_id = $1 then letter.sent_at else (
           select lands_at from letter_delivery where letter_id = letter.id and person_id = $1) end as arrived_at,
         null::json as happened, null::integer as happened_on, letter.from_id,
         letter.circle_id
    from letter
   where (letter.id in (
    select own.id from letter own where own.from_id = $1 and own.removed_at is null
    union all
    select mine.letter_id from letter_delivery mine join letter theirs on theirs.id = mine.letter_id
     where mine.person_id = $1 and mine.removed_at is null and (mine.stopped_at is null and (mine.told_at is not null
    or (mine.lands_at <= $3::timestamptz and exists (select 1 from letter opened where opened.id = mine.letter_id and opened.opens_at <= now())
        and not exists (
  select 1 from letter unsaid_for where unsaid_for.id = mine.letter_id and (
    is_unanswered(unsaid_for.child_id::uuid, unsaid_for.circle_id::uuid) or (not unsaid_for.is_nameless and (is_new_to(unsaid_for.child_id::uuid, unsaid_for.circle_id::uuid, mine.person_id::uuid) or is_unconfirmed(unsaid_for.child_id::uuid, unsaid_for.circle_id::uuid, mine.person_id::uuid))
    or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.letter_id = unsaid_for.id and kept.circle_id = unsaid_for.circle_id and kept.person_id = mine.person_id))))
        and not exists (
  select 1 from letter brought join taken_down down on down.circle_id = brought.circle_id and down.author_id = brought.from_id
   where brought.id = mine.letter_id and brought.to_everyone and down.lifted_at is null and is_same_as(down, 'letter', mine.letter_id::uuid))
        and exists (select 1 from safety_check looked where looked.letter_id = mine.letter_id and looked.opened_at <= now()))))
       and not (not theirs.to_everyone and not (mine.person_id = theirs.from_id or not exists (
    select 1 from circle_member place
     where place.circle_id = theirs.circle_id and place.person_id = mine.person_id and place.was_here_before
       and not exists (
         select 1 from member_confirmation said
          where said.circle_id = place.circle_id and said.person_id = place.person_id
            and said.said_by = theirs.from_id and said.is_them)))) and not (not theirs.is_nameless and (is_new_to(theirs.child_id::uuid, theirs.circle_id::uuid, $1::uuid) or is_unconfirmed(theirs.child_id::uuid, theirs.circle_id::uuid, $1::uuid))
    or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.letter_id = theirs.id and kept.circle_id = theirs.circle_id and kept.person_id = $1))
       and not exists (
  select 1 from letter brought join taken_down down on down.circle_id = brought.circle_id and down.author_id = brought.from_id
   where brought.id = theirs.id and brought.to_everyone and down.lifted_at is null and is_same_as(down, 'letter', theirs.id::uuid))
       and (not theirs.to_everyone or exists (
         select 1 from circle_member viewer
          where viewer.circle_id = theirs.circle_id and viewer.person_id = $1 and viewer.removed_at is null))
  ) and (letter.from_id = $1 or (exists (select 1 from safety_check looked where looked.letter_id = letter.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.letter_id = letter.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = letter.from_id))))) and (wanted.id is null or letter.circle_id = wanted.id)) entry) newest) kept;
end $kept$;

create function circles_with_new_things_2(uuid, timestamptz) returns setof json
  language plpgsql stable set plan_cache_mode = force_generic_plan set jit = off as $kept$
begin
  return query select row_to_json(kept) from (select distinct circle_id as id from (
       
    select at.circle_id from post join post_circle at on at.post_id = post.id
     where (at.shared_at <= now() and not (exists (
  select 1 from post made where made.id = at.post_id and (is_unanswered(made.child_id::uuid, at.circle_id::uuid) or (is_new_to(made.child_id::uuid, at.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, at.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = at.post_id and kept.circle_id = at.circle_id and kept.person_id = $1)) and not exists (
  select 1 from taken_down down join post brought on brought.id = at.post_id
   where down.circle_id = at.circle_id and down.lifted_at is null and down.author_id = brought.author_id
     and is_same_as(down, 'post', at.post_id::uuid))) and (post.author_id <> $1
  and exists (
  select 1 from post_circle at join circle_member mine on mine.circle_id = at.circle_id
   where at.post_id = post.id and mine.person_id = $1 and mine.removed_at is null
     and (at.shared_at <= now() and not (exists (
  select 1 from post made where made.id = at.post_id and (is_unanswered(made.child_id::uuid, at.circle_id::uuid) or (is_new_to(made.child_id::uuid, at.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, at.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = at.post_id and kept.circle_id = at.circle_id and kept.person_id = $1)) and not exists (
  select 1 from taken_down down join post brought on brought.id = at.post_id
   where down.circle_id = at.circle_id and down.lifted_at is null and down.author_id = brought.author_id
     and is_same_as(down, 'post', at.post_id::uuid))) and at.shared_at > mine.came_at)
  and not exists (select 1 from seen where seen.person_id = $1 and seen.post_id = post.id)) and (post.reply_in is null and post.id in (
    select own.id from post own where own.author_id = $1
    union all
    select shared.post_id from post_circle shared
      join circle_member viewer on viewer.circle_id = shared.circle_id
     where viewer.person_id = $1 and viewer.removed_at is null and (shared.shared_at <= now() and not (exists (
  select 1 from post made where made.id = shared.post_id and (is_unanswered(made.child_id::uuid, shared.circle_id::uuid) or (is_new_to(made.child_id::uuid, shared.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, shared.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = shared.post_id and kept.circle_id = shared.circle_id and kept.person_id = $1)) and not exists (
  select 1 from taken_down down join post brought on brought.id = shared.post_id
   where down.circle_id = shared.circle_id and down.lifted_at is null and down.author_id = brought.author_id
     and is_same_as(down, 'post', shared.post_id::uuid)))
  ) and (post.author_id = $1 or (exists (select 1 from safety_check looked where looked.post_id = post.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.post_id = post.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = post.author_id))))) union all 
    select at.circle_id from memory join memory_circle at on at.memory_id = memory.id
     where (at.shared_at <= now() and not exists (
  select 1 from taken_down down join memory brought on brought.id = at.memory_id
   where down.circle_id = at.circle_id and down.lifted_at is null and down.author_id = brought.owner_id
     and is_same_as(down, 'memory', at.memory_id::uuid))) and (memory.owner_id <> $1
  and exists (
  select 1 from memory_circle at join circle_member mine on mine.circle_id = at.circle_id
   where at.memory_id = memory.id and mine.person_id = $1 and mine.removed_at is null
     and (at.shared_at <= now() and not exists (
  select 1 from taken_down down join memory brought on brought.id = at.memory_id
   where down.circle_id = at.circle_id and down.lifted_at is null and down.author_id = brought.owner_id
     and is_same_as(down, 'memory', at.memory_id::uuid))) and at.shared_at > mine.came_at)
  and not exists (select 1 from seen where seen.person_id = $1 and seen.memory_id = memory.id)) and (memory.id in (
    select own.id from memory own where own.owner_id = $1
    union all
    select shared.memory_id from memory_circle shared
      join circle_member viewer on viewer.circle_id = shared.circle_id
     where viewer.person_id = $1 and viewer.removed_at is null and (shared.shared_at <= now() and not exists (
  select 1 from taken_down down join memory brought on brought.id = shared.memory_id
   where down.circle_id = shared.circle_id and down.lifted_at is null and down.author_id = brought.owner_id
     and is_same_as(down, 'memory', shared.memory_id::uuid)))
  ) and (memory.owner_id = $1 or (exists (select 1 from safety_check looked where looked.memory_id = memory.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.memory_id = memory.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = memory.owner_id))))) union all
       select letter.circle_id from letter
        where (letter.from_id <> $1
  and (not letter.to_everyone or exists (
  select 1 from letter_delivery came join circle_member mine
      on mine.circle_id = letter.circle_id and mine.person_id = came.person_id
   where came.letter_id = letter.id and came.person_id = $1 and came.lands_at > mine.came_at))
  and not exists (select 1 from seen where seen.person_id = $1 and seen.letter_id = letter.id)) and (letter.id in (
    select own.id from letter own where own.from_id = $1 and own.removed_at is null
    union all
    select mine.letter_id from letter_delivery mine join letter theirs on theirs.id = mine.letter_id
     where mine.person_id = $1 and mine.removed_at is null and (mine.stopped_at is null and (mine.told_at is not null
    or (mine.lands_at <= $2::timestamptz and exists (select 1 from letter opened where opened.id = mine.letter_id and opened.opens_at <= now())
        and not exists (
  select 1 from letter unsaid_for where unsaid_for.id = mine.letter_id and (
    is_unanswered(unsaid_for.child_id::uuid, unsaid_for.circle_id::uuid) or (not unsaid_for.is_nameless and (is_new_to(unsaid_for.child_id::uuid, unsaid_for.circle_id::uuid, mine.person_id::uuid) or is_unconfirmed(unsaid_for.child_id::uuid, unsaid_for.circle_id::uuid, mine.person_id::uuid))
    or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.letter_id = unsaid_for.id and kept.circle_id = unsaid_for.circle_id and kept.person_id = mine.person_id))))
        and not exists (
  select 1 from letter brought join taken_down down on down.circle_id = brought.circle_id and down.author_id = brought.from_id
   where brought.id = mine.letter_id and brought.to_everyone and down.lifted_at is null and is_same_as(down, 'letter', mine.letter_id::uuid))
        and exists (select 1 from safety_check looked where looked.letter_id = mine.letter_id and looked.opened_at <= now()))))
       and not (not theirs.to_everyone and not (mine.person_id = theirs.from_id or not exists (
    select 1 from circle_member place
     where place.circle_id = theirs.circle_id and place.person_id = mine.person_id and place.was_here_before
       and not exists (
         select 1 from member_confirmation said
          where said.circle_id = place.circle_id and said.person_id = place.person_id
            and said.said_by = theirs.from_id and said.is_them)))) and not (not theirs.is_nameless and (is_new_to(theirs.child_id::uuid, theirs.circle_id::uuid, $1::uuid) or is_unconfirmed(theirs.child_id::uuid, theirs.circle_id::uuid, $1::uuid))
    or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.letter_id = theirs.id and kept.circle_id = theirs.circle_id and kept.person_id = $1))
       and not exists (
  select 1 from letter brought join taken_down down on down.circle_id = brought.circle_id and down.author_id = brought.from_id
   where brought.id = theirs.id and brought.to_everyone and down.lifted_at is null and is_same_as(down, 'letter', theirs.id::uuid))
       and (not theirs.to_everyone or exists (
         select 1 from circle_member viewer
          where viewer.circle_id = theirs.circle_id and viewer.person_id = $1 and viewer.removed_at is null))
  ) and (letter.from_id = $1 or (exists (select 1 from safety_check looked where looked.letter_id = letter.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.letter_id = letter.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = letter.from_id)))))) things) kept;
end $kept$;

create function timeline_2(uuid, uuid, timestamptz, date, timestamptz, text, integer, timestamptz, uuid, bigint, uuid, date) returns setof json
  language plpgsql stable set plan_cache_mode = force_generic_plan set jit = off as $kept$
begin
  return query select row_to_json(kept) from (
     with clock as (select $3::timestamptz, $11::uuid, $5::timestamptz),
     entry as (
  select post.id, 'post' as kind, 
  case when $2::uuid is null and post.author_id = $1 then post.created_at else (
    select min(shared.shared_at) from post_circle shared
      join circle_member mine on mine.circle_id = shared.circle_id and mine.person_id = $1 and mine.removed_at is null
     where shared.post_id = post.id and (post.author_id = $1 or (shared.shared_at <= now() and not (exists (
  select 1 from post made where made.id = shared.post_id and (is_unanswered(made.child_id::uuid, shared.circle_id::uuid) or (is_new_to(made.child_id::uuid, shared.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, shared.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = shared.post_id and kept.circle_id = shared.circle_id and kept.person_id = $1)) and not exists (
  select 1 from taken_down down join post brought on brought.id = shared.post_id
   where down.circle_id = shared.circle_id and down.lifted_at is null and down.author_id = brought.author_id
     and is_same_as(down, 'post', shared.post_id::uuid))))
       and ($2::uuid is null or shared.circle_id = $2::uuid)) end as arrived_at, case when post.happened_year is not null then json_strip_nulls(json_build_object(
    'year', post.happened_year, 'month', post.happened_month, 'day', post.happened_day)) end as happened,
         post.happened_year * 10000 + coalesce(post.happened_month, 0) * 100 + coalesce(post.happened_day, 0) as happened_on, post.author_id as from_id, null::uuid as circle_id
    from post
   where (post.reply_in is null and post.id in (
    select own.id from post own where own.author_id = $1
    union all
    select shared.post_id from post_circle shared
      join circle_member viewer on viewer.circle_id = shared.circle_id
     where viewer.person_id = $1 and viewer.removed_at is null and (shared.shared_at <= now() and not (exists (
  select 1 from post made where made.id = shared.post_id and (is_unanswered(made.child_id::uuid, shared.circle_id::uuid) or (is_new_to(made.child_id::uuid, shared.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, shared.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = shared.post_id and kept.circle_id = shared.circle_id and kept.person_id = $1)) and not exists (
  select 1 from taken_down down join post brought on brought.id = shared.post_id
   where down.circle_id = shared.circle_id and down.lifted_at is null and down.author_id = brought.author_id
     and is_same_as(down, 'post', shared.post_id::uuid)))
  ) and (post.author_id = $1 or (exists (select 1 from safety_check looked where looked.post_id = post.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.post_id = post.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = post.author_id)))))
     and ($2::uuid is null or exists (
  select 1 from post_circle at
   where at.post_id = post.id and at.circle_id = $2::uuid and (post.author_id = $1 or (at.shared_at <= now() and not (exists (
  select 1 from post made where made.id = at.post_id and (is_unanswered(made.child_id::uuid, at.circle_id::uuid) or (is_new_to(made.child_id::uuid, at.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, at.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = at.post_id and kept.circle_id = at.circle_id and kept.person_id = $1)) and not exists (
  select 1 from taken_down down join post brought on brought.id = at.post_id
   where down.circle_id = at.circle_id and down.lifted_at is null and down.author_id = brought.author_id
     and is_same_as(down, 'post', at.post_id::uuid)))))) union all 
  select memory.id, 'memory' as kind, 
  case when $2::uuid is null and memory.owner_id = $1 then memory.created_at else (
    select min(shared.shared_at) from memory_circle shared
      join circle_member mine on mine.circle_id = shared.circle_id and mine.person_id = $1 and mine.removed_at is null
     where shared.memory_id = memory.id and (memory.owner_id = $1 or (shared.shared_at <= now() and not exists (
  select 1 from taken_down down join memory brought on brought.id = shared.memory_id
   where down.circle_id = shared.circle_id and down.lifted_at is null and down.author_id = brought.owner_id
     and is_same_as(down, 'memory', shared.memory_id::uuid))))
       and ($2::uuid is null or shared.circle_id = $2::uuid)) end as arrived_at, case when memory.happened_year is not null then json_strip_nulls(json_build_object(
    'year', memory.happened_year, 'month', memory.happened_month, 'day', memory.happened_day)) end as happened,
         memory.happened_year * 10000 + coalesce(memory.happened_month, 0) * 100 + coalesce(memory.happened_day, 0) as happened_on, memory.owner_id as from_id, null::uuid as circle_id
    from memory
   where (memory.id in (
    select own.id from memory own where own.owner_id = $1
    union all
    select shared.memory_id from memory_circle shared
      join circle_member viewer on viewer.circle_id = shared.circle_id
     where viewer.person_id = $1 and viewer.removed_at is null and (shared.shared_at <= now() and not exists (
  select 1 from taken_down down join memory brought on brought.id = shared.memory_id
   where down.circle_id = shared.circle_id and down.lifted_at is null and down.author_id = brought.owner_id
     and is_same_as(down, 'memory', shared.memory_id::uuid)))
  ) and (memory.owner_id = $1 or (exists (select 1 from safety_check looked where looked.memory_id = memory.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.memory_id = memory.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = memory.owner_id)))))
     and ($2::uuid is null or exists (
  select 1 from memory_circle at
   where at.memory_id = memory.id and at.circle_id = $2::uuid and (memory.owner_id = $1 or (at.shared_at <= now() and not exists (
  select 1 from taken_down down join memory brought on brought.id = at.memory_id
   where down.circle_id = at.circle_id and down.lifted_at is null and down.author_id = brought.owner_id
     and is_same_as(down, 'memory', at.memory_id::uuid)))))) union all 
  select gathering_id, 'gathering', max(arrived_at), null::json, null::integer, asked_by, circle_id
    from (select thread.gathering_id, thread.asked_by, thread.circle_id, case
    when (thread.asked_by = $1 and turn.author_id = $1) or ($1 in (thread.asked_by, thread.teller_id)
    and ($1 = (case when thread.asked_by = $1 then thread.teller_id else thread.asked_by end) or not exists (
    select 1 from circle_member place
     where place.circle_id = thread.circle_id and place.person_id = $1 and place.was_here_before
       and not exists (
         select 1 from member_confirmation said
          where said.circle_id = place.circle_id and said.person_id = place.person_id
            and said.said_by = (case when thread.asked_by = $1 then thread.teller_id else thread.asked_by end) and said.is_them)))) then greatest(turn.created_at, turn.opens_at)
    else coalesce(case when turn.speaker_confirmed_at is not null
  then greatest(turn.speaker_confirmed_at, turn.created_at) end, (
      select min(case when story.speaker_confirmed_at is not null
  then greatest(story.speaker_confirmed_at, story.created_at) end) from turn story where story.thread_id = thread.id
    ) - interval '1 microsecond', turn.created_at)
  end as arrived_at
            from turn join thread on thread.id = turn.thread_id
           where (
    exists (select 1 from circle_member viewer
             where viewer.circle_id = thread.circle_id and viewer.person_id = $1 and viewer.removed_at is null)
    and (
      (thread.asked_by = $1 and turn.author_id = $1)
      or ($1 in (thread.asked_by, thread.teller_id)
    and ($1 = (case when thread.asked_by = $1 then thread.teller_id else thread.asked_by end) or not exists (
    select 1 from circle_member place
     where place.circle_id = thread.circle_id and place.person_id = $1 and place.was_here_before
       and not exists (
         select 1 from member_confirmation said
          where said.circle_id = place.circle_id and said.person_id = place.person_id
            and said.said_by = (case when thread.asked_by = $1 then thread.teller_id else thread.asked_by end) and said.is_them))))
      or (((turn.speaker_confirmed_by is not null and not exists (
  select 1 from taken_out join safety_check story_check on story_check.id = taken_out.check_id
   where story_check.turn_id = turn.id and taken_out.circle_id = thread.circle_id))
          or (turn.kind = 'question' and exists (
  select 1 from turn story where (story.speaker_confirmed_by is not null and not exists (
  select 1 from taken_out join safety_check story_check on story_check.id = taken_out.check_id
   where story_check.turn_id = story.id and taken_out.circle_id = thread.circle_id)
  and exists (select 1 from safety_check looked where looked.turn_id = story.id and looked.status = 'fine')) and story.thread_id in (
    select thread.id union all select side.id from thread side where side.told_under = thread.id))))
        and not exists (
  select 1 from (select near.id from thread near where near.gathering_id = thread.gathering_id
                 union all select thread.told_under) about
   where exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.thread_id = about.id and kept.circle_id = thread.circle_id and kept.person_id = $1) or exists (
     select 1 from turn asked where asked.thread_id = about.id and asked.child_id is not null and not asked.is_kept_back
        and (is_new_to(asked.child_id::uuid, thread.circle_id::uuid, $1::uuid) or is_unconfirmed(asked.child_id::uuid, thread.circle_id::uuid, $1::uuid)))))
    )
    and ((thread.asked_by = $1 and turn.author_id = $1) or not (turn.is_kept_back or (turn.opens_at is not null and turn.opens_at > now())
      or (is_unanswered(turn.child_id::uuid, thread.circle_id::uuid) or (is_new_to(turn.child_id::uuid, thread.circle_id::uuid, $1::uuid) or is_unconfirmed(turn.child_id::uuid, thread.circle_id::uuid, $1::uuid)))))
    and (turn.author_id = $1 or not exists (
  select 1 from turn asked where asked.thread_id = thread.id and ((asked.opens_at is not null and asked.opens_at > now())
    or ((asked.is_kept_back or (is_unanswered(asked.child_id::uuid, thread.circle_id::uuid) or (is_new_to(asked.child_id::uuid, thread.circle_id::uuid, $1::uuid) or is_unconfirmed(asked.child_id::uuid, thread.circle_id::uuid, $1::uuid))))
      and not exists (
  select 1 from guardian mine where mine.child_id = asked.child_id and mine.person_id = $1 and mine.agreed_at is not null)
      and not exists (select 1 from turn told where told.thread_id = thread.id and told.kind = 'story')))))
    and (turn.author_id = $1 or (exists (select 1 from safety_check looked where looked.turn_id = turn.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.turn_id = turn.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = turn.author_id))))
  ) and true and ($2::uuid is null or thread.circle_id = $2::uuid)) heard
   where ($5::timestamptz is null or arrived_at <= $5) and ($4::date is null or arrived_at < ($4::date + 1)::timestamp at time zone coalesce((select time_zone from person where id = $1), 'UTC'))
   group by gathering_id, asked_by, circle_id union all 
  select letter.id, 'letter' as kind, case when letter.from_id = $1 then letter.sent_at else (
           select lands_at from letter_delivery where letter_id = letter.id and person_id = $1) end as arrived_at,
         null::json as happened, null::integer as happened_on, letter.from_id,
         letter.circle_id
    from letter
   where (letter.id in (
    select own.id from letter own where own.from_id = $1 and own.removed_at is null
    union all
    select mine.letter_id from letter_delivery mine join letter theirs on theirs.id = mine.letter_id
     where mine.person_id = $1 and mine.removed_at is null and (mine.stopped_at is null and (mine.told_at is not null
    or (mine.lands_at <= $3::timestamptz and exists (select 1 from letter opened where opened.id = mine.letter_id and opened.opens_at <= now())
        and not exists (
  select 1 from letter unsaid_for where unsaid_for.id = mine.letter_id and (
    is_unanswered(unsaid_for.child_id::uuid, unsaid_for.circle_id::uuid) or (not unsaid_for.is_nameless and (is_new_to(unsaid_for.child_id::uuid, unsaid_for.circle_id::uuid, mine.person_id::uuid) or is_unconfirmed(unsaid_for.child_id::uuid, unsaid_for.circle_id::uuid, mine.person_id::uuid))
    or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.letter_id = unsaid_for.id and kept.circle_id = unsaid_for.circle_id and kept.person_id = mine.person_id))))
        and not exists (
  select 1 from letter brought join taken_down down on down.circle_id = brought.circle_id and down.author_id = brought.from_id
   where brought.id = mine.letter_id and brought.to_everyone and down.lifted_at is null and is_same_as(down, 'letter', mine.letter_id::uuid))
        and exists (select 1 from safety_check looked where looked.letter_id = mine.letter_id and looked.opened_at <= now()))))
       and not (not theirs.to_everyone and not (mine.person_id = theirs.from_id or not exists (
    select 1 from circle_member place
     where place.circle_id = theirs.circle_id and place.person_id = mine.person_id and place.was_here_before
       and not exists (
         select 1 from member_confirmation said
          where said.circle_id = place.circle_id and said.person_id = place.person_id
            and said.said_by = theirs.from_id and said.is_them)))) and not (not theirs.is_nameless and (is_new_to(theirs.child_id::uuid, theirs.circle_id::uuid, $1::uuid) or is_unconfirmed(theirs.child_id::uuid, theirs.circle_id::uuid, $1::uuid))
    or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.letter_id = theirs.id and kept.circle_id = theirs.circle_id and kept.person_id = $1))
       and not exists (
  select 1 from letter brought join taken_down down on down.circle_id = brought.circle_id and down.author_id = brought.from_id
   where brought.id = theirs.id and brought.to_everyone and down.lifted_at is null and is_same_as(down, 'letter', theirs.id::uuid))
       and (not theirs.to_everyone or exists (
         select 1 from circle_member viewer
          where viewer.circle_id = theirs.circle_id and viewer.person_id = $1 and viewer.removed_at is null))
  ) and (letter.from_id = $1 or (exists (select 1 from safety_check looked where looked.letter_id = letter.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.letter_id = letter.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = letter.from_id))))) and ($2::uuid is null or letter.circle_id = $2::uuid)),
     sorted as (select *, case when $6 = 'happened' then happened_on else 0 end as first from entry),
     page as (
       select * from sorted
        where first is not null and arrived_at is not null and case when $6 = 'happened'
  then ($12::date is null or first >= to_char($12::date, 'YYYYMMDD')::integer
        or first in (to_char($12::date, 'YYYYMMDD')::integer / 100 * 100, to_char($12::date, 'YYYYMMDD')::integer / 10000 * 10000))
   and ($4::date is null or first <= to_char($4::date, 'YYYYMMDD')::integer)
  else ($12::date is null or arrived_at >= ($12::date)::timestamp at time zone coalesce((select time_zone from person where id = $1), 'UTC'))
   and ($4::date is null or arrived_at < ($4::date + 1)::timestamp at time zone coalesce((select time_zone from person where id = $1), 'UTC')) end
          and ($7::integer is null or (first, arrived_at, id) < ($7, $8::timestamptz, $9::uuid))
        order by first desc, arrived_at desc, id desc limit $10),
     shared as (
  select post.id, circle_id from post_circle at join post on post.id = at.post_id
   where post.id in (select id from page) and (post.author_id = $1 or (at.shared_at <= now() and not (exists (
  select 1 from post made where made.id = at.post_id and (is_unanswered(made.child_id::uuid, at.circle_id::uuid) or (is_new_to(made.child_id::uuid, at.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, at.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = at.post_id and kept.circle_id = at.circle_id and kept.person_id = $1)) and not exists (
  select 1 from taken_down down join post brought on brought.id = at.post_id
   where down.circle_id = at.circle_id and down.lifted_at is null and down.author_id = brought.author_id
     and is_same_as(down, 'post', at.post_id::uuid))))
  union all
  select memory.id, circle_id from memory_circle at join memory on memory.id = at.memory_id
   where memory.id in (select id from page) and (memory.owner_id = $1 or (at.shared_at <= now() and not exists (
  select 1 from taken_down down join memory brought on brought.id = at.memory_id
   where down.circle_id = at.circle_id and down.lifted_at is null and down.author_id = brought.owner_id
     and is_same_as(down, 'memory', at.memory_id::uuid)))))
     select page.id, page.kind, to_char(page.arrived_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "arrivedAt", page.happened,
            json_build_object('personId', sender.id, 'name', sender.name) as "from",
            (select coalesce(json_agg(json_build_object('id', circle.id, 'name', circle.name)
                                      order by circle.name, circle.id), '[]')
               from circle join circle_member mine on mine.circle_id = circle.id
              where mine.person_id = $1 and mine.removed_at is null
                and (circle.id = page.circle_id
                     or circle.id in (select shared.circle_id from shared where shared.id = page.id))
            ) as circles,
            page.kind in ('post', 'memory') and not exists (select 1 from shared where shared.id = page.id) as private,
            case page.kind
  when 'post' then exists (select 1 from post where post.id = page.id and (post.author_id <> $1
  and exists (
  select 1 from post_circle at join circle_member mine on mine.circle_id = at.circle_id
   where at.post_id = post.id and mine.person_id = $1 and mine.removed_at is null
     and (at.shared_at <= now() and not (exists (
  select 1 from post made where made.id = at.post_id and (is_unanswered(made.child_id::uuid, at.circle_id::uuid) or (is_new_to(made.child_id::uuid, at.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, at.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = at.post_id and kept.circle_id = at.circle_id and kept.person_id = $1)) and not exists (
  select 1 from taken_down down join post brought on brought.id = at.post_id
   where down.circle_id = at.circle_id and down.lifted_at is null and down.author_id = brought.author_id
     and is_same_as(down, 'post', at.post_id::uuid))) and at.shared_at > mine.came_at)
  and not exists (select 1 from seen where seen.person_id = $1 and seen.post_id = post.id)))
  when 'letter' then exists (select 1 from letter where letter.id = page.id and (letter.from_id <> $1
  and (not letter.to_everyone or exists (
  select 1 from letter_delivery came join circle_member mine
      on mine.circle_id = letter.circle_id and mine.person_id = came.person_id
   where came.letter_id = letter.id and came.person_id = $1 and came.lands_at > mine.came_at))
  and not exists (select 1 from seen where seen.person_id = $1 and seen.letter_id = letter.id)))
  when 'memory' then exists (select 1 from memory where memory.id = page.id and (memory.owner_id <> $1
  and exists (
  select 1 from memory_circle at join circle_member mine on mine.circle_id = at.circle_id
   where at.memory_id = memory.id and mine.person_id = $1 and mine.removed_at is null
     and (at.shared_at <= now() and not exists (
  select 1 from taken_down down join memory brought on brought.id = at.memory_id
   where down.circle_id = at.circle_id and down.lifted_at is null and down.author_id = brought.owner_id
     and is_same_as(down, 'memory', at.memory_id::uuid))) and at.shared_at > mine.came_at)
  and not exists (select 1 from seen where seen.person_id = $1 and seen.memory_id = memory.id)))
  else false end as "isNew",
            json_build_array(page.first, to_char(arrived_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), page.id) as place
       from page join person sender on sender.id = page.from_id
      order by page.first desc, page.arrived_at desc, page.id desc) kept;
end $kept$;
