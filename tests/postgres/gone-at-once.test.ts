import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { newPerson, removeMember, setRole } from '../support/circles'
import { must } from '../support/people'
import { TALES } from '../support/readings'
import { sendReply, under } from '../support/replies'
import { realDatabase } from './support/database'
import { createOutside } from './support/servers'
import type { Outside, Server } from './support/servers'
import { endsAlone, stoppable } from './support/stopping'
import { aFamily, CORE_WRITES, WRITES } from './support/writes'
import type { Family, People, Write } from './support/writes'

const database = realDatabase()
/** Of a request's own questions. The longest has 65 on 27 December 2026, as often as it was counted. */
const MOST_STEPS = 80
let outside: Outside
let server: Server
let port: ReturnType<typeof stoppable>
let people: People

beforeAll(async () => {
  port = stoppable(database().port)
  outside = createOutside({ port })
  // Everybody here is in one circle after another, for each place to stop at.
  server = outside.startServer({ tales: TALES, circlesPerPersonMax: 10_000 })
  people = {
    arjun: await newPerson(server, 'Arjun'),
    ravi: await newPerson(server, 'Ravi'),
    meera: await newPerson(server, 'Meera'),
    diya: await newPerson(server, 'Diya'),
  }
  // Their names are still being looked at, and the tables are emptied next.
  await outside.settle()
})
beforeEach(() => database().pool.query('truncate circle, post, memory, letter cascade'))
afterEach(async () => {
  await outside.settle()
  expect(outside.problems.splice(0).map(String)).toEqual([])
})

const inShort = (sql: string | null) => (sql ?? '').replaceAll(/\s+/g, ' ').trim().slice(0, 90)

/** All that a circle holds. Not what a worker makes of it later. */
const TABLES = `circle circle_member call_name member_confirmation invitation thread link turn kept_word word_keeper
  show_choice post post_circle memory memory_circle memory_thing letter letter_delivery voice_circle reading child seen`.split(
  /\s+/,
)
/** What he shared before he was out may still be found fine. Then its place moves, screens hear of it, and a name is read. */
const AS_SHARED = `(to_jsonb(t) - array['created_at', 'shared_at', 'sent_at', 'lands_at', 'told_at', 'reply_opens_at', 'reply_told_at',
  'wanted_name']
  || jsonb_build_object('name', coalesce(to_jsonb(t) ->> 'wanted_name', to_jsonb(t) ->> 'name')))::text`
async function everythingThere(postsWhere = 'true'): Promise<Record<string, string>> {
  const all = TABLES.map(
    (table) =>
      `select '${table}' as name, coalesce(string_agg(${AS_SHARED}, ' ' order by ${AS_SHARED}), '') as rows from ${table} t
        where ${table === 'post' ? postsWhere : 'true'}`,
  )
  const { rows } = await database().pool.query<{ name: string; rows: string }>(all.join(' union all '))
  return Object.fromEntries(rows.map(({ name, rows }) => [name, rows]))
}

/**
 * SPEC 8.5. Stops a request after each of its questions to the database, and lets Arjun take Ravi out meanwhile. Either
 * Arjun has to wait for it, or he is told that Ravi is out, and then nothing of Ravi's may still arrive.
 */
async function arrivesLate(
  write: (family: Family) => Promise<unknown>,
  takesOut: (family: Family) => Promise<unknown>,
  { begins, postsWhere }: { begins?: (family: Family) => Promise<unknown>; postsWhere?: string } = {},
) {
  const late: string[] = []
  for (let after = 1; after < MOST_STEPS; after += 1) {
    const family = await aFamily(database().pool, people)
    await begins?.(family)
    const { at, goOn, ends } = await port.stop(() => write(family), { after, onlyHolding: false, onlyItsOwn: true })
    const out = at === null ? null : takesOut(family)
    try {
      const isOut = out !== null && (await endsAlone(database(), out))
      const before = isOut ? await everythingThere(postsWhere) : null
      goOn()
      await Promise.all([ends, out])
      const now = before && (await everythingThere(postsWhere))
      const more = TABLES.filter((table) => before?.[table] !== now?.[table])
      if (more.length > 0) late.push(`${more.join(', ')} after: ${inShort(at)}`)
    } finally {
      goOn()
      await Promise.allSettled([ends, out])
      await outside.settle()
    }
    if (at === null) return late
  }
  throw new Error('It never ends')
}

const takenOut = async ({ arjun, ravi, circle }: Family) => must(await removeMember(arjun.call, circle, ravi.id))
const roleTaken = async ({ arjun, ravi, circle }: Family) => must(await setRole(arjun.call, circle, ravi.id, 'member'))

/** There it is Meera's. Here it has to be of whoever is taken out. */
const replyToMemory: Write = ({ ravi, circle, memoryId }) =>
  sendReply(ravi.call, circle, under('memory', memoryId), { text: 'Lovely' })
const { changePost, ...OTHER_WRITES } = WRITES
/** SPEC 17.14. These take a parent who is in the circle, and nobody has to run it. */
const { askForChild, createPostForChild, sendLetterForChild, ...ONLY_CORE } = CORE_WRITES
const FOR_CHILD = { askForChild, createPostForChild, sendLetterForChild }

describe('whoever is out has written their last', () => {
  it.each(Object.entries({ ...OTHER_WRITES, replyToMemory, ...CORE_WRITES }))(
    '%s, while Ravi is taken out',
    async (_name, write) => {
      // First by itself, or a refusal would prove nothing.
      must(await write(await aFamily(database().pool, people), { ...server, ...outside }))
      // What a worker still makes of that one would look as if Ravi had written it later.
      await outside.settle()
      expect(await arrivesLate((family) => write(family, { ...server, ...outside }), takenOut)).toEqual([])
    },
  )

  describe('a post is changed while Ravi is taken out', () => {
    const changes = (family: Family) => {
      if (!changePost) throw new Error('Nothing changes a post')
      return changePost(family, { ...server, ...outside })
    }

    it('and one for no child stays there as it was', async () => {
      const begins = ({ postId }: Family) =>
        database().pool.query('update post set child_id = null where id = $1', [postId])
      const family = await aFamily(database().pool, people)
      await begins(family)
      must(await changes(family))
      await outside.settle()
      expect(await arrivesLate(changes, takenOut, { begins })).toEqual([])
    })

    /** SPEC 30.12. It has gone from there with him, so he changes what only he has. */
    it('and nothing of one for his child arrives in the circle', async () => {
      const family = await aFamily(database().pool, people)
      await takenOut(family)
      must(await changes(family))
      const shared = await database().pool.query('select 1 from post_circle where post_id = $1', [family.postId])
      expect(shared.rowCount).toBe(0)
      await outside.settle()
      const postsWhere = 'id in (select post_id from post_circle)'
      expect(await arrivesLate(changes, takenOut, { postsWhere })).toEqual([])
    })
  })

  it.each(Object.entries(FOR_CHILD))('%s still works once Ravi no longer runs the circle', async (_name, write) => {
    const family = await aFamily(database().pool, people)
    await roleTaken(family)
    must(await write(family))
  })

  it.each(Object.entries(ONLY_CORE))('%s, while Ravi stops running the circle', async (_name, write) => {
    expect(await arrivesLate((family) => write(family, { ...server, ...outside }), roleTaken)).toEqual([])
  })

  /** SPEC 2.1. */
  it('an answer, while Ravi cancels the link', async () => {
    const answer = CORE_WRITES.answerByLink
    const cancels = async ({ ravi, sentId }: Family) => must(await ravi.call('cancelLink', { threadId: sentId }))
    expect(await arrivesLate((family) => answer(family, { ...server, ...outside }), cancels)).toEqual([])
  })
})
