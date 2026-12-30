-- What others see of a name, a title or somebody's own words, while a newer one is looked at or held. Null once nobody
-- sees any of them. The same fingerprints as `content`, which says what the newest is. For a person there are several in
-- one, with a space between them: of the name, of the picture if there is one, and last of all of it. Those from before
-- have only the last.
alter table safety_check add column shown_content text;
update safety_check set shown_content = content
 where status = 'fine' and num_nonnulls(person_id, circle_id, thread_id, tag_id) = 1;
-- Others still read one while a newer one waits. Only our code can tell its fingerprint, and writes it here before anybody
-- says something of it. Empty until then. One that was closed reads '?', or is gone.
update safety_check set shown_content = ''
 where status <> 'fine' and (exists (select 1 from person where id = person_id and name <> '?')
    or exists (select 1 from circle where id = circle_id and name <> '?')
    or exists (select 1 from thread where id = thread_id and title is not null)
    or exists (select 1 from tag where id = tag_id and words is not null));

create function name_is_shown() returns trigger language plpgsql as $$ begin
  new.shown_content := new.content;
  return new;
end $$;
create trigger name_is_shown before insert or update of status, content on safety_check
  for each row when (new.status = 'fine' and num_nonnulls(new.person_id, new.circle_id, new.thread_id, new.tag_id) = 1)
  execute function name_is_shown();

-- Whoever takes them away, and whatever newer ones wait.
create function name_is_gone() returns trigger language plpgsql as $$ begin
  update safety_check set shown_content = null
   where thing_id = new.id and shown_content is not null;
  return null;
end $$;
create trigger title_is_gone after update of title on thread
  for each row when (old.title is not null and new.title is null) execute function name_is_gone();
create trigger words_are_gone after update of words on tag
  for each row when (old.words is not null and new.words is null) execute function name_is_gone();

-- A case is about a name or a picture. This is all that stood there when an admin was asked, and when they last answered.
-- Null for a case from before, which is about all of it. `part` tells the admin which of the two it is.
alter table admin_case add column whole text, add column answered_for text,
  add column part text check (part in ('name', 'picture')),
  -- Of a picture: the name beside it, unless others read that all the same, and each that an admin has closed with it.
  add column name_beside text, add column no_to_names text[] not null default '{}',
  -- The fingerprints of the name, the picture and all of it that stood there with it. A yes to one also
  -- answers what only one person said of the other.
  add column stood_there text[] not null default '{}',
  -- It was closed when an admin said yes to what stood beside it. It stays so until this has an answer too.
  add column stays_closed boolean not null default false,
  -- One person said that a picture is about a child. The admins are asked, and until a second one speaks others see it.
  add column closes_nothing boolean not null default false;
create or replace function child_case_waits() returns trigger language plpgsql as $$ begin
  if (tg_op = 'INSERT' or old.status <> 'fine') and exists (
    select 1 from admin_case where thing_id = new.thing_id
       and (is_ordered or (why = 'child' and decision = 'waiting' and stands is distinct from 'open' and not closes_nothing)
            or (said_no_at is not null and kind not in ('person', 'circle', 'thread', 'tag'))))
  then raise exception 'Only an admin can open this';
  end if;
  return null;
end $$;
-- Somebody can say one thing of a name and another of the picture beside it. Who said it of a picture has a column of its
-- own, so that the release before this one can still write down reports.
alter table report add column picture_by uuid references person on delete set null,
  -- Of a picture that is said to be about a child: an admin has answered that. Whoever said it may have gone since.
  add column heard boolean not null default false,
  -- An admin has said yes since, to that, or to what stood beside it if only one person had said something of that. It
  -- closes nothing any more.
  add column before_yes boolean not null default false,
  add constraint report_of_picture_once unique (check_id, picture_by),
  add constraint report_by_one check (num_nonnulls(by_id, picture_by) < 2);
create index on report (picture_by);

-- What is said of a picture goes with it, whoever deletes it. What is left is the name.
create function picture_is_gone() returns trigger language plpgsql as $$ begin
  if new.picture_id is null and old.picture_id is not null then
    update safety_check set shown_content = split_part(shown_content, ' ', 1)
     where thing_id = new.id and shown_content like '% % %';
  end if;
  if coalesce(new.wanted_picture_id, new.picture_id) is null then
    update safety_check set content = split_part(content, ' ', 1)
     where thing_id = new.id and content like '% % %';
  end if;
  -- Whoever answers has to look again first.
  update admin_case set whole = '', version = version + 1
   where thing_id = new.id and decision = 'waiting' and whole <> '' and whole <> content;
  return null;
end $$;
create trigger picture_is_gone after update of picture_id, wanted_picture_id on person
  for each row when ((old.picture_id is not null and new.picture_id is null)
    or (coalesce(old.wanted_picture_id, old.picture_id) is not null and coalesce(new.wanted_picture_id, new.picture_id) is null))
  execute function picture_is_gone();
