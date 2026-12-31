import { expect, it } from 'vitest'
import { newPerson } from '../support/circles'
import { must } from '../support/people'
import { takeDown } from '../support/taken-down'
import { realDatabase } from './support/database'
import { allFoundFine } from './support/found-fine'
import { createOutside } from './support/servers'
import { aFamily } from './support/writes'

const MANY = 1000
/** Far below the 20 s after which Postgres stops a question of the app. */
const SOON_MS = 5000

const database = realDatabase()

it('a picture is taken down soon, also where the same person shared a thousand posts and stories with pictures as big', async () => {
  const { pool, port } = database()
  const outside = createOutside({ port })
  const server = outside.startServer()
  const people = {
    arjun: await newPerson(server, 'Arjun'),
    ravi: await newPerson(server, 'Ravi'),
    meera: await newPerson(server, 'Meera'),
    diya: await newPerson(server, 'Diya'),
  }
  await outside.settle()
  const { circle, meerasPostId } = await aFamily(pool, people)
  await pool.query(`insert into post (author_id, text) select $1, 'Many ' || n from generate_series(1, $2::int) n`, [
    people.meera.id,
    MANY,
  ])
  await pool.query(`insert into post_circle (post_id, circle_id) select id, $1 from post where text like 'Many %'`, [
    circle.id,
  ])
  await pool.query(
    `with asked as (
       insert into thread (circle_id, asked_by, teller_id) select $1, $2, $3 from generate_series(1, $4::int) returning id)
     insert into turn (thread_id, author_id, kind, text, has_files, speaker_confirmed_by, speaker_confirmed_at)
     select asked.id, case kind when 'question' then $2::uuid else $3::uuid end, kind, 'Many', kind = 'story',
            case kind when 'story' then $2::uuid end, case kind when 'story' then now() end
       from asked, unnest(array['question', 'story']) kind`,
    [circle.id, people.arjun.id, people.meera.id, MANY],
  )
  // Each has a picture of its own under its own id, and none was looked at for its fingerprint yet.
  const pictures = `select id from post where text like 'Many %' or id = $1 union all select id from turn where has_files`
  await pool.query(
    `insert into media (id, owner_id, kind, content_type, bytes, upload_path, path, status)
     select id, $2, 'picture', 'image/jpeg', 10, 'u' || id, 'p' || id, 'ready' from (${pictures}) those`,
    [meerasPostId, people.meera.id],
  )
  await pool.query(
    `insert into post_media (post_id, place, media_id) select id, 0, id from post where id in (select id from media)`,
  )
  await pool.query(`insert into turn_media (turn_id, place, media_id) select id, 0, id from turn where has_files`)
  await allFoundFine(pool)

  const began = performance.now()
  must(await takeDown(people.ravi.call, circle, { kind: 'post', id: meerasPostId }))
  expect(performance.now() - began).toBeLessThan(SOON_MS)
  await outside.settle()
})
