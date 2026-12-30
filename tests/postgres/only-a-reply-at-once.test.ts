import type { Circle, ThreadId, Turn } from '@anvaya/shared'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { Call } from '../../web/src/api/client'
import { newPerson, send } from '../support/circles'
import type { Someone } from '../support/circles'
import { ask, FAMILY, must, QUESTION } from '../support/people'
import { realDatabase } from './support/database'
import { createOutside } from './support/servers'
import type { Outside } from './support/servers'
import { endsAlone, stoppable } from './support/stopping'

const WORDS = 'Only you should hear this.'
const database = realDatabase()
let outside: Outside
let port: ReturnType<typeof stoppable>
let arjun: Call
let meera: Someone
let circle: Circle

beforeEach(async () => {
  await database().pool.query('truncate person, circle cascade')
  port = stoppable(database().port)
  outside = createOutside({ port })
  const server = outside.startServer()
  arjun = (await newPerson(server, 'Arjun')).call
  meera = await newPerson(server, 'Meera')
  circle = must(await arjun('startCircle', FAMILY))
  const add = `insert into circle_member (circle_id, person_id, role) values ($1, $2, 'member')`
  await database().pool.query(add, [circle.id, meera.id])
})
afterEach(async () => {
  await outside.settle()
  expect(outside.problems).toEqual([])
})

const replies = (threadId: ThreadId, text: string, more: object = {}) =>
  send<Turn>(meera.call, 'reply', { threadId, said: { kind: 'text', text }, ...more })

async function tellsAStory() {
  const asked = { circleId: circle.id, tellerId: meera.id, question: QUESTION, withoutJoining: false }
  const threadId = must(await ask(arjun, asked)).thread.id
  const { id: storyId } = must(await replies(threadId, 'We hid under the mango tree.'))
  await outside.settle()
  return { threadId, storyId }
}
const kindsOf = async (threadId: ThreadId) => {
  const { rows } = await database().pool.query<{ kind: string }>(
    'select kind from turn where thread_id = $1 and text = $2',
    [threadId, WORDS],
  )
  return rows.map(({ kind }) => kind)
}

/** SPEC 10.3. Each is held still at every place where the other could come in between. */
it.each(['the word', 'the deleting'] as const)(
  'a word to one person is never taken as a story, when %s is on its way first',
  async (first) => {
    for (let after = 1, isDone = false; !isDone; after += 1) {
      const { threadId, storyId } = await tellsAStory()
      const says = () => replies(threadId, WORDS, { onlyAsReply: true })
      const deletes = () => meera.call('deleteTurn', { turnId: storyId })
      const [one, other] = first === 'the word' ? [says, deletes] : [deletes, says]
      const { at, goOn, ends } = await port.stop<unknown>(one, { after, onlyHolding: false })
      const second = other()
      await endsAlone(database(), second)
      goOn()
      const [done, also] = await Promise.all([ends, second])
      const [said, deleted] = (first === 'the word' ? [done, also] : [also, done]) as [
        Awaited<ReturnType<typeof says>>,
        Awaited<ReturnType<typeof deletes>>,
      ]
      must(deleted)
      if (!said.ok) expect(said.error).toBe('no_story_yet')
      expect(await kindsOf(threadId)).toEqual(said.ok ? ['reply'] : [])
      isDone = at === null
    }
  },
  120_000,
)

it.each([{ onlyAsStory: true }, {}])('one question always gets one story: %j', async (how) => {
  const { threadId, storyId } = await tellsAStory()
  const { pool, heldUp } = database()
  await pool.query(`update turn set kind = 'reply' where id = $1`, [storyId])
  const first = await pool.connect()
  await first.query('begin')
  await first.query('select 1 from thread where id = $1 for update', [threadId])
  await first.query(`update turn set kind = 'story' where id = $1`, [storyId])
  const second = replies(threadId, WORDS, how)
  await heldUp(1)
  await first.query('commit')
  first.release()
  const said = await second
  if (how.onlyAsStory) expect(said).toEqual({ ok: false, error: 'already_sent' })
  else expect(must(said).kind).toBe('reply')
  const { rows } = await pool.query(`select id from turn where thread_id = $1 and kind = 'story'`, [threadId])
  expect(rows).toEqual([{ id: storyId }])
})
