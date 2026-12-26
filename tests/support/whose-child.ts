/**
 * Every child counts as one from before we asked whose it is (SPEC 30.23), so that tests about other things needn't ask.
 * The journeys and the tests about it go without this, as the live app does.
 */
export const KNOWS_WHOSE_CHILD = `
  create or replace function known_from_before() returns trigger language plpgsql as $$ begin
    insert into child_known (child_id, circle_id, how) values (new.child_id, new.circle_id, 'before') on conflict do nothing;
    return null;
  end $$;
  create or replace trigger known_from_before after insert on child_circle
    for each row execute function known_from_before()`

/** From now on a child stays hidden until somebody in the circle has said whose it is, as in the live app. */
export const ASKS_WHOSE_CHILD = 'drop trigger if exists known_from_before on child_circle'
