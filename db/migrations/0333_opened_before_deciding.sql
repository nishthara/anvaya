-- Its author asked for it back in words that say that whoever took it out may then see it again. What was asked for before
-- this stays closed.
alter table taken_down add column may_be_opened boolean not null default false;
-- By now it says something else than when it was taken out. Only kept for what may be opened.
alter table taken_down add column says_else boolean not null default false;
create index on taken_down (thing_id) where may_be_opened;
