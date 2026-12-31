import { readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'
import { migrate } from '../support/migrate'

/** SPEC 30.16, for what was taken out before 0334. */
it('a long film that was taken out before is known too', { timeout: 60_000 }, async () => {
  const db = await migrate(undefined, (files) => files.filter((name) => name < '0334'))
  const [person, circle] = [crypto.randomUUID(), crypto.randomUUID()]
  await db.exec(`
    insert into person (id, name, language) values ('${person}', 'Raman', 'en-IN');
    insert into circle (id, name) values ('${circle}', 'Raman family');
    insert into media (id, owner_id, kind, path, upload_path, content_type, bytes, status) values
      (gen_random_uuid(), '${person}', 'video', 'a/long', 'up/long', 'video/webm', 12000001, 'ready'),
      (gen_random_uuid(), '${person}', 'video', 'a/short', 'up/short', 'video/webm', 12000000, 'ready');
    insert into taken_down (circle_id, author_id, by_id, guardian_ids, is_for_child, kind, thing_id, content, paths, prints)
      select '${circle}', '${person}', '${person}', '{}', false, 'post', gen_random_uuid(), '', paths, '{p}'
        from (values (array['a/long', 'a/short']), (array['a/short']), ('{}'::text[])) down (paths);`)
  await db.exec(await readFile(new URL('../../db/migrations/0334_as_big_as.sql', import.meta.url), 'utf8'))
  const { rows } = await db.query('select prints from taken_down order by cardinality(paths) desc')
  expect(rows).toEqual([{ prints: ['p', 'as big as video/12000001'] }, { prints: ['p'] }, { prints: ['p'] }])
  await db.close()
})
