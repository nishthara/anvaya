-- Somebody who runs a circle closed it. Its people are out of it from that very moment, so they can be told from those who
-- left before, and come back with it. After some days it is deleted for good. An admin's `shut_at` is something else.
alter table circle add column closed_at timestamptz;
create index on circle (closed_at) where closed_at is not null;
