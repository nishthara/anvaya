import { describe, expect, it } from 'vitest'
import { takeDown } from '../support/taken-down'
import { realDatabase } from './support/database'
import { allFoundFine } from './support/found-fine'
import { everyPair, meetings } from './support/meetings'
import { TOLD } from './support/writes'
import type { Family, Write } from './support/writes'

const database = realDatabase()
const { meetOne, meetWith, meetClosing } = meetings(database)

const PAIRS = everyPair('takeDown').filter(([, other]) => !TOLD.includes(other))
it.each(PAIRS)('%s and %s never wait for each other', async (one, other) => {
  expect(await meetOne(one, other)).toEqual([])
})

const takesDown: Write = ({ ravi, circle, meerasPostId }) =>
  takeDown(ravi.call, circle, { kind: 'post', id: meerasPostId })
it('nor does an account that closes', async () => {
  expect(await meetClosing(takesDown)).toEqual([])
})

/** The same file is in two posts of Meera's, and both are in two circles. Each of the two begins with another circle and post. */
describe('two people who take the same picture down in two circles', () => {
  const second = { circle: '', post: '' }

  async function isInBoth({ arjun, ravi, meera, childId, circle, meerasPostId }: Family, first: string) {
    second.circle = `${first}${crypto.randomUUID().slice(2)}`
    second.post = crypto.randomUUID()
    const run = (text: string, values: string[]) => database().pool.query(text, values)
    await run("insert into circle (id, name) values ($1, 'Another')", [second.circle])
    await run(
      `insert into circle_member (circle_id, person_id, role)
       select $1, unnest(string_to_array($2, ',')::uuid[]), 'core'`,
      [second.circle, [arjun.id, ravi.id, meera.id].join(',')],
    )
    await run('insert into child_circle (child_id, circle_id, person_id) values ($1, $2, $3)', [
      childId,
      second.circle,
      ravi.id,
    ])
    await run("insert into post (id, author_id, text) values ($1, $2, 'The rain again')", [second.post, meera.id])
    await run('insert into post_circle (post_id, circle_id) values ($1, $2), ($1, $3), ($4, $2)', [
      second.post,
      second.circle,
      circle.id,
      meerasPostId,
    ])
    for (const post of [meerasPostId, second.post]) {
      await run(
        `with file as (
           insert into media (id, owner_id, kind, content_type, bytes, upload_path, path, status, print)
           values (gen_random_uuid(), $1, 'picture', 'image/jpeg', 10, gen_random_uuid()::text, gen_random_uuid()::text, 'ready', 'same')
           returning id)
         insert into post_media (post_id, place, media_id) select $2, 0, id from file`,
        [meera.id, post],
      )
    }
    await allFoundFine(database().pool)
  }
  let answered: { ok: boolean; post: string }[] = []
  const there: Write = async ({ arjun }) => {
    const out = await arjun.call('takeOutPost', { circleId: second.circle, postId: second.post })
    answered.push({ ok: out.ok, post: second.post })
    return out
  }

  it.each(['00', 'ff'])('the second begins with %s', async (first) => {
    answered = []
    expect(await meetWith(there, 'takeDown', (family) => isInBoth(family, first))).toEqual([])
    expect(answered.length).toBeGreaterThan(1)
    expect(answered.filter(({ ok }) => !ok)).toEqual([])
    const posts = [answered.map(({ post }) => post)]
    const { rows } = await database().pool.query('select 1 from post_circle where post_id = any($1::uuid[])', posts)
    expect(rows).toEqual([])
  })
})
