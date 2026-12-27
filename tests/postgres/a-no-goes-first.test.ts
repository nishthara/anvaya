import { afterEach, beforeEach, expect, it } from 'vitest'
import { DatabaseFailed } from '../../api/src/integrations/supabase'
import type { Result } from '../../web/src/api/client'
import { leaveCircle, newPerson, send } from '../support/circles'
import { readLetterIn } from '../support/letter-drafts'
import { removeLetter, writeTo } from '../support/letters'
import { changeMemory, createMemory, put } from '../support/memories'
import { becomeParent, keepChildOut } from '../support/parents'
import { must } from '../support/people'
import { askFor, lendVoice, takeVoiceBack, TALES } from '../support/readings'
import { deletePost, unsharePost } from '../support/timelines'
import { realDatabase } from './support/database'
import { createOutside } from './support/servers'
import type { Outside, Server } from './support/servers'
import { aFamily } from './support/writes'
import type { Family } from './support/writes'

const database = realDatabase()
const SLOW = 90_000
const AT_ONCE = 14
/** Nobody waits longer than this for somebody else. */
const SOON_MS = 5000
let outside: Outside
let server: Server

beforeEach(async () => {
  await database().pool.query('truncate person, circle, admin_case, guess cascade')
  outside = createOutside(database())
  server = outside.startServer({ newAccountsDailyMax: 1000, circlesPerPersonMax: 1000, tales: TALES })
})
afterEach(async () => {
  await outside.settle()
})

/** Meera looks after the child as well, lends her voice, and has said yes to AI. */
async function home(): Promise<Family> {
  const [arjun, ravi, meera, diya] = [
    await newPerson(server, 'Arjun'),
    await newPerson(server, 'Ravi'),
    await newPerson(server, 'Meera'),
    await newPerson(server, 'Diya'),
  ]
  const family = await aFamily(database().pool, { arjun, ravi, meera, diya })
  must(await becomeParent(meera.call, family.childId, [family.circle]))
  await database().pool.query(
    `insert into consent (person_id, kind, granted) values ($1, 'ai_processing', true)
     on conflict (person_id, kind) do update set granted = true`,
    [meera.id],
  )
  must(await lendVoice(meera.call, await sampleOf(meera.id), [family.circle]))
  await outside.settle()
  return family
}

async function sampleOf(person: string): Promise<string> {
  const { rows } = await database().pool.query<{ id: string }>(
    `insert into media (id, owner_id, kind, content_type, bytes, upload_path, path, status)
     values (gen_random_uuid(), $1, 'voice_sample', 'audio/wav', 10, gen_random_uuid()::text, gen_random_uuid()::text, 'ready')
     returning id`,
    [person],
  )
  return rows[0]?.id ?? ''
}

type Ask = () => Promise<Result<unknown>>
type Does = (home: Family) => Promise<Ask> | Ask
const keeps = (kind: 'post' | 'turn' | 'letter', id: string, { ravi }: Family) =>
  createMemory(ravi.call, { title: 'Ours', things: [put(kind, id)] })

/** What Ravi does with what is somebody else's. */
const hasItRead: Does =
  ({ ravi, circle, storyId }) =>
  () =>
    askFor(ravi.call, circle, { what: { kind: 'story', turnId: storyId } })
const hasItReadInHerVoice: Does =
  ({ ravi, meera, circle }) =>
  () =>
    askFor(ravi.call, circle, { voiceOf: meera.id })
const readsItInTamil: Does = async ({ ravi, meera, circle }) => {
  const { id } = must(await writeTo(meera.call, circle, ravi, 'The rain'))
  await outside.settle()
  return () => readLetterIn(ravi.call, id, 'ta-IN')
}
const keepsThePost: Does = (all) => () => keeps('post', all.postId, all)
const keepsHerPost: Does = (all) => () => keeps('post', all.meerasPostId, all)
const keepsHerStory: Does = (all) => () => keeps('turn', all.storyId, all)
/** The one Meera wrote to him. */
let letterId = ''
const keepsHerLetter: Does = (all) => () => keeps('letter', letterId, all)
/** He keeps it in memories of his own, and isn't in the circle any more. */
const keepsItElsewhere =
  (kind: 'post' | 'turn', which: (all: Family) => string): Does =>
  async (all) => {
    const ids: string[] = []
    for (let each = 0; each < AT_ONCE; each += 1) ids.push(must(await keeps(kind, which(all), all)).id)
    must(await leaveCircle(all.ravi.call, all.circle))
    let next = 0
    return () => changeMemory(all.ravi.call, ids[next++ % AT_ONCE] ?? '', { title: `Ours ${crypto.randomUUID()}` })
  }

const takesTheYesToAiBack: Does =
  ({ meera }) =>
  () =>
    send(meera.call, 'setConsent', { kind: 'ai_processing', granted: false })
const takesHerVoiceBack: Does =
  ({ meera }) =>
  () =>
    takeVoiceBack(meera.call)
const keepsTheChildOut: Does =
  ({ meera, circle, childId }) =>
  () =>
    keepChildOut(meera.call, childId, circle)
const deletesHerStory: Does =
  ({ meera, storyId }) =>
  () =>
    meera.call('deleteTurn', { turnId: storyId })
const deletesHerPost: Does =
  ({ meera, meerasPostId }) =>
  () =>
    deletePost(meera.call, meerasPostId)
const takesHerPostOut: Does =
  ({ meera, meerasPostId, circle }) =>
  () =>
    unsharePost(meera.call, meerasPostId, circle)
const writesHim =
  (does: (all: Family) => Promise<Result<unknown>>): Does =>
  async (all) => {
    letterId = must(await writeTo(all.meera.call, all.circle, all.ravi, 'The rain')).id
    await outside.settle()
    return () => does(all)
  }
const removesHerLetter = writesHim(({ meera }) => removeLetter(meera.call, letterId))
const removesTheLetterHeGot = writesHim(({ ravi }) => removeLetter(ravi.call, letterId))

it.each<[string, Does, Does]>([
  ['a yes to AI is taken back while the story is read aloud', takesTheYesToAiBack, hasItRead],
  ['a yes to AI is taken back while a letter is translated', takesTheYesToAiBack, readsItInTamil],
  ['a voice is taken back while it reads', takesHerVoiceBack, hasItReadInHerVoice],
  ['a child is kept out while a post is kept', keepsTheChildOut, keepsThePost],
  ['a story is deleted while it is kept', deletesHerStory, keepsHerStory],
  ['a story is deleted while it is read aloud', deletesHerStory, hasItRead],
  [
    'a story is deleted while it is kept elsewhere',
    deletesHerStory,
    keepsItElsewhere('turn', ({ storyId }) => storyId),
  ],
  ['a post is deleted while it is kept', deletesHerPost, keepsHerPost],
  [
    'a post is deleted while it is kept elsewhere',
    deletesHerPost,
    keepsItElsewhere('post', ({ meerasPostId }) => meerasPostId),
  ],
  ['a post is taken out while it is kept', takesHerPostOut, keepsHerPost],
  ['a letter is removed by its sender while it is kept', removesHerLetter, keepsHerLetter],
  ['a letter is removed by its reader while it is kept', removesTheLetterHeGot, keepsHerLetter],
])(
  "%s, and doesn't wait for others",
  async (_what, does, others) => {
    const all = await home()
    const [change, other] = [await does(all), await others(all)]
    must(await other())
    let isOver = false
    const busy = Array.from({ length: AT_ONCE }, async () => {
      while (!isOver) if (!(await other()).ok) await moment(20)
    })
    await moment(300)
    const began = performance.now()
    const changed = await change()
    const ms = performance.now() - began
    isOver = true
    await Promise.all(busy)
    await outside.settle()
    expect(changed).toMatchObject({ ok: true })
    expect(ms).toBeLessThan(SOON_MS)
    expect(outside.problems.filter((problem) => problem instanceof DatabaseFailed)).toEqual([])
  },
  SLOW,
)
const moment = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
