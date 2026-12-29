-- Four rules about who sees what stand dozens of times in one list. Written out there, Postgres needs up to 70 MB for
-- planning it, for every connection at once. As functions they are planned once, and are small.

-- For api/src/access/children-here.ts, which says what each is for. The values are the child, the circle and, where there
-- is a third, the viewer.
create function is_unanswered(uuid, uuid) returns boolean language plpgsql stable as $$
begin
  return exists (
    select 1 from child_circle unsaid
     where unsaid.child_id = $1 and unsaid.circle_id = $2 and not unsaid.has_answered);
end $$;

-- Whoever has no account, and whoever isn't there, is told no.
create function is_unconfirmed(uuid, uuid, uuid) returns boolean language plpgsql stable as $$
begin
  if $1 is null then return false; end if;
  return coalesce((
    select reader.login_id is not null and parent.agreed_at is null and (said.child_id is null or doubt.hides is true)
      from person reader
      left join guardian parent on parent.child_id = $1 and parent.person_id = reader.id
      left join child_known said on said.child_id = $1 and said.circle_id = $2
      left join child_doubt doubt on doubt.child_id = $1 and doubt.circle_id = $2
     where reader.id = $3), false);
end $$;

create function is_new_to(uuid, uuid, uuid) returns boolean language plpgsql stable as $$
begin
  if $1 is null then return false; end if;
  return exists (
    select 1 from circle_member newcomer join guardian shows on shows.child_id = $1 and shows.agreed_at is not null
     where newcomer.circle_id = $2 and newcomer.person_id = $3
       and not exists (
         select 1 from guardian mine where mine.child_id = $1 and mine.person_id = $3 and mine.agreed_at is not null)
       and not exists (
         select 1 from child_shown shown
          where shown.child_id = shows.child_id and shown.circle_id = newcomer.circle_id
            and shown.parent_id = shows.person_id and shown.person_id = newcomer.person_id
            and shown.coming_id = newcomer.coming_id and shown.is_yes)
       and not exists (
         select 1 from child_circle unsaid
          where unsaid.child_id = shows.child_id and unsaid.person_id = shows.person_id
            and unsaid.circle_id = newcomer.circle_id and not unsaid.has_answered));
end $$;

-- For api/src/access/taken-down.ts: what was taken down, and the kind and the number of what may be the same.
create function is_same_as(taken_down, text, uuid) returns boolean language plpgsql stable as $$
begin
  if cardinality($1.paths) = 0 then
    if $1.kind = $2 and $1.thing_id = $3 then return true; end if;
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
