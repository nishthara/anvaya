-- For api/src/access/taken-down.ts: what a big file is known by. Null for any other file.
create function as_big_as(media) returns text language sql immutable as $$
  select case when $1.bytes > 12000000 then 'as big as ' || $1.kind || '/' || $1.bytes end;
$$;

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
     where (media.path = any($1.paths) or media.print = any($1.prints) or as_big_as(media) = any($1.prints))
       and media.id in (
         select media_id from post_media where $2 = 'post' and post_id = $3
         union all select media_id from memory_thing where $2 = 'memory' and memory_id = $3
         union all select media_id from letter_media where $2 = 'letter' and letter_id = $3));
end $$;

update taken_down down set prints = down.prints || its.sizes
  from (select one.id, array_agg(distinct as_big_as(media)) as sizes
          from taken_down one join media on media.path = any(one.paths) and as_big_as(media) is not null
         group by one.id) its
 where its.id = down.id;
