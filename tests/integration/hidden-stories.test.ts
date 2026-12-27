import { beforeEach, expect, it, vi } from 'vitest'
import type { Output } from '@anvaya/shared'
import type { Call } from '../../web/src/api/client'
import { createChild } from '../support/children'
import { relativeIn, send, setRole, startAlone } from '../support/circles'
import { seeNews } from '../support/home'
import { addSide, asks, gatheredFamily, says, seeGathering, TOLD, wordsIn } from '../support/gatherings'
import type { GatheredFamily } from '../support/gatherings'
import { must } from '../support/people'
import { block, NOT_FOUND, report } from '../support/safety'

/** SPEC 21.19. A story that is hidden in a circle, and shown there again. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

type Hidden = Output<'seeHiddenStories'>['items']
let family: GatheredFamily
beforeEach(async () => {
  family = await gatheredFamily()
  must(await setRole(family.arjun.call, family.circle, family.meera.id, 'core'))
})
const hiddenFor = async (call: Call): Promise<Hidden> =>
  must(await send<{ items: Hidden }>(call, 'seeHiddenStories', { circleId: family.circle.id })).items
const hides = (call: Call, turnId: string = family.storyId) =>
  send<object>(call, 'takeOutStory', { circleId: family.circle.id, turnId })
const shows = (call: Call, turnId: string = family.storyId) =>
  send<object>(call, 'showStoryAgain', { circleId: family.circle.id, turnId })
const isNewFor = async (call: Call) => must(await seeNews(call)).items.some(({ turnId }) => turnId === family.storyId)

it('is shown again by anybody who runs the circle, whoever hid it, and by nobody else', async () => {
  const { arjun, meera, appa, paati, circle, threadId, storyId } = family
  must(await paati.call('markHeard', { threadId, turnId: storyId }))
  const before = must(await seeGathering(paati.call, threadId))
  expect(await hiddenFor(meera.call)).toEqual([])
  must(await hides(arjun.call))
  expect(await seeGathering(paati.call, threadId)).toEqual(NOT_FOUND)

  const [one, ...more] = await hiddenFor(meera.call)
  expect(more).toEqual([])
  expect(one).toMatchObject({ turnId: storyId, teller: { personId: appa.id, name: 'Raman' } })
  expect(Object.keys(one ?? {}).toSorted()).toEqual(['teller', 'toldAt', 'turnId'])
  expect(JSON.stringify(one)).not.toMatch(new RegExp(`${TOLD}|Arjun`, 'u'))
  for (const { call } of [appa, paati]) {
    expect(await send(call, 'seeHiddenStories', { circleId: circle.id })).toEqual(NOT_FOUND)
    expect(await shows(call)).toEqual(NOT_FOUND)
  }

  must(await shows(meera.call))
  expect(must(await seeGathering(paati.call, threadId))).toEqual(before)
  expect(await isNewFor(paati.call)).toBe(false)
  expect(await hiddenFor(arjun.call)).toEqual([])
  const his = must(await seeGathering(appa.call, threadId)).threads[0]?.turns
  for (const turn of his ?? []) expect(turn).not.toHaveProperty('isHiddenHere')
})

it('asked twice, because an answer got lost, both change nothing more', async () => {
  const { arjun, meera, paati, threadId } = family
  must(await hides(arjun.call))
  must(await hides(meera.call))
  expect(await hiddenFor(arjun.call)).toHaveLength(1)
  must(await shows(arjun.call))
  must(await shows(meera.call))
  expect(await wordsIn(paati.call, threadId)).toContain(TOLD)
})

it('a side is hidden and shown by itself', async () => {
  const { arjun, meera, paati, threadId } = family
  const { id } = must(await addSide(paati.call, threadId, 'I had no umbrella.'))
  await family.world.settle()
  must(await hides(arjun.call, id))
  expect(await wordsIn(meera.call, threadId)).toContain(TOLD)
  expect((await hiddenFor(meera.call)).map(({ turnId }) => turnId)).toEqual([id])
  must(await shows(meera.call, id))
  expect(await wordsIn(meera.call, threadId)).toContain('I had no umbrella.')
})

it('is neither listed nor shown for whoever reported it or blocked its teller, and stays closed while it is held', async () => {
  const { arjun, meera, appa, paati, threadId, storyId } = family
  must(await hides(arjun.call))
  must(await block(meera.call, appa))
  expect(await hiddenFor(meera.call)).toEqual([])
  expect(await shows(meera.call)).toEqual(NOT_FOUND)
  expect(await hiddenFor(arjun.call)).toHaveLength(1)

  must(await report(arjun.call, { kind: 'turn', id: storyId }))
  expect(await hiddenFor(arjun.call)).toEqual([])
  expect(await shows(arjun.call)).toEqual(NOT_FOUND)
  expect(await seeGathering(paati.call, threadId)).toEqual(NOT_FOUND)
})

it('says nothing of a story that was told for a child whom they don’t know of', async () => {
  const { world, arjun, meera, appa, circle } = family
  const { id: forChildId } = must(await createChild(arjun.call, circle))
  const { thread } = must(await asks(arjun.call, circle, appa, 'Who sang to you?', { forChildId }))
  const { id } = await says(appa.call, thread.id, 'My mother, every night.')
  must(await arjun.call('confirmSpeaker', { turnId: id }))
  await world.settle()
  must(await hides(meera.call, id))
  const suresh = await relativeIn(world, circle, 'Suresh')
  must(await setRole(arjun.call, circle, suresh.id, 'core'))
  expect((await hiddenFor(meera.call)).map(({ turnId }) => turnId)).toEqual([id])
  expect(await hiddenFor(suresh.call)).toEqual([])
  expect(await shows(suresh.call, id)).toEqual(NOT_FOUND)
})

it('lists them a page at a time, each once', async () => {
  const { arjun, meera, paati, circle, storyId } = family
  const { thread } = must(await asks(arjun.call, circle, paati, 'Which bus did you take?'))
  const { id } = await says(paati.call, thread.id, 'The number 12.')
  must(await arjun.call('confirmSpeaker', { turnId: id }))
  await family.world.settle()
  for (const one of [storyId, id]) must(await hides(arjun.call, one))
  const page = async (more: object) =>
    must(
      await send<Output<'seeHiddenStories'>>(meera.call, 'seeHiddenStories', {
        circleId: circle.id,
        limit: 1,
        ...more,
      }),
    )
  const first = await page({})
  const second = await page({ before: first.next })
  expect([first, second].map(({ items }) => items.map(({ turnId }) => turnId))).toEqual([[id], [storyId]])
  expect(second.next).toBeNull()
  const wrong = { circleId: circle.id, before: 'nowhere' }
  expect(await send(meera.call, 'seeHiddenStories', wrong)).toEqual({ ok: false, error: 'invalid_request' })
})

it('nothing but a hidden story of this circle can be shown', async () => {
  const { arjun, paati, threadId, storyId } = family
  must(await hides(arjun.call))
  const elsewhere = must(await startAlone(arjun.call, 'Cousins'))
  expect(await send(arjun.call, 'showStoryAgain', { circleId: elsewhere.id, turnId: storyId })).toEqual(NOT_FOUND)
  expect(must(await send<{ items: Hidden }>(arjun.call, 'seeHiddenStories', { circleId: elsewhere.id })).items).toEqual(
    [],
  )
  const question = must(await seeGathering(arjun.call, threadId)).threads[0]?.turns[0]?.id
  for (const id of [question, crypto.randomUUID()]) expect(await shows(arjun.call, id)).toEqual(NOT_FOUND)
  expect(await seeGathering(paati.call, threadId)).toEqual(NOT_FOUND)
})

it('a teller who runs the circle too can show their own again, and an ordinary one can’t', async () => {
  const { arjun, appa, paati, circle, threadId } = family
  must(await hides(arjun.call))
  expect(await shows(appa.call)).toEqual(NOT_FOUND)
  must(await setRole(arjun.call, circle, appa.id, 'core'))
  must(await shows(appa.call))
  expect(await wordsIn(paati.call, threadId)).toContain(TOLD)
})
