import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ONLY_FILES } from '@anvaya/shared'
import type { Turn } from '@anvaya/shared'
import type { Call } from '../../web/src/api/client'
import { relativeIn } from '../support/circles'
import type { Someone } from '../support/circles'
import { brings, ONLY_ITS_FILES } from '../support/files-in-stories'
import { previewFor, tellsAStory } from '../support/children'
import { addSide, asks, says, seeGathering } from '../support/gatherings'
import { sends } from '../support/media'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { badPicture, decide, DOUBTFUL, onlyCase, twoAdmins } from '../support/safety'
import { recordsFor } from '../support/sounds'
import { createPost } from '../support/timelines'
import { askAdmins, childAtHome, letItBack, seeTakenDown, takeDown } from '../support/taken-down'

/** What the pages get, so that they can show what came with a question, an answer or a side. */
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

const photo = (by: Someone, of: string) => sends(family.world, by.call, badPicture(of), { contentType: 'image/jpeg' })
const turn = (id: string) => ({ kind: 'turn' as const, id })
const turnsOf = async (call: Call, threadId: string): Promise<Turn[]> =>
  must(await seeGathering(call, threadId)).threads.flatMap(({ turns }) => turns)

/** Arjun asks with a photo, Appa tells with two, and Kavya adds a side with one. */
async function told(story = 'My brother.') {
  const { world, arjun, appa, circle } = family
  const asked = await photo(arjun, 'the man')
  await brings(world, asked)
  const { thread } = must(await asks(arjun.call, circle, appa, 'Who is this?'))
  const both = [await photo(appa, 'the house'), await photo(appa, 'the well')]
  await brings(world, ...both)
  const { id: storyId } = await says(appa.call, thread.id, story)
  must(await arjun.call('confirmSpeaker', { turnId: storyId }))
  const beside = await photo(kavya, 'the tree')
  await brings(world, beside)
  const side = must(await addSide(kavya.call, thread.id, 'I climbed it.'))
  await world.settle()
  const questionId = (await turnsOf(arjun.call, thread.id))[0]?.id ?? ''
  return { threadId: thread.id, questionId, storyId, side, files: { asked, both, beside } }
}

describe('a page about a story', () => {
  it('gets what came with each, in the order it was chosen', async () => {
    const { threadId, files } = await told()
    const all = await turnsOf(kavya.call, threadId)
    expect(all.map(({ text, media }) => [text, media?.map(({ id }) => id)])).toEqual([
      ['Who is this?', [files.asked]],
      ['My brother.', files.both],
      ['I climbed it.', [files.beside]],
    ])
    expect(all[1]?.media?.[0]).toMatchObject({ kind: 'picture', status: 'ready' })
  })

  it('gets nothing new for one without any', async () => {
    const { arjun, appa, circle } = family
    const { thread } = must(await asks(arjun.call, circle, appa, 'And then?'))
    const [plain] = await turnsOf(arjun.call, thread.id)
    expect(plain).not.toHaveProperty('media')
    expect(plain).not.toHaveProperty('hasOnlyFiles')
  })

  it('from before reads what to do where there are only photos, and a new one is told that nobody said it', async () => {
    const { threadId, storyId, files } = await told(ONLY_ITS_FILES)
    const only = (await turnsOf(kavya.call, threadId)).find(({ id }) => id === storyId)
    expect(only).toMatchObject({ text: ONLY_FILES, hasOnlyFiles: true, hasAudio: false })
    expect(only?.media?.map(({ id }) => id)).toEqual(files.both)
  })
})

describe('a parent who looks at a story for their child', () => {
  it('is told when photos came with it, because the child gets only the voice', async () => {
    const { world, meera, child, circle, arjun } = family
    const { storyId } = await tellsAStory(world, { arjun, circle })
    const previews = async () => must(await previewFor(meera.call, child.id, storyId))
    expect(await previews()).not.toHaveProperty('leavesFilesOut')
    // Whoever has a private link can't send any yet, so it is put beside the story here.
    const well = await photo(arjun, 'the well')
    await world.db.query('insert into turn_media (turn_id, place, media_id) values ($1, 0, $2)', [storyId, well])
    await world.db.query('update turn set has_files = true where id = $1', [storyId])
    const seen = await previews()
    expect(seen).toMatchObject({ leavesFilesOut: true })
    expect(JSON.stringify(seen.story)).not.toMatch(/media|picture/u)
  })
})

describe('the list of whoever took it out', () => {
  it('says what each was: a question, a story, a side or a reply', async () => {
    const { world, meera, arjun, circle } = family
    const { threadId, questionId, storyId, side } = await told()
    await brings(world, await photo(arjun, 'the garden'))
    // Meera finds only what the whole circle does, so she never has a reply in her list.
    await says(arjun.call, threadId, 'Thank you.')
    await world.settle()
    for (const id of [questionId, side.id, storyId]) must(await takeDown(meera.call, circle, turn(id)))
    const { items } = must(await seeTakenDown(meera.call))
    expect(items.map(({ kind, said, isReply }) => [kind, said, isReply])).toEqual([
      ['turn', 'story', false],
      ['turn', 'side', false],
      ['turn', 'question', false],
    ])
  })

  it('says that a side is one also once it stands by itself', async () => {
    const { meera, circle } = family
    const { side } = await told()
    must(await kavya.call('leaveGathering', { threadId: side.threadId }))
    must(await takeDown(meera.call, circle, turn(side.id)))
    expect(must(await seeTakenDown(meera.call)).items).toMatchObject([{ said: 'side' }])
  })
})

describe('answering a question that is out', () => {
  it('waits until it is back, and then the same recording can be sent', async () => {
    const { world, arjun, meera, appa, circle } = family
    await brings(world, await photo(arjun, 'the man'))
    const { thread } = must(await asks(arjun.call, circle, appa, 'Who is this?'))
    const post = await createPost(arjun.call, {
      ...{ text: null, mediaIds: [await photo(arjun, 'the man')], circleIds: [circle.id] },
    })
    await world.settle()
    const audioId = await recordsFor(world, appa.call, {})
    const answers = () =>
      appa.call('reply', { threadId: thread.id, said: { kind: 'audio', audioId }, onlyAsStory: true })

    must(await takeDown(meera.call, circle, { kind: 'post', id: must(post).id }))
    expect(await answers()).toEqual({ ok: false, error: 'not_found' })
    must(await letItBack(meera.call, must(await seeTakenDown(meera.call)).items[0]?.id ?? ''))
    // Meera never heard the question, so that needs a yes of its own, and only an admin can say it.
    expect(await answers()).toEqual({ ok: false, error: 'not_found' })
    const mine = (await turnsOf(arjun.call, thread.id))[0]?.takenDown?.[0]?.id ?? ''
    must(await askAdmins(arjun.call, mine))
    const { first } = await twoAdmins(world)
    must(await decide(first.call, (await onlyCase(first.call)).id, 'open'))
    must(await answers())
    await world.settle()
    expect((await turnsOf(arjun.call, thread.id)).map(({ kind }) => kind)).toEqual(['question', 'story'])
  })
})

describe('writing on under one’s own question that is out', () => {
  it('waits until it is back, while nobody has answered it', async () => {
    const { world, arjun, meera, circle } = family
    await brings(world, await photo(arjun, 'the man'))
    const { thread } = must(await asks(arjun.call, circle, meera, 'Who is this?'))
    await world.settle()
    must(await takeDown(meera.call, circle, turn((await turnsOf(meera.call, thread.id))[0]?.id ?? '')))
    const writesOn = () =>
      arjun.call('reply', { threadId: thread.id, said: { kind: 'text', text: 'Do you know him?' } })
    expect(await writesOn()).toEqual({ ok: false, error: 'taken_out' })
    must(await letItBack(meera.call, must(await seeTakenDown(meera.call)).items[0]?.id ?? ''))
    must(await writesOn())
  })

  it('goes on once they hear the answer', async () => {
    const { world, arjun, meera, circle } = family
    const writesOn = async (answered: (threadId: string) => Promise<unknown>, of: string) => {
      await brings(world, await photo(arjun, of))
      const { thread } = must(await asks(arjun.call, circle, meera, 'Who is this?'))
      await world.settle()
      await answered(thread.id)
      must(await takeDown(meera.call, circle, turn((await turnsOf(arjun.call, thread.id))[0]?.id ?? '')))
      return arjun.call('reply', { threadId: thread.id, said: { kind: 'text', text: 'Do you know him?' } })
    }
    const none = await writesOn(() => Promise.resolve(), 'the man')
    const forAnAdmin = await writesOn((id) => says(meera.call, id, `My brother. ${DOUBTFUL}`), 'the house')
    const notLookedAt = await writesOn((id) => {
      world.safety.broken.add('look')
      return says(meera.call, id, 'My brother.')
    }, 'the well')
    world.safety.broken.clear()
    expect([none, forAnAdmin, notLookedAt]).toEqual([1, 2, 3].map(() => ({ ok: false, error: 'taken_out' })))
  })

  it('goes on once there is an answer, so that they can say thank you', async () => {
    const { arjun, meera, circle } = family
    const { threadId, questionId } = await told()
    must(await takeDown(meera.call, circle, turn(questionId)))
    await says(arjun.call, threadId, 'Thank you.')
  })
})
