import type { World } from './world'

/** Said with what `brings` brings, it is an answer without a word or a recording. */
export const ONLY_ITS_FILES = '(nothing)'

/** Nobody can send these yet, so the next thing that is said brings them along here. As a phone will do it, in one go. */
export async function brings(world: Pick<World, 'db'>, ...mediaIds: string[]): Promise<void> {
  await world.db.exec(`
    create table if not exists test_brings (media_id uuid, place integer);
    create or replace function test_has() returns trigger language plpgsql as $$ begin
      new.has_files := exists (select 1 from test_brings);
      if new.has_files and new.text = '${ONLY_ITS_FILES}' then new.text := null; end if;
      return new;
    end $$;
    create or replace function test_brought() returns trigger language plpgsql as $$ begin
      with brought as (delete from test_brings returning media_id, place)
      insert into turn_media (turn_id, media_id, place) select new.id, media_id, place from brought;
      return new;
    end $$;
    create or replace trigger test_has before insert on turn for each row execute function test_has();
    create or replace trigger test_brought after insert on turn for each row execute function test_brought();`)
  for (const [place, id] of mediaIds.entries()) {
    await world.db.query('insert into test_brings values ($1, $2)', [id, place])
  }
}
