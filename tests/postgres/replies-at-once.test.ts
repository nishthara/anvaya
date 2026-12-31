import type { Circle } from '@anvaya/shared'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createChild, removeChild } from '../support/children'
import { leaveCircle, newPerson, PASSWORD, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { closeAccount, closeCircle } from '../support/closing'
import { createMemory } from '../support/memories'
import { must } from '../support/people'
import { readsUnder, sendReply, under } from '../support/replies'
import { deletePost, unsharePost, writes } from '../support/timelines'
import type { Result } from '../../web/src/api/client'
import { realDatabase } from './support/database'
import { inLine } from './support/in-line'
import { createOutside } from './support/servers'
import type { Outside } from './support/servers'

/** SPEC 31.3, 31.9 to 31.11: whatever happens to a thing while somebody replies to it, whoever comes second counts. */
const database = realDatabase()
let outside: Outside
let arjun: Someone
let meera: Someone
let circle: Circle
let post: string

beforeEach(async () => {
  await database().pool.query('truncate person, circle cascade')
  outside = createOutside(database())
  const server = outside.startServer()
  arjun = await newPerson(server, 'Arjun')
  meera = await newPerson(server, 'Meera')
  circle = must(await startAlone(arjun.call, 'Raman family'))
  const joins = `insert into circle_member (circle_id, person_id, role) values ($1, $2, 'member')`
  await database().pool.query(joins, [circle.id, meera.id])
  post = await writes(arjun.call, 'The beach', [circle])
  await outside.settle()
})
afterEach(async () => {
  await outside.settle()
  expect(outside.problems).toEqual([])
})
const replies = (more: object = {}) => sendReply(meera.call, circle, under('post', post), { text: 'Lovely', ...more })
const left = async () => (await database().pool.query('select 1 from post where reply_in is not null')).rowCount

interface End {
  ends: () => Promise<Result<unknown>>
  /** What both of them have to wait for. */
  hold: 'post' | 'circle'
  /** How many are kept, when the reply was first. */
  kept: number
}
const proof = { password: PASSWORD }
const ENDS: Record<string, End> = {
  'the post is deleted': { ends: () => deletePost(arjun.call, post), hold: 'post', kept: 0 },
  'the post is taken back': { ends: () => unsharePost(arjun.call, post, circle), hold: 'circle', kept: 1 },
  'the post is taken out': {
    ends: () => arjun.call('takeOutPost', { circleId: circle.id, postId: post }),
    hold: 'circle',
    kept: 1,
  },
  'its writer leaves': { ends: () => leaveCircle(meera.call, circle), hold: 'circle', kept: 1 },
  'the circle closes': { ends: () => closeCircle(arjun.call, circle, 'Raman family', proof), hold: 'circle', kept: 1 },
  'its writer closes the account': { ends: () => closeAccount(meera.call, proof), hold: 'circle', kept: 0 },
}

describe.each(Object.entries(ENDS))('%s', (_what, { ends, hold, kept }) => {
  it.each([true, false])('after the reply: %s', async (isAfter) => {
    const said: Result<unknown>[] = []
    const both = [async () => said.push(await replies()), async () => must(await ends())]
    await inLine(
      database(),
      { table: hold, id: hold === 'post' ? post : circle.id },
      ...(isAfter ? both : both.toReversed()),
    )
    await outside.settle()
    expect(await left()).toBe(isAfter ? kept : 0)
    // Once what it stands under has gone, whoever sent it finds it no more either, though it was in time.
    if (!isAfter) expect(said[0]).toMatchObject({ ok: false, error: 'not_found' })
  })
})

it('sent twice at the same moment, it is one reply', async () => {
  const sendId = crypto.randomUUID()
  const [one, other] = await Promise.all([replies({ sendId }), replies({ sendId })])
  expect(must(one).id).toBe(must(other).id)
  expect(await left()).toBe(1)
})

it.each([true, false])('the profile of a child goes, after a reply about the child: %s', async (isAfter) => {
  const [suresh, kavya] = [
    await newPerson(outside.startServer(), 'Suresh'),
    await newPerson(outside.startServer(), 'Kavya'),
  ]
  const other = must(await startAlone(arjun.call, 'Cousins'))
  const joins = `insert into circle_member (circle_id, person_id, role) values ($1, $2, 'member')`
  for (const { id } of [suresh, kavya, meera]) await database().pool.query(joins, [other.id, id])
  await database().pool.query(`update circle_member set came_at = came_at - interval '1 hour'`)
  const child = must(await createChild(arjun.call, circle))
  await database().pool.query(
    `insert into child_known (child_id, circle_id, how) values ($1, $2, 'member') on conflict do nothing`,
    [child.id, circle.id],
  )
  const hers = await writes(arjun.call, 'Her first steps', [circle], { forChildId: child.id })
  const things = [{ kind: 'post', id: hers }]
  const spring = under(
    'memory',
    must(await createMemory(arjun.call, { title: 'Spring', circleIds: [other.id], things })).id,
  )
  await outside.settle()
  const both = [
    async () => must(await sendReply(meera.call, other, spring, { text: 'How she walks' })),
    async () => must(await removeChild(arjun.call, child.id)),
  ]
  await inLine(database(), { table: 'child', id: child.id }, ...(isAfter ? both : both.toReversed()))
  await outside.settle()
  const read = [await readsUnder(suresh, other, spring), await readsUnder(kavya, other, spring)]
  expect([...read, await readsUnder(arjun, other, spring)]).toEqual([[], [], ['How she walks']])
})
