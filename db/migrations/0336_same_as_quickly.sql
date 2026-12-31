-- For api/src/access/taken-down.ts. It says the same as in 0335. A list asks it for every thing there is, so its plans are
-- kept, each is about one kind only, and it always begins with the files of the one thing.
create or replace function is_same_as(taken_down, text, uuid) returns boolean language plpgsql stable
  set plan_cache_mode = force_generic_plan as $$
begin
  if cardinality($1.paths) = 0 then
    if $1.kind = $2 and $1.thing_id = $3 then return true; end if;
    if $2 = 'post' then
      return $1.stood_under is not distinct from (select coalesce(under_post, under_memory, under_letter) from post where id = $3)
        and exists (select 1 from safety_check where post_id = $3 and content = $1.content);
    end if;
    if $1.stood_under is not null then return false; end if;
    if $2 = 'memory' then return exists (select 1 from safety_check where memory_id = $3 and content = $1.content); end if;
    if $2 = 'letter' then return exists (select 1 from safety_check where letter_id = $3 and content = $1.content); end if;
    return false;
  end if;
  if $2 = 'post' then
    return exists (select 1 from post_media its cross join lateral (
        select path, print, as_big_as(media) as size from media where id = its.media_id offset 0) file
      where its.post_id = $3 and (path = any($1.paths) or print = any($1.prints) or size = any($1.prints)));
  end if;
  if $2 = 'memory' then
    return exists (select 1 from memory_thing its cross join lateral (
        select path, print, as_big_as(media) as size from media where id = its.media_id offset 0) file
      where its.memory_id = $3 and (path = any($1.paths) or print = any($1.prints) or size = any($1.prints)));
  end if;
  if $2 = 'letter' then
    return exists (select 1 from letter_media its cross join lateral (
        select path, print, as_big_as(media) as size from media where id = its.media_id offset 0) file
      where its.letter_id = $3 and (path = any($1.paths) or print = any($1.prints) or size = any($1.prints)));
  end if;
  if $2 = 'turn' then
    return exists (select 1 from (
        select media_id from turn_media where turn_id = $3
        union all select recording.id from turn told join media recording on recording.path = told.audio_path
          where told.id = $3 and told.has_files) its cross join lateral (
        select path, print, as_big_as(media) as size from media where id = its.media_id offset 0) file
      where path = any($1.paths) or print = any($1.prints) or size = any($1.prints));
  end if;
  return false;
end $$;

-- Written by `npm run kept-questions` from the rules in api/src, which api/src/core/kept-question.ts explains. Postgres
-- keeps the plan of each of these questions, instead of planning it anew each time.

create function letter_there_2(uuid, uuid, uuid, timestamptz, timestamptz) returns setof json
  language plpgsql stable set plan_cache_mode = force_generic_plan set jit = off as $kept$
begin
  return query select row_to_json(kept) from (select true as there from letter join circle_member reader on reader.circle_id = letter.circle_id
     where letter.id = $1 and letter.circle_id = $2 and reader.person_id = $3 and reader.removed_at is null
       and (letter.from_id <> $3 or exists (select 1 from letter_delivery arrived
         where arrived.letter_id = letter.id and (arrived.stopped_at is null and (arrived.told_at is not null
    or (arrived.lands_at <= $4::timestamptz and exists (select 1 from letter opened where opened.id = arrived.letter_id and opened.opens_at <= $5)
        and not exists (
  select 1 from letter unsaid_for where unsaid_for.id = arrived.letter_id and (
    is_unanswered(unsaid_for.child_id::uuid, unsaid_for.circle_id::uuid) or (not unsaid_for.is_nameless and (is_new_to(unsaid_for.child_id::uuid, unsaid_for.circle_id::uuid, arrived.person_id::uuid) or is_unconfirmed(unsaid_for.child_id::uuid, unsaid_for.circle_id::uuid, arrived.person_id::uuid))
    or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.letter_id = unsaid_for.id and kept.circle_id = unsaid_for.circle_id and kept.person_id = arrived.person_id))))
        and not exists (
  select 1 from letter brought join taken_down down on down.circle_id = brought.circle_id and down.author_id = brought.from_id
    left join safety_check said on said.letter_id = brought.id
   where brought.id = arrived.letter_id and brought.to_everyone and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'letter', brought.id::uuid)) offset 0)
        and exists (select 1 from safety_check looked where looked.letter_id = arrived.letter_id and looked.opened_at <= $5)))) and not (not letter.to_everyone and not (arrived.person_id = letter.from_id or not exists (
    select 1 from circle_member place
     where place.circle_id = letter.circle_id and place.person_id = arrived.person_id and place.was_here_before
       and not exists (
         select 1 from member_confirmation said
          where said.circle_id = place.circle_id and said.person_id = place.person_id
            and said.said_by = letter.from_id and said.is_them))))))
       and exists (select 1 from safety_check looked where looked.letter_id = letter.id and looked.status = 'fine') and (letter.id in (
    select own.id from letter own where own.from_id = $3 and own.removed_at is null
    union all
    select mine.letter_id from letter_delivery mine join letter theirs on theirs.id = mine.letter_id
     where mine.person_id = $3 and mine.removed_at is null and (mine.stopped_at is null and (mine.told_at is not null
    or (mine.lands_at <= $4::timestamptz and exists (select 1 from letter opened where opened.id = mine.letter_id and opened.opens_at <= $5)
        and not exists (
  select 1 from letter unsaid_for where unsaid_for.id = mine.letter_id and (
    is_unanswered(unsaid_for.child_id::uuid, unsaid_for.circle_id::uuid) or (not unsaid_for.is_nameless and (is_new_to(unsaid_for.child_id::uuid, unsaid_for.circle_id::uuid, mine.person_id::uuid) or is_unconfirmed(unsaid_for.child_id::uuid, unsaid_for.circle_id::uuid, mine.person_id::uuid))
    or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.letter_id = unsaid_for.id and kept.circle_id = unsaid_for.circle_id and kept.person_id = mine.person_id))))
        and not exists (
  select 1 from letter brought join taken_down down on down.circle_id = brought.circle_id and down.author_id = brought.from_id
    left join safety_check said on said.letter_id = brought.id
   where brought.id = mine.letter_id and brought.to_everyone and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'letter', brought.id::uuid)) offset 0)
        and exists (select 1 from safety_check looked where looked.letter_id = mine.letter_id and looked.opened_at <= $5))))
       and not (not theirs.to_everyone and not (mine.person_id = theirs.from_id or not exists (
    select 1 from circle_member place
     where place.circle_id = theirs.circle_id and place.person_id = mine.person_id and place.was_here_before
       and not exists (
         select 1 from member_confirmation said
          where said.circle_id = place.circle_id and said.person_id = place.person_id
            and said.said_by = theirs.from_id and said.is_them)))) and not (not theirs.is_nameless and (is_new_to(theirs.child_id::uuid, theirs.circle_id::uuid, $3::uuid) or is_unconfirmed(theirs.child_id::uuid, theirs.circle_id::uuid, $3::uuid))
    or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.letter_id = theirs.id and kept.circle_id = theirs.circle_id and kept.person_id = $3))
       and not exists (
  select 1 from letter brought join taken_down down on down.circle_id = brought.circle_id and down.author_id = brought.from_id
    left join safety_check said on said.letter_id = brought.id
   where brought.id = theirs.id and brought.to_everyone and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'letter', brought.id::uuid)) offset 0)
       and (not theirs.to_everyone or exists (
         select 1 from circle_member viewer
          where viewer.circle_id = theirs.circle_id and viewer.person_id = $3 and viewer.removed_at is null))
  ) and (letter.from_id = $3 or (exists (select 1 from safety_check looked where looked.letter_id = letter.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.letter_id = letter.id and report.by_id = $3)
  or exists (select 1 from block where block.by_id = $3 and block.person_id = letter.from_id)))))) kept;
end $kept$;

create function last_arrived_6(uuid, uuid[], timestamptz, date, timestamptz) returns setof json
  language plpgsql stable set plan_cache_mode = force_generic_plan set jit = off as $kept$
begin
  return query select row_to_json(kept) from (with clock as (select $3::timestamptz, $4::date, $5::timestamptz)
     select wanted.id, to_char(newest.at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as at from unnest($2::uuid[]) as wanted (id)
      cross join lateral (
        select max(arrived_at) as at from (
          select arrived_at from (
  select post.id, 'post' as kind, 
  case when wanted.id is null and post.author_id = $1 then post.created_at else (
    select min(shared.shared_at) from post_circle shared
      join circle_member mine on mine.circle_id = shared.circle_id and mine.person_id = $1 and mine.removed_at is null
     where shared.post_id = post.id and (post.author_id = $1 or (shared.shared_at <= now() and not (exists (
  select 1 from post made where made.id = shared.post_id and (is_unanswered(made.child_id::uuid, shared.circle_id::uuid) or (is_new_to(made.child_id::uuid, shared.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, shared.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = shared.post_id and kept.circle_id = shared.circle_id and kept.person_id = $1)) and not exists (
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = shared.post_id and down.circle_id = shared.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0)))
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
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = shared.post_id and down.circle_id = shared.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0))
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
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = at.post_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0))))) union all 
  select memory.id, 'memory' as kind, 
  case when wanted.id is null and memory.owner_id = $1 then memory.created_at else (
    select min(shared.shared_at) from memory_circle shared
      join circle_member mine on mine.circle_id = shared.circle_id and mine.person_id = $1 and mine.removed_at is null
     where shared.memory_id = memory.id and (memory.owner_id = $1 or (shared.shared_at <= now() and not exists (
  select 1 from memory brought join taken_down down on down.author_id = brought.owner_id left join safety_check said on said.memory_id = brought.id
   where brought.id = shared.memory_id and down.circle_id = shared.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'memory', brought.id::uuid)) offset 0)))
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
  select 1 from memory brought join taken_down down on down.author_id = brought.owner_id left join safety_check said on said.memory_id = brought.id
   where brought.id = shared.memory_id and down.circle_id = shared.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'memory', brought.id::uuid)) offset 0))
  ) and (memory.owner_id = $1 or (exists (select 1 from safety_check looked where looked.memory_id = memory.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.memory_id = memory.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = memory.owner_id)))))
     and (wanted.id is null or exists (
  select 1 from memory_circle at
   where at.memory_id = memory.id and at.circle_id = wanted.id and (memory.owner_id = $1 or (at.shared_at <= now() and not exists (
  select 1 from memory brought join taken_down down on down.author_id = brought.owner_id left join safety_check said on said.memory_id = brought.id
   where brought.id = at.memory_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'memory', brought.id::uuid)) offset 0))))) union all 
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
   where story_check.turn_id = story.id and taken_out.circle_id = thread.circle_id) and not (story.has_files and exists (
  select 1 from taken_down down where down.circle_id = thread.circle_id and down.lifted_at is null
     and down.author_id = story.author_id and ((cardinality(down.paths) > 0 or down.thing_id = story.id or down.content = null) is true and is_same_as(down, 'turn', story.id::uuid))))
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
    and (turn.author_id = $1 or not (turn.has_files and exists (
  select 1 from taken_down down where down.circle_id = thread.circle_id and down.lifted_at is null
     and down.author_id = turn.author_id and ((cardinality(down.paths) > 0 or down.thing_id = turn.id or down.content = null) is true and is_same_as(down, 'turn', turn.id::uuid)))))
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
    left join safety_check said on said.letter_id = brought.id
   where brought.id = mine.letter_id and brought.to_everyone and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'letter', brought.id::uuid)) offset 0)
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
    left join safety_check said on said.letter_id = brought.id
   where brought.id = theirs.id and brought.to_everyone and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'letter', brought.id::uuid)) offset 0)
       and (not theirs.to_everyone or exists (
         select 1 from circle_member viewer
          where viewer.circle_id = theirs.circle_id and viewer.person_id = $1 and viewer.removed_at is null))
  ) and (letter.from_id = $1 or (exists (select 1 from safety_check looked where looked.letter_id = letter.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.letter_id = letter.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = letter.from_id))))) and (wanted.id is null or letter.circle_id = wanted.id)) entry
          union all select replied_at from (
  select coalesce(post.under_post, post.under_memory, post.under_letter) as id, max(post.reply_opens_at) as replied_at from post
   where (post.reply_in = any(array(select circle_id from circle_member where person_id = $1 and removed_at is null))
  and (wanted.id is null or post.reply_in = wanted.id) and (post.reply_opens_at <= now() and not (
  select exists (
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = replied.post_id and down.circle_id = replied.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0) from (select post.id as post_id, post.reply_in as circle_id) replied)) and (post.reply_in is not null
  and (post.author_id = $1 or ((post.reply_opens_at <= now() and not (
  select exists (
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = replied.post_id and down.circle_id = replied.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0) from (select post.id as post_id, post.reply_in as circle_id) replied)) and not (cardinality(post.was_for) > 0 and (
  exists (
  select 1 from child about where mark_of(about.id) = any(post.was_for) and not (exists (
  select 1 from guardian mine where mine.child_id = about.id and mine.person_id = $1 and mine.agreed_at is not null) or exists (
  select 1 from child_circle home join circle_member mine on mine.circle_id = home.circle_id
   where home.child_id = about.id and mine.person_id = $1 and mine.removed_at is null
     and (
  exists (select 1 from guardian allowed where allowed.child_id = about.id and allowed.agreed_at is not null)
  and not exists (
    select 1 from guardian missing
     where missing.child_id = about.id and missing.agreed_at is not null and not exists (
       select 1 from child_circle yes
        where yes.child_id = missing.child_id and yes.person_id = missing.person_id and yes.circle_id = home.circle_id
          and yes.has_answered))) and not (is_unanswered(about.id::uuid, home.circle_id::uuid) or (is_new_to(about.id::uuid, home.circle_id::uuid, $1::uuid) or is_unconfirmed(about.id::uuid, home.circle_id::uuid, $1::uuid)))))) or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = post.id and kept.circle_id = post.reply_in and kept.person_id = $1)
  or (exists (
  select 1 from unnest(post.was_for) went (mark) where not exists (select 1 from child where mark_of(child.id) = went.mark)) and not exists (
    select 1 from circle_member came where came.circle_id = post.reply_in and came.person_id = $1
       and came.came_at <= post.created_at - interval '1 minute')))))) and (exists (select 1 from post above where above.id = post.under_post
      and exists (
  select 1 from post_circle at join circle_member reader on reader.circle_id = at.circle_id
   where at.post_id = above.id and at.circle_id = post.reply_in and reader.person_id = $1 and reader.removed_at is null
     and (at.shared_at <= now() and not (exists (
  select 1 from post made where made.id = at.post_id and (is_unanswered(made.child_id::uuid, at.circle_id::uuid) or (is_new_to(made.child_id::uuid, at.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, at.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = at.post_id and kept.circle_id = at.circle_id and kept.person_id = $1)) and not exists (
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = at.post_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0)) and exists (select 1 from safety_check looked where looked.post_id = above.id and looked.status = 'fine')
     and (above.author_id = $1 or (exists (select 1 from safety_check looked where looked.post_id = above.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.post_id = above.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = above.author_id)))))) or exists (select 1 from memory above where above.id = post.under_memory
      and exists (
  select 1 from memory_circle at join circle_member reader on reader.circle_id = at.circle_id
   where at.memory_id = above.id and at.circle_id = post.reply_in and reader.person_id = $1 and reader.removed_at is null
     and (at.shared_at <= now() and not exists (
  select 1 from memory brought join taken_down down on down.author_id = brought.owner_id left join safety_check said on said.memory_id = brought.id
   where brought.id = at.memory_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'memory', brought.id::uuid)) offset 0)) and exists (select 1 from safety_check looked where looked.memory_id = above.id and looked.status = 'fine')
     and (above.owner_id = $1 or (exists (select 1 from safety_check looked where looked.memory_id = above.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.memory_id = above.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = above.owner_id)))))) or exists (select 1 from letter above where above.id = post.under_letter
      and exists (select 1 from letter_there_2(above.id, post.reply_in, $1, $3, now()))))
  and (post.author_id = $1 or (exists (select 1 from safety_check looked where looked.post_id = post.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.post_id = post.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = post.author_id)))))) and ($5::timestamptz is null or post.reply_opens_at <= $5)
     and ($4::date is null or post.reply_opens_at < ($4::date + 1)::timestamp at time zone coalesce((select time_zone from person where id = $1), 'UTC'))
   group by 1) replied) came) newest) kept;
end $kept$;

create function circles_with_new_things_6(uuid, timestamptz) returns setof json
  language plpgsql stable set plan_cache_mode = force_generic_plan set jit = off as $kept$
begin
  return query select row_to_json(kept) from (select distinct circle_id as id from (
       
    select at.circle_id from post join post_circle at on at.post_id = post.id
     where (at.shared_at <= now() and not (exists (
  select 1 from post made where made.id = at.post_id and (is_unanswered(made.child_id::uuid, at.circle_id::uuid) or (is_new_to(made.child_id::uuid, at.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, at.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = at.post_id and kept.circle_id = at.circle_id and kept.person_id = $1)) and not exists (
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = at.post_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0)) and (post.author_id <> $1
  and exists (
  select 1 from post_circle at join circle_member mine on mine.circle_id = at.circle_id
   where at.post_id = post.id and mine.person_id = $1 and mine.removed_at is null
     and (at.shared_at <= now() and not (exists (
  select 1 from post made where made.id = at.post_id and (is_unanswered(made.child_id::uuid, at.circle_id::uuid) or (is_new_to(made.child_id::uuid, at.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, at.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = at.post_id and kept.circle_id = at.circle_id and kept.person_id = $1)) and not exists (
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = at.post_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0)) and at.shared_at > mine.came_at)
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
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = shared.post_id and down.circle_id = shared.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0))
  ) and (post.author_id = $1 or (exists (select 1 from safety_check looked where looked.post_id = post.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.post_id = post.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = post.author_id))))) union all 
    select at.circle_id from memory join memory_circle at on at.memory_id = memory.id
     where (at.shared_at <= now() and not exists (
  select 1 from memory brought join taken_down down on down.author_id = brought.owner_id left join safety_check said on said.memory_id = brought.id
   where brought.id = at.memory_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'memory', brought.id::uuid)) offset 0)) and (memory.owner_id <> $1
  and exists (
  select 1 from memory_circle at join circle_member mine on mine.circle_id = at.circle_id
   where at.memory_id = memory.id and mine.person_id = $1 and mine.removed_at is null
     and (at.shared_at <= now() and not exists (
  select 1 from memory brought join taken_down down on down.author_id = brought.owner_id left join safety_check said on said.memory_id = brought.id
   where brought.id = at.memory_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'memory', brought.id::uuid)) offset 0)) and at.shared_at > mine.came_at)
  and not exists (select 1 from seen where seen.person_id = $1 and seen.memory_id = memory.id)) and (memory.id in (
    select own.id from memory own where own.owner_id = $1
    union all
    select shared.memory_id from memory_circle shared
      join circle_member viewer on viewer.circle_id = shared.circle_id
     where viewer.person_id = $1 and viewer.removed_at is null and (shared.shared_at <= now() and not exists (
  select 1 from memory brought join taken_down down on down.author_id = brought.owner_id left join safety_check said on said.memory_id = brought.id
   where brought.id = shared.memory_id and down.circle_id = shared.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'memory', brought.id::uuid)) offset 0))
  ) and (memory.owner_id = $1 or (exists (select 1 from safety_check looked where looked.memory_id = memory.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.memory_id = memory.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = memory.owner_id))))) union all
       select post.reply_in from post where (post.author_id <> $1 and (post.reply_in = any(array(select circle_id from circle_member where person_id = $1 and removed_at is null))
  and (null::uuid is null or post.reply_in = null::uuid) and (post.reply_opens_at <= now() and not (
  select exists (
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = replied.post_id and down.circle_id = replied.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0) from (select post.id as post_id, post.reply_in as circle_id) replied)) and (post.reply_in is not null
  and (post.author_id = $1 or ((post.reply_opens_at <= now() and not (
  select exists (
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = replied.post_id and down.circle_id = replied.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0) from (select post.id as post_id, post.reply_in as circle_id) replied)) and not (cardinality(post.was_for) > 0 and (
  exists (
  select 1 from child about where mark_of(about.id) = any(post.was_for) and not (exists (
  select 1 from guardian mine where mine.child_id = about.id and mine.person_id = $1 and mine.agreed_at is not null) or exists (
  select 1 from child_circle home join circle_member mine on mine.circle_id = home.circle_id
   where home.child_id = about.id and mine.person_id = $1 and mine.removed_at is null
     and (
  exists (select 1 from guardian allowed where allowed.child_id = about.id and allowed.agreed_at is not null)
  and not exists (
    select 1 from guardian missing
     where missing.child_id = about.id and missing.agreed_at is not null and not exists (
       select 1 from child_circle yes
        where yes.child_id = missing.child_id and yes.person_id = missing.person_id and yes.circle_id = home.circle_id
          and yes.has_answered))) and not (is_unanswered(about.id::uuid, home.circle_id::uuid) or (is_new_to(about.id::uuid, home.circle_id::uuid, $1::uuid) or is_unconfirmed(about.id::uuid, home.circle_id::uuid, $1::uuid)))))) or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = post.id and kept.circle_id = post.reply_in and kept.person_id = $1)
  or (exists (
  select 1 from unnest(post.was_for) went (mark) where not exists (select 1 from child where mark_of(child.id) = went.mark)) and not exists (
    select 1 from circle_member came where came.circle_id = post.reply_in and came.person_id = $1
       and came.came_at <= post.created_at - interval '1 minute')))))) and (exists (select 1 from post above where above.id = post.under_post
      and exists (
  select 1 from post_circle at join circle_member reader on reader.circle_id = at.circle_id
   where at.post_id = above.id and at.circle_id = post.reply_in and reader.person_id = $1 and reader.removed_at is null
     and (at.shared_at <= now() and not (exists (
  select 1 from post made where made.id = at.post_id and (is_unanswered(made.child_id::uuid, at.circle_id::uuid) or (is_new_to(made.child_id::uuid, at.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, at.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = at.post_id and kept.circle_id = at.circle_id and kept.person_id = $1)) and not exists (
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = at.post_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0)) and exists (select 1 from safety_check looked where looked.post_id = above.id and looked.status = 'fine')
     and (above.author_id = $1 or (exists (select 1 from safety_check looked where looked.post_id = above.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.post_id = above.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = above.author_id)))))) or exists (select 1 from memory above where above.id = post.under_memory
      and exists (
  select 1 from memory_circle at join circle_member reader on reader.circle_id = at.circle_id
   where at.memory_id = above.id and at.circle_id = post.reply_in and reader.person_id = $1 and reader.removed_at is null
     and (at.shared_at <= now() and not exists (
  select 1 from memory brought join taken_down down on down.author_id = brought.owner_id left join safety_check said on said.memory_id = brought.id
   where brought.id = at.memory_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'memory', brought.id::uuid)) offset 0)) and exists (select 1 from safety_check looked where looked.memory_id = above.id and looked.status = 'fine')
     and (above.owner_id = $1 or (exists (select 1 from safety_check looked where looked.memory_id = above.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.memory_id = above.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = above.owner_id)))))) or exists (select 1 from letter above where above.id = post.under_letter
      and exists (select 1 from letter_there_2(above.id, post.reply_in, $1, $2, now()))))
  and (post.author_id = $1 or (exists (select 1 from safety_check looked where looked.post_id = post.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.post_id = post.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = post.author_id))))))
  and exists (select 1 from circle_member mine where mine.circle_id = post.reply_in and mine.person_id = $1
                 and mine.removed_at is null and post.reply_opens_at > mine.came_at)
  and not exists (select 1 from seen where seen.person_id = $1 and seen.post_id = post.id)) union all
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
    left join safety_check said on said.letter_id = brought.id
   where brought.id = mine.letter_id and brought.to_everyone and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'letter', brought.id::uuid)) offset 0)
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
    left join safety_check said on said.letter_id = brought.id
   where brought.id = theirs.id and brought.to_everyone and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'letter', brought.id::uuid)) offset 0)
       and (not theirs.to_everyone or exists (
         select 1 from circle_member viewer
          where viewer.circle_id = theirs.circle_id and viewer.person_id = $1 and viewer.removed_at is null))
  ) and (letter.from_id = $1 or (exists (select 1 from safety_check looked where looked.letter_id = letter.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.letter_id = letter.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = letter.from_id)))))) things) kept;
end $kept$;

create function circles_with_news_3(uuid) returns setof json
  language plpgsql stable set plan_cache_mode = force_generic_plan set jit = off as $kept$
begin
  return query select row_to_json(kept) from (select distinct thread.circle_id as id from turn join thread on thread.id = turn.thread_id 
       cross join lateral (select case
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
  end as arrived_at) reached
       left join heard on heard.thread_id = thread.id and heard.person_id = $1
      where (turn.author_id <> $1 and (heard.heard_at is null or arrived_at > heard.heard_at)
  and ($1 in (thread.asked_by, thread.teller_id) or exists (
    select 1 from circle_member mine
     where mine.circle_id = thread.circle_id and mine.person_id = $1 and arrived_at > mine.came_at))) and (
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
   where story_check.turn_id = story.id and taken_out.circle_id = thread.circle_id) and not (story.has_files and exists (
  select 1 from taken_down down where down.circle_id = thread.circle_id and down.lifted_at is null
     and down.author_id = story.author_id and ((cardinality(down.paths) > 0 or down.thing_id = story.id or down.content = null) is true and is_same_as(down, 'turn', story.id::uuid))))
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
    and (turn.author_id = $1 or not (turn.has_files and exists (
  select 1 from taken_down down where down.circle_id = thread.circle_id and down.lifted_at is null
     and down.author_id = turn.author_id and ((cardinality(down.paths) > 0 or down.thing_id = turn.id or down.content = null) is true and is_same_as(down, 'turn', turn.id::uuid)))))
    and (turn.author_id = $1 or (exists (select 1 from safety_check looked where looked.turn_id = turn.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.turn_id = turn.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = turn.author_id))))
  )) kept;
end $kept$;

create function timeline_6(uuid, uuid, timestamptz, date, timestamptz, text, integer, timestamptz, uuid, bigint, uuid, date) returns setof json
  language plpgsql stable set plan_cache_mode = force_generic_plan set jit = off as $kept$
begin
  return query select row_to_json(kept) from (
     with clock as (select $3::timestamptz, $11::uuid, $5::timestamptz),
     entry as (
  select id, kind, case when $6 = 'happened' then arrived_at else greatest(arrived_at, last_reply_at) end as arrived_at,
         happened, happened_on, from_id, circle_id
    from (select *, max(replied_at) over (partition by id) as last_reply_at from (
            select *, null::timestamptz as replied_at from (
  select post.id, 'post' as kind, 
  case when $2::uuid is null and post.author_id = $1 then post.created_at else (
    select min(shared.shared_at) from post_circle shared
      join circle_member mine on mine.circle_id = shared.circle_id and mine.person_id = $1 and mine.removed_at is null
     where shared.post_id = post.id and (post.author_id = $1 or (shared.shared_at <= now() and not (exists (
  select 1 from post made where made.id = shared.post_id and (is_unanswered(made.child_id::uuid, shared.circle_id::uuid) or (is_new_to(made.child_id::uuid, shared.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, shared.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = shared.post_id and kept.circle_id = shared.circle_id and kept.person_id = $1)) and not exists (
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = shared.post_id and down.circle_id = shared.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0)))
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
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = shared.post_id and down.circle_id = shared.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0))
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
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = at.post_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0))))) union all 
  select memory.id, 'memory' as kind, 
  case when $2::uuid is null and memory.owner_id = $1 then memory.created_at else (
    select min(shared.shared_at) from memory_circle shared
      join circle_member mine on mine.circle_id = shared.circle_id and mine.person_id = $1 and mine.removed_at is null
     where shared.memory_id = memory.id and (memory.owner_id = $1 or (shared.shared_at <= now() and not exists (
  select 1 from memory brought join taken_down down on down.author_id = brought.owner_id left join safety_check said on said.memory_id = brought.id
   where brought.id = shared.memory_id and down.circle_id = shared.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'memory', brought.id::uuid)) offset 0)))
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
  select 1 from memory brought join taken_down down on down.author_id = brought.owner_id left join safety_check said on said.memory_id = brought.id
   where brought.id = shared.memory_id and down.circle_id = shared.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'memory', brought.id::uuid)) offset 0))
  ) and (memory.owner_id = $1 or (exists (select 1 from safety_check looked where looked.memory_id = memory.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.memory_id = memory.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = memory.owner_id)))))
     and ($2::uuid is null or exists (
  select 1 from memory_circle at
   where at.memory_id = memory.id and at.circle_id = $2::uuid and (memory.owner_id = $1 or (at.shared_at <= now() and not exists (
  select 1 from memory brought join taken_down down on down.author_id = brought.owner_id left join safety_check said on said.memory_id = brought.id
   where brought.id = at.memory_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'memory', brought.id::uuid)) offset 0))))) union all 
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
   where story_check.turn_id = story.id and taken_out.circle_id = thread.circle_id) and not (story.has_files and exists (
  select 1 from taken_down down where down.circle_id = thread.circle_id and down.lifted_at is null
     and down.author_id = story.author_id and ((cardinality(down.paths) > 0 or down.thing_id = story.id or down.content = null) is true and is_same_as(down, 'turn', story.id::uuid))))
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
    and (turn.author_id = $1 or not (turn.has_files and exists (
  select 1 from taken_down down where down.circle_id = thread.circle_id and down.lifted_at is null
     and down.author_id = turn.author_id and ((cardinality(down.paths) > 0 or down.thing_id = turn.id or down.content = null) is true and is_same_as(down, 'turn', turn.id::uuid)))))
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
    left join safety_check said on said.letter_id = brought.id
   where brought.id = mine.letter_id and brought.to_everyone and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'letter', brought.id::uuid)) offset 0)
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
    left join safety_check said on said.letter_id = brought.id
   where brought.id = theirs.id and brought.to_everyone and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'letter', brought.id::uuid)) offset 0)
       and (not theirs.to_everyone or exists (
         select 1 from circle_member viewer
          where viewer.circle_id = theirs.circle_id and viewer.person_id = $1 and viewer.removed_at is null))
  ) and (letter.from_id = $1 or (exists (select 1 from safety_check looked where looked.letter_id = letter.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.letter_id = letter.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = letter.from_id))))) and ($2::uuid is null or letter.circle_id = $2::uuid)) shown union all
            select id, null, null, null, null, null, null, replied_at from (
  select coalesce(post.under_post, post.under_memory, post.under_letter) as id, max(post.reply_opens_at) as replied_at from post
   where (post.reply_in = any(array(select circle_id from circle_member where person_id = $1 and removed_at is null))
  and ($2::uuid is null or post.reply_in = $2::uuid) and (post.reply_opens_at <= now() and not (
  select exists (
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = replied.post_id and down.circle_id = replied.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0) from (select post.id as post_id, post.reply_in as circle_id) replied)) and (post.reply_in is not null
  and (post.author_id = $1 or ((post.reply_opens_at <= now() and not (
  select exists (
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = replied.post_id and down.circle_id = replied.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0) from (select post.id as post_id, post.reply_in as circle_id) replied)) and not (cardinality(post.was_for) > 0 and (
  exists (
  select 1 from child about where mark_of(about.id) = any(post.was_for) and not (exists (
  select 1 from guardian mine where mine.child_id = about.id and mine.person_id = $1 and mine.agreed_at is not null) or exists (
  select 1 from child_circle home join circle_member mine on mine.circle_id = home.circle_id
   where home.child_id = about.id and mine.person_id = $1 and mine.removed_at is null
     and (
  exists (select 1 from guardian allowed where allowed.child_id = about.id and allowed.agreed_at is not null)
  and not exists (
    select 1 from guardian missing
     where missing.child_id = about.id and missing.agreed_at is not null and not exists (
       select 1 from child_circle yes
        where yes.child_id = missing.child_id and yes.person_id = missing.person_id and yes.circle_id = home.circle_id
          and yes.has_answered))) and not (is_unanswered(about.id::uuid, home.circle_id::uuid) or (is_new_to(about.id::uuid, home.circle_id::uuid, $1::uuid) or is_unconfirmed(about.id::uuid, home.circle_id::uuid, $1::uuid)))))) or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = post.id and kept.circle_id = post.reply_in and kept.person_id = $1)
  or (exists (
  select 1 from unnest(post.was_for) went (mark) where not exists (select 1 from child where mark_of(child.id) = went.mark)) and not exists (
    select 1 from circle_member came where came.circle_id = post.reply_in and came.person_id = $1
       and came.came_at <= post.created_at - interval '1 minute')))))) and (exists (select 1 from post above where above.id = post.under_post
      and exists (
  select 1 from post_circle at join circle_member reader on reader.circle_id = at.circle_id
   where at.post_id = above.id and at.circle_id = post.reply_in and reader.person_id = $1 and reader.removed_at is null
     and (at.shared_at <= now() and not (exists (
  select 1 from post made where made.id = at.post_id and (is_unanswered(made.child_id::uuid, at.circle_id::uuid) or (is_new_to(made.child_id::uuid, at.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, at.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = at.post_id and kept.circle_id = at.circle_id and kept.person_id = $1)) and not exists (
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = at.post_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0)) and exists (select 1 from safety_check looked where looked.post_id = above.id and looked.status = 'fine')
     and (above.author_id = $1 or (exists (select 1 from safety_check looked where looked.post_id = above.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.post_id = above.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = above.author_id)))))) or exists (select 1 from memory above where above.id = post.under_memory
      and exists (
  select 1 from memory_circle at join circle_member reader on reader.circle_id = at.circle_id
   where at.memory_id = above.id and at.circle_id = post.reply_in and reader.person_id = $1 and reader.removed_at is null
     and (at.shared_at <= now() and not exists (
  select 1 from memory brought join taken_down down on down.author_id = brought.owner_id left join safety_check said on said.memory_id = brought.id
   where brought.id = at.memory_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'memory', brought.id::uuid)) offset 0)) and exists (select 1 from safety_check looked where looked.memory_id = above.id and looked.status = 'fine')
     and (above.owner_id = $1 or (exists (select 1 from safety_check looked where looked.memory_id = above.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.memory_id = above.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = above.owner_id)))))) or exists (select 1 from letter above where above.id = post.under_letter
      and exists (select 1 from letter_there_2(above.id, post.reply_in, $1, $3, now()))))
  and (post.author_id = $1 or (exists (select 1 from safety_check looked where looked.post_id = post.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.post_id = post.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = post.author_id)))))) and ($5::timestamptz is null or post.reply_opens_at <= $5)
     and ($4::date is null or post.reply_opens_at < ($4::date + 1)::timestamp at time zone coalesce((select time_zone from person where id = $1), 'UTC'))
   group by 1) replied) beside) known
   where kind is not null),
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
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = at.post_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0)))
  union all
  select memory.id, circle_id from memory_circle at join memory on memory.id = at.memory_id
   where memory.id in (select id from page) and (memory.owner_id = $1 or (at.shared_at <= now() and not exists (
  select 1 from memory brought join taken_down down on down.author_id = brought.owner_id left join safety_check said on said.memory_id = brought.id
   where brought.id = at.memory_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'memory', brought.id::uuid)) offset 0))))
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
            (case page.kind
  when 'post' then exists (select 1 from post where post.id = page.id and (post.author_id <> $1
  and exists (
  select 1 from post_circle at join circle_member mine on mine.circle_id = at.circle_id
   where at.post_id = post.id and mine.person_id = $1 and mine.removed_at is null
     and (at.shared_at <= now() and not (exists (
  select 1 from post made where made.id = at.post_id and (is_unanswered(made.child_id::uuid, at.circle_id::uuid) or (is_new_to(made.child_id::uuid, at.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, at.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = at.post_id and kept.circle_id = at.circle_id and kept.person_id = $1)) and not exists (
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = at.post_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0)) and at.shared_at > mine.came_at)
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
  select 1 from memory brought join taken_down down on down.author_id = brought.owner_id left join safety_check said on said.memory_id = brought.id
   where brought.id = at.memory_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'memory', brought.id::uuid)) offset 0)) and at.shared_at > mine.came_at)
  and not exists (select 1 from seen where seen.person_id = $1 and seen.memory_id = memory.id)))
  else false end or exists (
  select 1 from (select * from post where under_post = page.id union all select * from post where under_memory = page.id union all select * from post where under_letter = page.id) post
   where (post.author_id <> $1 and (post.reply_in = any(array(select circle_id from circle_member where person_id = $1 and removed_at is null))
  and ($2::uuid is null or post.reply_in = $2::uuid) and (post.reply_opens_at <= now() and not (
  select exists (
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = replied.post_id and down.circle_id = replied.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0) from (select post.id as post_id, post.reply_in as circle_id) replied)) and (post.reply_in is not null
  and (post.author_id = $1 or ((post.reply_opens_at <= now() and not (
  select exists (
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = replied.post_id and down.circle_id = replied.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0) from (select post.id as post_id, post.reply_in as circle_id) replied)) and not (cardinality(post.was_for) > 0 and (
  exists (
  select 1 from child about where mark_of(about.id) = any(post.was_for) and not (exists (
  select 1 from guardian mine where mine.child_id = about.id and mine.person_id = $1 and mine.agreed_at is not null) or exists (
  select 1 from child_circle home join circle_member mine on mine.circle_id = home.circle_id
   where home.child_id = about.id and mine.person_id = $1 and mine.removed_at is null
     and (
  exists (select 1 from guardian allowed where allowed.child_id = about.id and allowed.agreed_at is not null)
  and not exists (
    select 1 from guardian missing
     where missing.child_id = about.id and missing.agreed_at is not null and not exists (
       select 1 from child_circle yes
        where yes.child_id = missing.child_id and yes.person_id = missing.person_id and yes.circle_id = home.circle_id
          and yes.has_answered))) and not (is_unanswered(about.id::uuid, home.circle_id::uuid) or (is_new_to(about.id::uuid, home.circle_id::uuid, $1::uuid) or is_unconfirmed(about.id::uuid, home.circle_id::uuid, $1::uuid)))))) or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = post.id and kept.circle_id = post.reply_in and kept.person_id = $1)
  or (exists (
  select 1 from unnest(post.was_for) went (mark) where not exists (select 1 from child where mark_of(child.id) = went.mark)) and not exists (
    select 1 from circle_member came where came.circle_id = post.reply_in and came.person_id = $1
       and came.came_at <= post.created_at - interval '1 minute')))))) and (exists (select 1 from post above where above.id = post.under_post
      and exists (
  select 1 from post_circle at join circle_member reader on reader.circle_id = at.circle_id
   where at.post_id = above.id and at.circle_id = post.reply_in and reader.person_id = $1 and reader.removed_at is null
     and (at.shared_at <= now() and not (exists (
  select 1 from post made where made.id = at.post_id and (is_unanswered(made.child_id::uuid, at.circle_id::uuid) or (is_new_to(made.child_id::uuid, at.circle_id::uuid, $1::uuid) or is_unconfirmed(made.child_id::uuid, at.circle_id::uuid, $1::uuid))))
  or exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.post_id = at.post_id and kept.circle_id = at.circle_id and kept.person_id = $1)) and not exists (
  select 1 from post brought join taken_down down on down.author_id = brought.author_id left join safety_check said on said.post_id = brought.id
   where brought.id = at.post_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'post', brought.id::uuid)) offset 0)) and exists (select 1 from safety_check looked where looked.post_id = above.id and looked.status = 'fine')
     and (above.author_id = $1 or (exists (select 1 from safety_check looked where looked.post_id = above.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.post_id = above.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = above.author_id)))))) or exists (select 1 from memory above where above.id = post.under_memory
      and exists (
  select 1 from memory_circle at join circle_member reader on reader.circle_id = at.circle_id
   where at.memory_id = above.id and at.circle_id = post.reply_in and reader.person_id = $1 and reader.removed_at is null
     and (at.shared_at <= now() and not exists (
  select 1 from memory brought join taken_down down on down.author_id = brought.owner_id left join safety_check said on said.memory_id = brought.id
   where brought.id = at.memory_id and down.circle_id = at.circle_id and down.lifted_at is null
     and ((cardinality(down.paths) > 0 or down.thing_id = brought.id or down.content = said.content) is true and is_same_as(down, 'memory', brought.id::uuid)) offset 0)) and exists (select 1 from safety_check looked where looked.memory_id = above.id and looked.status = 'fine')
     and (above.owner_id = $1 or (exists (select 1 from safety_check looked where looked.memory_id = above.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.memory_id = above.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = above.owner_id)))))) or exists (select 1 from letter above where above.id = post.under_letter
      and exists (select 1 from letter_there_2(above.id, post.reply_in, $1, $3, now()))))
  and (post.author_id = $1 or (exists (select 1 from safety_check looked where looked.post_id = post.id and looked.status = 'fine') and not (
  exists (select 1 from report join safety_check reported on reported.id = report.check_id
           where reported.post_id = post.id and report.by_id = $1)
  or exists (select 1 from block where block.by_id = $1 and block.person_id = post.author_id))))))
  and exists (select 1 from circle_member mine where mine.circle_id = post.reply_in and mine.person_id = $1
                 and mine.removed_at is null and post.reply_opens_at > mine.came_at)
  and not exists (select 1 from seen where seen.person_id = $1 and seen.post_id = post.id)))) as "isNew",
            json_build_array(page.first, to_char(arrived_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), page.id) as place
       from page join person sender on sender.id = page.from_id
      order by page.first desc, page.arrived_at desc, page.id desc) kept;
end $kept$;
