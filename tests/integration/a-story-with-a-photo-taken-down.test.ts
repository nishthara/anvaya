import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Turn } from '@anvaya/shared'
import type { Call } from '../../web/src/api/client'
import { relativeIn } from '../support/circles'
import type { Someone } from '../support/circles'
import { brings } from '../support/files-in-stories'
import { addSide, asks, says } from '../support/gatherings'
import { hearsThread } from '../support/home'
import { seeMedia, sends } from '../support/media'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { badPicture, decide, lookAt, NOT_FOUND, onlyCase, twoAdmins } from '../support/safety'
import {
  askAdmins,
  askForItBack,
  childAtHome,
  letItBack,
  openTakenDown,
  seeTakenDown,
  takeDown,
} from '../support/taken-down'
import { seePost, writes } from '../support/timelines'

/** "Not right for my child" for a question, an answer or a side that came with a photo, a film or a page. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let family: TwoCircles
let kavya: Someone
beforeEach(async () => {
  family = await childAtHome()
  kavya = await relativeIn(family.world, family.circle, 'Kavya')
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})

const photo = (by: Someone, of = 'the swing') =>
  sends(family.world, by.call, badPicture(of), { contentType: 'image/jpeg' })
const turnsOf = async (call: Call, threadId: string): Promise<Turn[]> => {
  const seen = await call('seeThread', { threadId })
  return seen.ok ? seen.data.turns : []
}
const reads = async ({ call }: Someone, threadId: string) => (await turnsOf(call, threadId)).map(({ text }) => text)
const story = (id: string) => ({ kind: 'turn' as const, id })
/** Arjun asks and Appa tells, for everybody in the circle. */
async function told(mediaIds: string[], text = 'On the swing.') {
  const said = await tells(mediaIds, text)
  must(await family.arjun.call('confirmSpeaker', { turnId: said.id }))
  await family.world.settle()
  return said
}
async function tells(mediaIds: string[], text: string) {
  const { world, arjun, appa, circle } = family
  const { thread } = must(await asks(arjun.call, circle, appa, 'What did we play?'))
  await brings(world, ...mediaIds)
  const { id } = await says(appa.call, thread.id, text)
  await world.settle()
  return { threadId: thread.id, id }
}
const mineOf = async (threadId: string, id: string) =>
  (await turnsOf(family.appa.call, threadId)).find((turn) => turn.id === id)?.takenDown

it('is out for everybody but whoever told it, and its photo with it', async () => {
  const { world, arjun, meera, appa, circle } = family
  const picture = await photo(appa)
  const { threadId, id } = await told([picture])
  const { url } = must(await seeMedia(kavya.call, picture))
  await hearsThread(kavya.call, threadId)
  must(await takeDown(meera.call, circle, story(id)))
  await world.settle()
  expect(await reads(arjun, threadId)).toEqual(['What did we play?'])
  for (const other of [meera, kavya]) expect(await reads(other, threadId)).toEqual([])
  for (const { call } of [arjun, meera, kavya]) expect(await seeMedia(call, picture)).toEqual(NOT_FOUND)
  expect(await world.files.open(url ?? '')).toBeNull()
  expect(await reads(appa, threadId)).toContain('On the swing.')
  expect((await seeMedia(appa.call, picture)).ok).toBe(true)
  expect(await mineOf(threadId, id)).toMatchObject([{ circleId: circle.id, mayReturn: false, hasAsked: false }])
  expect(must(await seeTakenDown(meera.call)).items).toMatchObject([{ kind: 'turn', isReply: false, mayOpen: false }])
})

it('whoever runs the circle hides only what is there, and whoever told it writes on once it is back', async () => {
  const { arjun, meera, appa, circle } = family
  const { threadId, id } = await told([await photo(appa)])
  const hides = () => arjun.call('takeOutStory', { circleId: circle.id, turnId: id })
  const writesOn = () => says(appa.call, threadId, 'Did you like it?')
  must(await takeDown(meera.call, circle, story(id)))
  const answers = [await hides(), await hides()]
  expect(answers).toEqual([NOT_FOUND, NOT_FOUND])
  await expect(writesOn()).rejects.toThrow('still_working')
  must(await letItBack(meera.call, must(await seeTakenDown(meera.call)).items[0]?.id ?? ''))
  expect(await reads(kavya, threadId)).toEqual(['What did we play?', 'On the swing.'])
  await writesOn()
  must(await hides())
})

it('works for a question and for a side too', async () => {
  const { world, arjun, meera, appa, circle } = family
  await brings(world, await photo(arjun))
  const { thread } = must(await asks(arjun.call, circle, appa, 'Who is on it?'))
  const { id } = await says(appa.call, thread.id, 'You are.')
  must(await arjun.call('confirmSpeaker', { turnId: id }))
  await brings(world, await photo(arjun, 'the slide'))
  const side = must(await addSide(arjun.call, thread.id, 'And here.'))
  await world.settle()
  expect(await reads(kavya, thread.id)).toEqual(['Who is on it?', 'You are.'])
  expect(await reads(kavya, side.threadId)).toEqual(['And here.'])
  must(
    await takeDown(
      meera.call,
      circle,
      story(must(await arjun.call('seeThread', { threadId: thread.id })).turns[0]?.id ?? ''),
    ),
  )
  must(await takeDown(meera.call, circle, story(side.id)))
  for (const other of [appa, kavya, meera]) expect(await reads(other, thread.id)).toEqual(['You are.'])
  expect(await reads(kavya, side.threadId)).toEqual([])
  expect(await reads(arjun, thread.id)).toEqual(['Who is on it?', 'You are.'])
})

it('a private link to such a question opens nothing', async () => {
  const { world, arjun, meera, circle } = family
  await brings(world, await photo(arjun))
  const { rows } = await world.db.query<{ id: string }>(
    `with thatha as (insert into person (name, language) values ('Mani', 'ta-IN') returning id)
     insert into circle_member (circle_id, person_id, role) select $1, id, 'member' from thatha returning person_id as id`,
    [circle.id],
  )
  const teller = { id: rows[0]?.id ?? '' } as Pick<Someone, 'id'>
  const asked = must(await asks(arjun.call, circle, teller, 'Who is on it?', { withoutJoining: true }))
  await world.settle()
  const link = world.browser(asked.linkUrl)
  must(await link('seeQuestion', {}))
  // Meera hears it because she looks for a story there: Mani's, which Arjun knows.
  const turnId = asked.thread.turns[0]?.id ?? ''
  await world.db.query(
    `insert into taken_down (circle_id, author_id, by_id, guardian_ids, kind, thing_id, content, paths, prints, is_for_child)
     select $1, $2, $3, array[$3::uuid], 'turn', $4, '', array_agg(path), '{}', true
       from media join turn_media on media_id = media.id where turn_id = $4`,
    [circle.id, arjun.id, meera.id, turnId],
  )
  expect((await link('seeQuestion', {})).ok).toBe(false)
})

it('a parent finds nothing to take out in one without any photo, or that they can’t hear', async () => {
  const { arjun, meera, appa, suresh, circle, cousins } = family
  const plain = await told([])
  expect(await takeDown(meera.call, circle, story(plain.id))).toEqual(NOT_FOUND)
  const { id } = await told([await photo(appa)])
  expect(await takeDown(suresh.call, circle, story(id))).toEqual(NOT_FOUND)
  expect(await takeDown(meera.call, cousins, story(id))).toEqual(NOT_FOUND)
  expect(await takeDown(kavya.call, circle, story(id))).toEqual(NOT_FOUND)
  const { thread } = must(await asks(arjun.call, circle, appa, 'And then?'))
  await brings(family.world, await photo(appa, 'the well'))
  const between = await says(appa.call, thread.id, 'Not for everybody yet.')
  await family.world.settle()
  expect(await takeDown(meera.call, circle, story(between.id))).toEqual(NOT_FOUND)
})

it('takes everything of theirs with the same photo along, and keeps it out', async () => {
  const { world, meera, appa, circle } = family
  const post = await writes(appa.call, 'The swing', [circle], { mediaIds: [await photo(appa)] })
  const other = await told([await photo(appa)], 'The same one.')
  const { id } = await told([await photo(appa)])
  await world.settle()
  must(await seePost(kavya.call, post))
  must(await takeDown(meera.call, circle, story(id)))
  expect(await seePost(kavya.call, post)).toEqual(NOT_FOUND)
  expect(await reads(kavya, other.threadId)).toEqual([])
  const later = await tells([await photo(appa)], 'Once more.')
  expect(await reads(family.arjun, later.threadId)).toEqual(['What did we play?'])
  const plain = await told([], 'Without it.')
  expect(await reads(kavya, plain.threadId)).toEqual(['What did we play?', 'Without it.'])
})

it('is out as well when a post with the same photo was taken out', async () => {
  const { world, meera, appa, circle } = family
  const post = await writes(appa.call, 'The swing', [circle], { mediaIds: [await photo(appa)] })
  const { threadId } = await told([await photo(appa)])
  await world.settle()
  must(await takeDown(meera.call, circle, { kind: 'post', id: post }))
  expect(await reads(kavya, threadId)).toEqual([])
})

it('can be opened once more after its teller asked, and is there again after a yes', async () => {
  const { world, arjun, meera, appa, circle } = family
  const picture = await photo(appa)
  const { threadId, id } = await told([picture])
  must(await takeDown(meera.call, circle, story(id)))
  const [down] = must(await seeTakenDown(meera.call)).items
  const downId = down?.id ?? ''
  expect(await openTakenDown(meera.call, downId)).toEqual(NOT_FOUND)
  must(await askForItBack(appa.call, downId))
  expect(must(await openTakenDown(meera.call, downId))).toMatchObject({
    text: 'On the swing.',
    media: [{ id: picture }],
  })
  expect((await seeMedia(meera.call, picture)).ok).toBe(true)
  expect((await seeMedia(arjun.call, picture)).ok).toBe(false)
  must(await letItBack(meera.call, downId))
  await world.settle()
  for (const other of [arjun, kavya]) expect(await reads(other, threadId)).toContain('On the swing.')
  expect(await mineOf(threadId, id)).toBeUndefined()
})

it('one that was sent meanwhile waits for a yes of its own', async () => {
  const { world, arjun, meera, appa, circle } = family
  const { threadId, id } = await told([await photo(appa)])
  must(await takeDown(meera.call, circle, story(id)))
  const between = await tells([await photo(appa)], 'Once more.')
  await brings(world, await photo(appa))
  const { thread } = must(await asks(appa.call, circle, meera, 'Do you know it?'))
  await world.settle()
  const [first, ...none] = must(await seeTakenDown(meera.call)).items
  expect(none).toEqual([])
  must(await letItBack(meera.call, first?.id ?? ''))
  expect(await reads(kavya, threadId)).toContain('On the swing.')
  expect(await reads(meera, thread.id)).toEqual([])
  expect(await reads(arjun, between.threadId)).toEqual(['What did we play?'])
  // What Appa told Arjun alone isn't in her list, which would say that there is something.
  const [waits, ...more] = must(await seeTakenDown(meera.call)).items
  expect(more).toEqual([])
  must(await letItBack(meera.call, waits?.id ?? ''))
  expect(await reads(meera, thread.id)).toEqual(['Do you know it?'])
})

it.each(['open', 'closed'] as const)('an admin who has nothing to do with it can say: %s', async (says) => {
  const { world, meera, appa, circle } = family
  const { threadId, id } = await told([await photo(appa)])
  must(await takeDown(meera.call, circle, story(id)))
  const down = (await mineOf(threadId, id))?.[0]?.id ?? ''
  const { first } = await twoAdmins(world)
  must(await askAdmins(appa.call, down))
  const waiting = await onlyCase(first.call)
  expect(must(await lookAt(first.call, waiting.id))).toMatchObject({ words: 'On the swing.', files: [{}] })
  must(await decide(first.call, waiting.id, says))
  expect(await reads(kavya, threadId)).toEqual(says === 'open' ? ['What did we play?', 'On the swing.'] : [])
})
